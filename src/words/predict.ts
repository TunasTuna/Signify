import { recognition as c } from '../config';
import type { Frame } from '../contribute/sequence';
import { encode, inputWidth } from './features';
import model from './dynasl.json';

export const words = model.labels;

// The exporter writes row-major linear weights, then biases, for each layer.
export function rank(input: Float32Array, weights: Float32Array) {
  let offset = 0;
  function layer(x: Float32Array, size: number, relu: boolean) {
    const result = new Float32Array(size);
    const bias = offset + x.length * size;
    for (let i = 0; i < size; i++) {
      let value = weights[bias + i];
      for (let j = 0; j < x.length; j++) value += x[j] * weights[offset++];
      result[i] = relu ? Math.max(0, value) : value / model.temperature;
    }
    offset += size;
    return result;
  }
  if (input.length !== inputWidth ||
      weights.length !== (inputWidth + 1) * model.hidden + (model.hidden + 1) * words.length) {
    throw Error('Word model incomplete. Reload to try again.');
  }
  const logits = layer(layer(input, model.hidden, true), words.length, false);
  const best = Math.max(...logits);
  const sum = logits.reduce((total, value) => total + Math.exp(value - best), 0);
  return words.map((word, i) => ({ word, score: Math.exp(logits[i] - best) / sum }))
    .sort((a,b) => b.score - a.score).slice(0, 3);
}

export function classify(input: Float32Array, weights: Float32Array) {
  return rank(input, weights)[0];
}

export function candidates(frames: Frame[], leftHanded: boolean, weights: Float32Array) {
  const features = encode(frames, leftHanded);
  if (!features || frames.length < c.minFrames) throw Error('Keep your hands in view for the full sign and try again.');
  // A still pose can get a high softmax score. Require visible movement
  // of at least one joint on a consistently tracked hand.
  const moving = (['left_hand', 'right_hand'] as const).some(side => {
    const hands = frames.flatMap(f => f[side] ? [f[side]] : []);
    return hands.length >= c.minHandFrames && hands[0].some((_, j) => {
      const x = hands.map(h => h[j].x);
      const y = hands.map(h => h[j].y);
      return Math.max(...x) - Math.min(...x) >= c.minTravel || Math.max(...y) - Math.min(...y) >= c.minTravel;
    });
  });
  if (!moving) throw Error('Too little movement. Make the full sign.');
  return rank(features.input, weights);
}

export function suggest(frames: Frame[], leftHanded: boolean, weights: Float32Array) {
  const result = candidates(frames, leftHanded, weights)[0];
  if (!(result.score >= c.wordConfidence)) throw Error('Not recognized, try again.');
  return result.word;
}
