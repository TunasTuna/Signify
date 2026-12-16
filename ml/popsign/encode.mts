// Use the live 25-instant encoder, including dropped-hand masks and elapsed time.
import { readFileSync } from 'node:fs';
import { encode, inputWidth } from '../../src/words/features.ts';
import { suggest } from '../../src/words/predict.ts';

const weights = new Float32Array(Uint8Array.from(readFileSync('src/words/dynasl.bin')).buffer);
type Raw = { t: number[]; hands: number[][][][] };
function hand(h: number[][]) {
  return h.flat().some(Boolean) ? h.map(([x, y, z]) => ({ x, y, z })) : null;
}
const clips: Raw[] = JSON.parse(readFileSync(0, 'utf8'));
console.log(JSON.stringify(clips.map(({t, hands}) => {
  const frames = hands.map(([l, r], i) => ({
    left_hand: hand(l), right_hand: hand(r), t_ms: t[i], pose: null,
  }));
  const input = encode(frames)?.input;
  // Test the existing motion and coverage rule separately from the score.
  let eligible = true;
  try { suggest(frames, false, weights); }
  catch (e) {
    if (!(e instanceof Error)) throw e;
    if (/movement|hands in view/.test(e.message)) eligible = false;
    else if (!/Not recognized/.test(e.message)) throw e;
  }
  return { input: Array.from(input ?? new Float32Array(inputWidth)), eligible };
})));
