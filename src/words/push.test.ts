import { it, expect } from 'vitest';
import { Push } from './push';
import { Recognizer } from './recognizer';
import { rank, words } from './predict';

const models = { letter: () => ({ sign: 'A', confidence: .98 }), word: () => 'HELP' };
function frame(t_ms: number, x = .4) {
  return { t_ms, right_hand: Array.from({ length: 21 }, (_, j) => ({
    x: x + j * .005, y: .5 - j * .01, z: 0,
  })), left_hand: null, pose: null };
}

it('requires a press, confirms on release and ignores repeat releases', () => {
  const press = new Push(models);
  for (let i = 0; i < 500; i++) expect(press.step(frame(i * 80)).token).toBeUndefined();
  press.begin();
  for (let i = 0; i < 25; i++) expect(press.step(frame(i * 72)).token).toBeUndefined();
  expect(press.end(1800).token?.sign).toBe('A');
  expect(press.end(1810).token).toBeUndefined();
});

it('never inserts a held onset or ending as a letter during a movement', () => {
  const press = new Push(models);
  press.begin();
  for (let i = 0; i < 50; i++) press.step(frame(i * 80, i < 21 ? .4 : .6));
  expect(press.end(4000).token?.sign).toBe('HELP');
  const auto = new Recognizer(models);
  auto.step(frame(0)); auto.step(frame(100, .6));
  for (let t = 180; t <= 760; t += 80) expect(auto.step(frame(t, .6)).phase).not.toBe('HELD');
});

it('cancels dropped or aborted presses and masks motion letters', () => {
  const press = new Push({ ...models, letter: () => ({ sign: 'Z', confidence: .99 }) });
  press.begin();
  for (let i = 0; i < 25; i++) press.step(frame(i * 75));
  expect(press.end(1900).token).toBeUndefined();
  press.begin();
  press.step(frame(100)); press.step(frame(1000, .6));
  expect(press.end(1100).token).toBeUndefined();
  press.begin(); press.cancel();
  expect(press.end(2200).token).toBeUndefined();
});

it('ranks three different words from unrounded scores', () => {
  const weights = new Float32Array(67704);
  weights.set([2, 1, 3], weights.length - words.length);
  const choices = rank(new Float32Array(680), weights);
  expect(choices.map(m => m.word)).toEqual([words[2], words[0], words[1]]);
});
