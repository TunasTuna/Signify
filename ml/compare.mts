import { readFileSync } from 'node:fs';
import { Push } from '../src/words/push.ts';
import { Recognizer } from '../src/words/recognizer.ts';
import type { Point } from '../src/contribute/sequence.ts';
import { letter } from '../src/words/letters.ts';
import { suggest, candidates } from '../src/words/predict.ts';
import type { Frame } from '../src/contribute/sequence.ts';

type Clip = { label: string; frames: Frame[] };
function load(name: string) {
  return new Float32Array(Uint8Array.from(readFileSync('src/words/' + name + '.bin')).buffer);
}
const alphabet = load('letters'), words = load('dynasl');
const clips: Clip[] = JSON.parse(readFileSync(0, 'utf8'));
const report = { oldTop3: 0, total: clips.length, old: 0, push: 0, auto: 0, pushLetters: 0, top3: 0 };
for (const { label, frames } of clips) {
  const models = {
    letter: (points: Point[]) => letter(points, alphabet),
    word(sample: Frame[]) {
      try { return suggest(sample, false, words); } catch { return null; }
    },
  };
  const push = new Push(models);
  const auto = new Recognizer(models);
  if (models.word(frames) === label) report.old++;
  try {
    if (candidates(frames, false, words).some(m => m.word === label)) report.oldTop3++;
  } catch { /* abstention */ }
  const end = frames.at(-1)!.t_ms;
  push.begin();
  for (const frame of frames) push.step(frame);
  const result = push.end(end + 1);
  if (result.token?.sign === label) report.push++;
  if (result.token?.kind === 'letter') report.pushLetters++;
  if (push.moved) {
    try {
      if (candidates(frames, false, words).some(m => m.word === label)) report.top3++;
    } catch { /* abstention */ }
  }
  const tail = Array.from({length: 6}, (_, i) => ({
    t_ms: end + 70 * (i+1), left_hand: null, right_hand: null, pose: null,
  }));
  const sequence = [...frames, ...tail].flatMap(frame => auto.step(frame).token?.sign ?? []);
  if (sequence.length === 1 && sequence[0] === label) report.auto++;
}
console.log(report);
