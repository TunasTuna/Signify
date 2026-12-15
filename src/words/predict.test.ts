import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { encode, inputWidth } from './features';
import { classify, suggest, words } from './predict';
import model from './dynasl.json';

const file = readFileSync('src/words/dynasl.bin');
const weights = new Float32Array(file.buffer, file.byteOffset, file.length / 4);
const motion = Array.from({ length: 25 }, (_, i) => ({
  t_ms: i * 75, pose: null, left_hand: null,
  right_hand: Array.from({ length: 21 }, (_, j) => ({
    x: .25 + i / 100 + j / 250, y: .6 - j / 100, z: 0,
  })),
}));

describe('word suggestions', () => {
  it('retains direction and reflects the signing hand once', () => {
    const forward = encode(motion)!.input;
    const reflected = motion.map(f => ({
      ...f, right_hand: null, left_hand: f.right_hand.map(p => ({ ...p, x: 1 - p.x })),
    }));
    expect(encode(reflected, true)!.input).toEqual(forward);
    const reversed = motion.map((f, i) => ({ ...motion[24 - i], t_ms: f.t_ms }));
    expect(encode(reversed)!.input).not.toEqual(forward);
  });

  it('rejects absent, degenerate, sparse and stationary tracks', () => {
    expect(encode(motion.map(f => ({ ...f, right_hand: null })))).toBeNull();
    expect(encode(motion.map(f => ({ ...f, right_hand: Array(21).fill(f.right_hand[0]) })))).toBeNull();
    expect(() => suggest(motion.slice(0, 5), false, weights)).toThrow('in view');
    const still = motion.map(f => ({ ...f, right_hand: motion[0].right_hand }));
    expect(() => suggest(still, false, weights)).toThrow('movement');
  });

  it('loads the 24-class checkpoint and rejects incomplete weights', () => {
    expect(new Set(words).size).toBe(24);
    const { word, score } = classify(encode(motion)!.input, weights);
    expect(words).toContain(word);
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThanOrEqual(1);
    expect(() => classify(new Float32Array(inputWidth), weights.slice(1))).toThrow('incomplete');
  });

  it('withholds uncertain results and uses the trained label order', () => {
    const fake = new Float32Array(weights.length);
    expect(() => suggest(motion, false, fake)).toThrow(/^Not recognized, try again\.$/);
    fake[fake.length - words.length + model.labels.indexOf('HELP')] = 10;
    expect(suggest(motion, false, fake)).toBe('HELP');
  });
});
