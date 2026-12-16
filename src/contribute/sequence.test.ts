import { describe, it, expect } from 'vitest';
import Ajv from 'ajv/dist/2020';
import formats from 'ajv-formats';
import schema from '../../docs/data/sequence.schema.json';
import vocabulary from '../../docs/data/vocabulary.json';
import { exportLetter, staticLetters, exportTake, sample, sequence, trim, wordLabel } from './sequence';

const session = { id: '00000000-0000-4000-8000-000000000001', agreedAt: '2026-01-01T00:00:00.000Z', experience: '' };
const pose = Array.from({ length: 33 }, (_, i) => ({ x: i / 33, y: .5, z: 0, visibility: 1, extra: 'ignore' }));
const hands = {
  landmarks: [pose.slice(0, 21), pose.slice(1, 22)],
  handedness: ['Left', 'Right'].map(categoryName => [{ categoryName, score: .9 }]),
};
const frame = (t: number) => sample(t, hands, pose);
const empty = (t: number) => sample(t, { landmarks: [], handedness: [] }, undefined);
const build = (frames = [frame(0), frame(100), frame(200)]) => sequence(session, 'HELLO', 640, 480, frames);
const validate = formats(new Ajv()).addSchema(vocabulary).compile(schema);

describe('v1 capture', () => {
  it('preserves raw coordinates and anatomical slots when pixels flip', () => {
    const raw = frame(0);
    const flip = sample(0, hands, pose, true);
    expect(raw.left_hand![0]).toEqual({ x: 0, y: .5, z: 0 });
    expect(flip.right_hand).toEqual(raw.left_hand);
    expect(flip.left_hand).toEqual(raw.right_hand);
    expect(flip.pose![0]).toEqual(raw.pose![1]);
    expect(raw.pose!.map(p => p.x)).toEqual([11,12,13,14,15,16,23,24].map(i => i / 33));
  });
  it('selects the stronger duplicate without inventing a second side', () => {
    const f = sample(0, { ...hands, handedness: [.2,.9].map(score => [{ categoryName: 'Left', score }]) }, undefined);
    expect(f.left_hand).toEqual(frame(0).right_hand);
    expect(f.right_hand).toBeNull();
    expect(f.pose).toBeNull();
  });
  it('trims only empty edges and rebases elapsed time', () => {
    const list = [empty(0), frame(50), empty(100), frame(150), frame(200), empty(250)];
    expect(trim(list).map(f => f.t_ms)).toEqual([0, 50, 100, 150]);
    expect(list[1].t_ms).toBe(50);
    expect(build(list).capture.fps).toBe(20);
  });
  it('rejects empty, sparse and irregular takes', () => {
    for (const list of [[], [empty(0)], [frame(0),empty(100),frame(200)], [frame(0),frame(0),frame(1)]]) {
      expect(() => build(list)).toThrow();
    }
  });
  it('exports one closed object conforming to the actual schemas', () => {
    const json = exportTake(build());
    expect(json).not.toContain('extra');
    const take = JSON.parse(json);
    expect(take).not.toHaveProperty('signer_experience');
    expect(take.sign_status).toBe('approved');
    expect(validate(take), JSON.stringify(validate.errors)).toBe(true);
    const { sign_status, ...legacy } = take;
    expect(validate(legacy)).toBe(true);
    expect(validate({ ...legacy, sign: 'COFFEE' })).toBe(false);
    expect(validate({ ...take, image: 'no' })).toBe(false);
    expect(validate({ ...take, sign: 'unknown' })).toBe(false);
  });
});

describe('custom prompts', () => {
  const record = (word: string) => sequence(session, wordLabel(word), 640, 480, [frame(0), frame(100), frame(200)]);
  it('marks proposals and keeps typed presets compatible', () => {
    const proposed = JSON.parse(exportTake(record('Coffee')));
    expect(proposed).toMatchObject({ sign: 'COFFEE', sign_status: 'proposed' });
    expect(validate(proposed)).toBe(true);
    expect(validate({ ...proposed, sign_status: 'approved' })).toBe(false);
    expect(validate({ ...proposed, notes: 'no' })).toBe(false);
    expect(validate({ ...proposed, sign: 'OTHER WORD' })).toBe(false);
    expect(record('Hello')).toEqual(build());
    expect(record('thank-you').sign_status).toBe('approved');
    expect(validate(record('3D-PRINT'))).toBe(true);
    expect(validate(record('A'.repeat(32)))).toBe(true);
    expect(record('ice-cream').sign).toBe('ICE-CREAM');
  });
  it('keeps every preset on the approved path', () => {
    expect(vocabulary.enum).toHaveLength(30);
    for (const word of vocabulary.enum) {
      const take = record(word);
      expect(take.sign_status).toBe('approved');
      expect(validate(take)).toBe(true);
    }
  });
  it('blocks malformed input before capture and export', () => {
    for (const word of ['', '  ', ' X', 'X ', 'two words', 'a@b.com', 'A\n', '-x', 'x-', 'x--y', 'a/b', 'a'.repeat(33)]) {
      expect(wordLabel(word)).toBe('');
      expect(() => record(word)).toThrow();
      expect(validate({ ...build(), sign: word, sign_status: 'proposed' })).toBe(false);
    }
    expect(() => sequence(session, 'lowercase', 640, 480, build().frames)).toThrow();
  });
});

it('keeps letter checks outside the word submission format', () => {
  const take = sequence(session, 'LETTER-A', 640, 480, [frame(0), frame(100), frame(200)]);
  const item = JSON.parse(exportLetter(take, 'A'));
  expect(item.format).toBe('signify-letter-check-1');
  expect(item.take.consent).toEqual(take.consent);
  expect(item.letter).toBe('A');
  expect(staticLetters).toHaveLength(24);
  expect(staticLetters).not.toContain('J');
  expect(staticLetters).not.toContain('Z');
  expect(() => exportLetter(take, 'B')).toThrow();
});
