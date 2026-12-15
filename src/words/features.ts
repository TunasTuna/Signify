import { recognition as c } from '../config';
import type { Frame } from '../contribute/sequence';

export const samples = 25;
export const handWidth = 68; // 21 xyz triples, wrist xy, displacement xy, presence
export const frameWidth = handWidth * 2;
export const inputWidth = frameWidth * 5;

// DynASL-24 records 25 unflipped frames, left hand then right. Keep the same
// feature code for training and live inference, including absent-hand masks.
export function encode(frames: Frame[], reflect = false) {
  if (frames.length < 3) return null;
  const raw = new Float32Array(samples * frameWidth);
  const sums = [0, 0, 0, 0];
  const counts = [0, 0];
  let seen = 0;
  let index = 0;
  const start = frames[0].t_ms;
  const duration = frames.at(-1)!.t_ms - start;
  if (duration <= 0) return null;
  for (let i = 0; i < samples; i++) {
    const t = start + duration * i / (samples - 1);
    while (index + 1 < frames.length && frames[index].t_ms + frames[index + 1].t_ms < 2 * t) index++;
    const frame = frames[index];
    if (Math.abs(frame.t_ms - t) > c.maxSampleGap) continue;
    let found = false;
    for (let side = 0; side < 2; side++) {
      const hand = (side === 0) !== reflect ? frame.left_hand : frame.right_hand;
      if (hand?.length !== 21) continue;
      const wrist = hand[0];
      const scale = Math.max(...hand.map(p => Math.hypot(p.x - wrist.x, p.y - wrist.y, p.z - wrist.z)));
      if (!Number.isFinite(scale) || scale < c.minScale) continue;
      const offset = i * frameWidth + side * handWidth;
      hand.forEach((p, j) => {
        raw[offset + 3 * j] = (p.x - wrist.x) / scale * (reflect ? -1 : 1);
        raw[offset + 3 * j + 1] = (p.y - wrist.y) / scale;
        raw[offset + 3 * j + 2] = (p.z - wrist.z) / scale;
      });
      raw[offset + 63] = ((reflect ? 1 - wrist.x : wrist.x) - .5) * 2;
      raw[offset + 64] = (wrist.y - .5) * 2;
      sums[side * 2] += raw[offset + 63];
      sums[side * 2 + 1] += raw[offset + 64];
      counts[side]++;
      raw[offset + 67] = 1;
      found = true;
    }
    if (found) seen++;
  }
  if (seen < c.minSeen) return null;
  const middle = raw.slice(12 * frameWidth, 13 * frameWidth);
  const input = new Float32Array(inputWidth);
  for (let i = 0; i < samples; i++) {
    const base = i * frameWidth;
    for (let side = 0; side < 2; side++) {
      const offset = base + side * handWidth;
      if (!raw[offset + 67]) continue;
      for (let axis = 0; axis < 2; axis++) {
        const mean = sums[side * 2 + axis] / counts[side];
        raw[offset + 65 + axis] = 2 * (raw[offset + 63 + axis] - mean);
      }
    }
    const bin = Math.floor(i / 5) * frameWidth;
    for (let j = 0; j < frameWidth; j++) input[bin + j] += raw[base + j] / 5;
  }
  return { input, middle };
}
