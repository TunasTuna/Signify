import type { Point } from '../contribute/sequence';

export function letterLogits(points: Point[], weights: Float32Array) {
  if (points.length !== 21 || weights.length !== 64*128 + 129*64 + 65*26) {
    throw Error('Incomplete letter input or model');
  }
  const wrist = points[0];
  const coords = points.map(p => [p.x - wrist.x, p.y - wrist.y, p.z - wrist.z]);
  const scale = Math.max(...coords.map(p => Math.hypot(...p))) || 1;
  let x = Float32Array.from(coords.flat(), n => n / scale);
  let offset = 0;
  for (const width of [128, 64, 26]) {
    const bias = offset + width * x.length;
    const next = new Float32Array(width);
    for (let i = 0; i < width; i++) {
      let value = weights[bias + i];
      for (const feature of x) value += weights[offset++] * feature;
      next[i] = width === 26 ? value : Math.max(0, value);
    }
    x = next;
    offset += width;
  }
  return x;
}

export function letter(points: Point[], weights: Float32Array) {
  const logits = letterLogits(points, weights);
  const top = Math.max(...logits);
  const sign = String.fromCharCode(65 + logits.indexOf(top));
  return { sign, confidence: 1 / logits.reduce((s, n) => s + Math.exp(n - top), 0) };
}
