import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advance, cancelHold, initialHold, interrupt } from './hold';
import { characterCount, editMessage } from './message';

// Uppercase is at the cutoff, lowercase is just below and "-" is no hand.
function sequence(input: string, state = initialHold, start = 0) {
  return [...input].reduce((hold, letter, index) => advance(hold, {
    sign: letter === '-' ? null : letter.toUpperCase(),
    confidence: letter === letter.toLowerCase() ? 0.69 : 0.7,
  }, start + index * 150), state);
}

test('a majority is required and uncertain samples abstain', () => {
  assert.equal(sequence('AAaaa').sign, null);
  assert.equal(sequence('AABAA').sign, 'A');
  assert.equal(sequence('AAAAABBB').sign, 'B');
  assert.equal(sequence('AAAAABBB').progress, 0);
});

test('tolerate two misses but require current evidence to confirm', () => {
  assert.equal(sequence('AAAA--A').start, 300);
  assert.equal(sequence('AAAA---').sign, null);
  assert.ok(sequence('AAAAAAAAA-').progress < 100);
  assert.equal(sequence('AAAAAAAAA-A').progress, 100);
});

test('a stalled request or interrupted stream cannot finish a hold', () => {
  const near = sequence('AAAAAAAAA');
  assert.equal(sequence('A', near, 2200).progress, 0);
  assert.equal(sequence('A', interrupt(near), 1350).progress, 0);
});

test('clear blocks a pending sign until release or a new majority', () => {
  const cancelled = cancelHold(sequence('AAAAA'), 'A');
  assert.equal(sequence('AAAAAAAAAAAA', cancelled, 750).progress, 0);
  assert.equal(sequence('---AAAAAAAAAA', cancelled, 750).progress, 100);
  assert.equal(sequence('BBBBBBBBBB', cancelled, 750).progress, 100);
});

test('confidence dips and network outages do not count as release', () => {
  const confirmed = sequence('AAAAAAAAAA');
  assert.equal(confirmed.blocked, 'A');
  assert.equal(sequence('aaaaAAAAAAAAAAAA', confirmed, 1500).progress, 0);
  assert.equal(sequence('AAAAAAAAAAAA', interrupt(confirmed), 2000).progress, 0);
});

test('editing respects the selection, including the start of the draft', () => {
  assert.deepEqual(editMessage('CHDM', 2, 2, ''), { text: 'CDM', caret: 1 });
  assert.deepEqual(editMessage('CAT', 1, 1, ' '), { text: 'C AT', caret: 2 });
  assert.deepEqual(editMessage('CAT', 0, 0, ''), { text: 'CAT', caret: 0 });
  assert.deepEqual(editMessage('CHDM', 1, 3, ' '), { text: 'C M', caret: 2 });
  assert.equal(editMessage('CHDM', 1, 3, '').text, 'CM');
});

test('backspace removes a whole grapheme and preserves adjacent scripts', () => {
  for (const symbol of ['👋🏽', '👩‍💻', 'e\u0301', '字']) {
    const prefix = 'می‌روم';
    const caret = prefix.length + symbol.length;
    assert.equal(characterCount(symbol), 1);
    assert.equal(editMessage(prefix + symbol + '語', caret, caret, '').text, prefix + '語');
  }
});
