import { expect, test } from 'vitest';
import { advance, initialHold } from './hold';

function sequence(input: string) {
  return [...input].reduce((state, letter, index) => advance(state, {
    sign: letter === '-' ? null : letter.toUpperCase(),
    confidence: letter === 'a' ? 0.69 : 0.7,
  }, index * 150), initialHold);
}

test('flicker still yields A', () => expect(sequence('AABAA').sign).toBe('A'));
test('three new votes start a new hold', () => {
  expect(sequence('AAAAABBB')).toMatchObject({ sign: 'B', progress: 0 });
});
test('low confidence abstains', () => expect(sequence('AAaaa').sign).toBeNull());
test('no hand releases a hold', () => expect(sequence('AAAA---').sign).toBeNull());
test('two missed frames preserve the original start', () => {
  expect(sequence('AAAA--A').start).toBe(300);
  expect(sequence('AAAABA').start).toBe(300);
});
test('a long interruption invalidates previous votes', () => {
  expect(advance(sequence('AAAA'), { sign: 'A', confidence: 1 }, 1200).sign).toBeNull();
});
test('confirmation requires fresh evidence after the hold duration', () => {
  expect(sequence('AAAAAAAAA-').committed).toBe(false);
  expect(sequence('AAAAAAAAA-A').committed).toBe(true);
});
