import { recognition as config } from './config';
import type { Prediction } from './types';

export const maxGapMs = config.intervalMs + config.graceMs + config.jitterMs;
export const initialHold = {
  votes: [] as (string | null)[],
  sign: null as string | null,
  start: 0,
  lastMatch: 0,
  progress: 0,
  blocked: null as string | null,
  misses: 0,
};

type Hold = typeof initialHold;

// Losing the network isn't evidence that the signer lowered their hand.
export function interrupt(state: Hold): Hold {
  return { ...initialHold, blocked: state.blocked };
}

export function cancelHold(state: Hold, visible: string | null): Hold {
  return { ...initialHold, blocked: state.sign ?? state.blocked ?? visible };
}

// Only a matching sample with a majority can advance the timer. A confirmed
// or cancelled sign needs a release or a different majority before repeating.
export function advance(previous: Hold, sample: Prediction, now: number,
                        duration = config.holdMs): Hold {
  if (sample.interrupted) return interrupt(previous);
  const state = now - previous.lastMatch > maxGapMs ? interrupt(previous) : previous;
  const vote = sample.confidence >= config.confidence ? sample.sign : null;
  const votes = [...state.votes, vote].slice(-config.windowSize);
  const misses = sample.sign === null ? state.misses + 1 : 0;
  if (misses > Math.floor(config.graceMs / config.intervalMs)) return initialHold;

  const count = votes.filter(item => item === vote).length;
  if (!vote || count < Math.ceil(config.windowSize * config.majority)) {
    if (state.sign && now - state.lastMatch > config.graceMs + config.jitterMs) {
      return { ...interrupt(state), votes, misses, lastMatch: now };
    }
    return { ...state, votes, misses, lastMatch: state.sign ? state.lastMatch : now };
  }
  if (vote === state.blocked && !state.sign) {
    return { ...state, votes, misses, lastMatch: now };
  }
  const start = state.sign === vote ? state.start : now;
  const progress = Math.min(100, Math.floor(100 * (now - start) / duration));
  return { votes, misses, sign: vote, start, lastMatch: now, progress,
    blocked: progress === 100 ? vote : null };
}
