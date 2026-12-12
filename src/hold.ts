import { recognition as config } from './config';
import type { Prediction } from './types';

export const initialHold = {
  votes: [] as (string | null)[],
  sign: null as string | null,
  start: 0,
  lastMatch: 0,
  progress: 0,
  committed: false,
};

/**
 * Advance once per sample. Abstentions occupy a slot so a lone confident
 * prediction cannot win. Allow two missed intervals plus the expected time
 * to the next sample. Only a fresh matching majority can commit a letter.
 */
export function advance(previous: typeof initialHold, sample: Prediction, now: number,
                        duration = config.holdMs) {
  const fresh = now - previous.lastMatch <= config.intervalMs + config.graceMs + config.jitterMs;
  const state = previous.sign && !fresh ? initialHold : previous;
  const vote = sample.confidence >= config.confidence ? sample.sign : null;
  const votes = [...state.votes, vote].slice(-config.windowSize);
  const count = votes.filter(item => item === vote).length;
  if (!vote || count < Math.ceil(config.windowSize * config.majority)) {
    if (state.sign && now - state.lastMatch > config.graceMs + config.jitterMs) {
      return { ...initialHold, votes };
    }
    return { ...state, votes };
  }
  const start = state.sign === vote ? state.start : now;
  const progress = Math.min(100, Math.floor(100 * (now - start) / duration));
  return { votes, sign: vote, start, lastMatch: now, progress,
    committed: progress === 100 || (state.sign === vote && state.committed) };
}

