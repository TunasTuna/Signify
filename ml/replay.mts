// Accept only locally provided in-memory frames, never upload or persist them.
import { readFileSync } from 'node:fs';
import { Recognizer } from '../src/words/recognizer.ts';
import { letter } from '../src/words/letters.ts';
import { suggest } from '../src/words/predict.ts';
import type { Frame } from '../src/contribute/sequence.ts';

function weights(name: string) {
  const bytes = readFileSync('src/words/' + name + '.bin');
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
}
const alphabet = weights('letters'), vocabulary = weights('dynasl');
const machine = new Recognizer({
  letter: p => letter(p, alphabet),
  word(frames) {
    try { return suggest(frames, process.argv.includes('--left'), vocabulary); }
    catch { return null; }
  },
});

const path = process.argv[2];
const idle = path === '--idle';
const frames: Frame[] = idle ? Array.from({ length: 10000 }, (_, i) => ({
  t_ms: i * 60, pose: null, left_hand: null,
  right_hand: i % 200 < 100 ? null : Array.from({ length: 21 }, (_, j) => ({
    x: .4 + Math.sin(i / 12) * .16 + Math.cos(j) * .04, y: .6 - j * .008, z: j * .001,
  })),
})) : JSON.parse(readFileSync(path, 'utf8')).frames;
const tokens = frames.flatMap(frame => machine.step(frame).token ?? []);
console.log({ frames: frames.length, count: tokens.length, tokens: idle ? tokens.slice(0, 5) : tokens });
