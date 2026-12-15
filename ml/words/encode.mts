// The Python trainer passes only raw hand coordinates on stdin.
import { readFileSync, writeFileSync } from 'node:fs';
import { encode, samples, frameWidth, inputWidth } from '../../src/words/features.ts';

const bytes = readFileSync(0);
const values = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
const count = values.length / (samples * 126);
if (!Number.isInteger(count)) throw Error('Unexpected hand dimensions');
const width = inputWidth + frameWidth;
const result = new Float32Array(count * width);
function hand(offset: number) {
  return Array.from({ length: 21 }, (_, j) => {
    const k = offset + 3 * j;
    return { x: values[k], y: values[k + 1], z: values[k + 2] };
  });
}
for (let i = 0; i < count; i++) {
  const frames = Array.from({ length: samples }, (_, j) => {
    const offset = (i * samples + j) * 126;
    return { t_ms: j * 60, left_hand: hand(offset), right_hand: hand(offset + 63), pose: null };
  });
  const encoded = encode(frames);
  if (!encoded) continue;
  result.set(encoded.input, i * width);
  result.set(encoded.middle, i * width + inputWidth);
}
writeFileSync(1, result);
