import { recognition as c } from '../config';
import { advance, initialHold, interrupt, maxGapMs } from '../hold';
import type { Prediction } from '../types';
import type { Frame, Point } from '../contribute/sequence';
import type { Token } from './tokens';

export type Phase = 'IDLE' | 'ACTIVE' | 'HELD' | 'MOVEMENT' | 'COOLDOWN';
export interface Models {
  letter(points: Point[]): Prediction;
  word(frames: Frame[]): string | null;
}

const blank = { sign: null, confidence: 0 };
export const initial = { phase: 'IDLE' as Phase, prediction: blank as Prediction,
  progress: 0, hint: 'Show your hand', token: undefined as Token | undefined };

export function energy(a: Frame, b: Frame) {
  let speed = 0;
  for (const slot of ['left_hand', 'right_hand'] as const) {
    const p = a[slot], q = b[slot];
    if (!p || !q) continue;
    const distance = p.reduce((s, v, i) => s + Math.hypot(v.x - q[i].x, v.y - q[i].y), 0);
    speed = Math.max(speed, 1000 * distance / (p.length * (b.t_ms - a.t_ms)));
  }
  return speed;
}

export class Recognizer {
  private frames: Frame[] = [];
  private hold = initialHold;
  private lastVote = -Infinity;
  private lastVisible = -Infinity;
  private movingSince?: number;
  private lastUnsteady = -Infinity;
  private lastMotion = -Infinity;
  private cooldown = -Infinity;
  private waitForRelease = false;
  private prediction: Prediction = blank;

  constructor(private models: Models, private left = false) {}

  private reset() {
    this.frames = [];
    this.hold = initialHold;
    this.movingSince = undefined;
    this.prediction = blank;
    this.waitForRelease = false;
  }

  private emit(sign: string, kind: Token['kind'], at: number) {
    this.cooldown = at + c.cooldownMs;
    this.frames = [];
    this.movingSince = undefined;
    this.waitForRelease = kind === 'word';
    this.hold = { ...initialHold, blocked: sign };
    return { ...initial, phase: 'COOLDOWN' as const, progress: 100,
      hint: 'Lower your hand', token: { sign, kind, at } };
  }

  private finish(at: number) {
    const start = this.movingSince!;
    const window = this.frames.filter(f => f.t_ms >= start - c.preRollMs);
    this.movingSince = undefined;
    this.frames = [];
    if (this.lastMotion - start >= c.minMovementMs) {
      const word = this.models.word(window);
      if (word) return this.emit(word, 'word', at);
    }
    return { ...initial, hint: 'Not recognized, try again' };
  }

  step(frame: Frame): typeof initial {
    const t = frame.t_ms;
    const hand = this.left ? frame.left_hand ?? frame.right_hand : frame.right_hand ?? frame.left_hand;
    const prev = this.frames.at(-1);
    if (prev && t <= prev.t_ms) return initial;
    if (prev && t - prev.t_ms > maxGapMs) {
      this.frames = [];
      this.movingSince = undefined;
      this.hold = interrupt(this.hold);
    }
    if (!hand || hand.every(p => p.y > c.restY)) {
      if (t - this.lastVisible >= c.graceMs) {
        const result = this.movingSince !== undefined ? this.finish(t) : initial;
        this.reset();
        return result;
      }
      return { ...initial, hint: 'Keep hands in view' };
    }
    this.lastVisible = t;
    if (this.waitForRelease || t < this.cooldown) {
      return { ...initial, phase: 'COOLDOWN', hint: 'Lower your hand' };
    }

    const speed = this.frames.length && prev ? energy(prev, frame) : 0;
    this.frames.push(frame);
    while (this.frames[0].t_ms < t - c.windowMs) this.frames.shift();
    if (speed > c.stillSpeed) this.lastUnsteady = t;
    if (speed >= c.motionOn || (this.movingSince !== undefined && speed > c.motionOff)) {
      this.movingSince ??= prev!.t_ms;
      this.lastMotion = t;
      this.hold = interrupt(this.hold);
      this.prediction = blank;
    }
    if (this.movingSince !== undefined) {
      // Never cut an ongoing motion into an arbitrary word at the buffer limit.
      if (t - this.movingSince >= c.windowMs) {
        this.reset();
        this.waitForRelease = true;
        return { ...initial, hint: 'Not recognized, try again' };
      }
      if (t - this.lastUnsteady >= c.settleMs) return this.finish(t);
      return { ...initial, phase: 'MOVEMENT', hint: 'Finish the sign' };
    }
    if (t - this.lastMotion < c.afterMotionMs) {
      return { ...initial, phase: 'COOLDOWN', hint: 'Pause between signs' };
    }
    if (t - this.lastVote >= c.intervalMs) {
      this.lastVote = t;
      this.prediction = this.models.letter(hand);
      if (['J', 'Z'].includes(this.prediction.sign ?? '')) this.prediction = blank;
      this.hold = advance(this.hold, this.prediction, t);
      if (this.hold.progress === 100 && this.hold.sign) return this.emit(this.hold.sign, 'letter', t);
    }
    const blocked = this.hold.blocked && this.hold.blocked === this.prediction.sign;
    const ok = this.prediction.confidence >= c.confidence;
    return { ...initial, phase: this.hold.sign ? 'HELD' : 'ACTIVE',
      progress: this.hold.progress, prediction: ok ? this.prediction : blank,
      hint: blocked ? 'Lower your hand' : ok ? 'Closest match' : 'Not recognized, try again' };
  }
}
