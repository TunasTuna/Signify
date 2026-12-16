import { describe, expect, it } from 'vitest';
import { Recognizer } from './recognizer';
import { join, type Token } from './tokens';

function play(path: (number | null)[], confidence = .99) {
  const machine = new Recognizer({
    letter: () => ({ sign: 'A', confidence }), word: () => 'BOOK',
  });
  return path.map((x, i) => machine.step({ t_ms: i * 75, pose: null, left_hand: null,
    right_hand: x === null ? null : Array.from({length: 21}, (_, j) => ({ x, y: .5 - j / 100, z: 0 })),
  })).flatMap(r => r.token?.sign ?? []);
}
const still = Array(40).fill(.5);
const idle = Array(10).fill(null);
const moving = Array.from({ length: 14 }, (_, i) => .25 + i * .025);

describe('one stream', () => {
  it('ignores a brief flicker and blocks a duplicate until release', () => {
    expect(play([...still, null, ...still, ...idle, ...still])).toEqual(['A', 'A']);
  });
  it('rejects weak or interrupted holds and long idle periods', () => {
    expect(play(still, .6)).toEqual([]);
    expect(play([...still.slice(0, 10), ...idle, ...Array(8000).fill(null)])).toEqual([]);
  });
  it('finishes a movement once on stopping or leaving view', () => {
    expect(play([...moving, ...idle])).toEqual(['BOOK']);
    expect(play([...moving, ...Array(60).fill(moving.at(-1))])).toEqual(['BOOK']);
  });
  it('never cuts a sustained motion into words', () => {
    expect(play([...Array(10).fill(moving).flat(), ...idle])).toEqual([]);
  });
  it('joins letters but separates words and long pauses', () => {
    const items: Token[] = ['BOOK', 'A', 'A', 'HELP', 'B', 'C'].map((sign, i) =>
      ({ sign, at: i === 5 ? 14000 : i * 2000, kind: sign.length === 1 ? 'letter' : 'word' }));
    const last = items.reduce<ReturnType<typeof join>>((prev, item) => join(prev?.after ?? '', prev, item), undefined as ReturnType<typeof join>);
    expect(last.after).toBe('BOOK AA HELP B C');
    expect(last.before).toBe('BOOK AA HELP B');
  });
});
