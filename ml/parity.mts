import { readFileSync } from 'node:fs';
import { letterLogits } from '../src/words/letters.ts';

const data = readFileSync('src/words/letters.bin');
const weights = new Float32Array(data.buffer, data.byteOffset, data.length / 4);
const tests: number[][][] = JSON.parse(readFileSync(0, 'utf8'));
console.log(JSON.stringify(tests.map(points => Array.from(letterLogits(
  points.map(([x,y,z]) => ({x,y,z})), weights)))));
