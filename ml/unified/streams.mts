import { readFileSync } from 'node:fs';
import { Recognizer } from '../../src/words/recognizer.ts';
import { letter } from '../../src/words/letters.ts';
import { suggest } from '../../src/words/predict.ts';
import type { Frame } from '../../src/contribute/sequence.ts';

function load(name: string) {
  const bytes = readFileSync('src/words/' + name + '.bin');
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
}
const letters = load('letters'), words = load('dynasl');
const clips: number[][][][][] = JSON.parse(readFileSync(0, 'utf8'));
function hand(points?: number[][]) {
  return points?.some(p => p.some(Boolean)) ? points.map(([x,y,z]) => ({x,y,z})) : null;
}
function word(frames: Frame[]) {
  try { return suggest(frames, false, words); }
  catch { return null; }
}
console.log(JSON.stringify(clips.map(clip => {
  const machine = new Recognizer({ letter: p => letter(p, letters), word });
  const frames: Frame[] = clip.map(([l,r], i) => ({
    t_ms: i * 40, left_hand: hand(l), right_hand: hand(r), pose: null,
  }));
  // Match the 60 ms minimum interval on a nominal 25 fps stream.
  const sampled = frames.filter((_, i) => i % 2 === 0);
  const tail = Array.from({length: 6}, (_, i) => ({
    t_ms: frames.length * 40 + i * 80, left_hand: null, right_hand: null, pose: null,
  }));
  const tokens = [...sampled, ...tail].flatMap(f => machine.step(f).token?.sign ?? []);
  return { isolated: word(frames), tokens };
})));
