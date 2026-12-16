// Local dev console only. No import into the application and no upload.
export function forward(input: Float32Array, weights: Float32Array) {
  if (input.length !== 680 || weights.length !== 154033) throw Error('Unexpected checkpoint');
  let offset = 0;
  for (const n of [192, 96, 49]) {
    const out = new Float32Array(n);
    const bias = offset + n * input.length;
    for (let row = 0; row < n; row++) {
      let z = weights[bias + row];
      for (let j = 0; j < input.length; j++) z += weights[offset++] * input[j];
      out[row] = n === 49 ? z : Math.max(0, z);
    }
    input = out;
    offset += n;
  }
  return input;
}

export async function benchmark(file: File) {
  const weights = new Float32Array(await file.arrayBuffer());
  const x = Float32Array.from({ length: 680 }, (_, i) => Math.sin(i));
  const times: number[] = [];
  for (let i = 0; i < 520; i++) {
    x[i] = i / 520;
    const t = performance.now();
    forward(x, weights);
    if (i >= 20) times.push(performance.now() - t);
  }
  times.sort((a,b) => a-b);
  return { medianMs: times[249], p95Ms: times[474], maxMs: times.at(-1) };
}
