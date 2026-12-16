import type { Frame } from '../contribute/sequence';
import { recognition as c } from '../config';
import { advance, initialHold, maxGapMs } from '../hold';
import { energy, initial, type Models } from './recognizer';

// The user's press defines the boundary. Never emit the initial or final
// handshape of a moving sign as a letter, even if it was held for a while.
export class Push {
  private frames: Frame[] = [];
  private hold = initialHold;
  private moving = false;
  private lastVote = -Infinity;
  private invalid = false;
  active = false;
  get moved() { return this.moving; }

  constructor(private models: Models, private left = false) {}

  begin() {
    if (this.active) return;
    this.frames = [];
    this.hold = initialHold;
    this.moving = this.invalid = false;
    this.lastVote = -Infinity;
    this.active = true;
  }

  cancel() {
    this.active = false;
    this.frames = [];
  }

  step(frame: Frame): typeof initial {
    if (!this.active) return initial;
    const prev = this.frames.at(-1);
    const t = frame.t_ms;
    if (prev && (t <= prev.t_ms || t - prev.t_ms > maxGapMs ||
        t - this.frames[0].t_ms > c.pressLimitMs)) this.invalid = true;
    if (this.invalid) return { ...initial, hint: 'Release and try again' };
    if (prev && energy(prev, frame) >= c.motionOn) this.moving = true;
    this.frames.push(frame);
    if (this.moving) return { ...initial, phase: 'MOVEMENT', hint: 'Release after the sign' };
    const hand = this.left ? frame.left_hand ?? frame.right_hand : frame.right_hand ?? frame.left_hand;
    const prediction = hand ? { ...this.models.letter(hand) } : initial.prediction;
    if (['J','Z'].includes(prediction.sign ?? '')) prediction.sign = null;
    if (t - this.lastVote >= c.intervalMs) {
      this.hold = advance(this.hold, prediction, t);
      this.lastVote = t;
    }
    return { ...initial, phase: 'HELD', progress: this.hold.progress,
      prediction: prediction.confidence >= c.confidence ? prediction : initial.prediction,
      hint: this.hold.progress === 100 ? 'Release to add' : 'Hold a letter or sign a word' };
  }

  end(at: number): typeof initial {
    const clip = this.frames;
    const active = this.active;
    this.cancel();
    const last = clip.at(-1)?.t_ms;
    const miss = { ...initial, hint: 'Not recognized, try again' };
    if (!active || this.invalid || last === undefined || at - last > maxGapMs) return miss;
    if (this.moving) {
      const word = this.models.word(clip);
      return word ? { ...initial, phase: 'COOLDOWN', token: { sign: word, kind: 'word', at } } : miss;
    }
    if (this.hold.progress !== 100 || !this.hold.sign || last - this.hold.lastMatch > c.graceMs) return miss;
    return { ...initial, phase: 'COOLDOWN', token: { sign: this.hold.sign, kind: 'letter', at } };
  }
}
