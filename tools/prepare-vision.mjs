// Build-time only. Inline the tracker in the lazy contribution page so the
// camera can open, stop and reopen offline without a service worker or CDN.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const dir = '.cache/signify';
await mkdir(dir, { recursive: true });

async function model(group, name, digest) {
  const file = `${dir}/${name}.task`;
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  let bytes = await readFile(file).catch(() => null);
  if (!bytes || hash(bytes) !== digest) {
    const url = `https://storage.googleapis.com/mediapipe-models/${group}/${name}/float16/1/${name}.task`;
    const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (!response.ok) throw Error(`Cannot download ${name}: ${response.status}`);
    bytes = Buffer.from(await response.arrayBuffer());
    if (hash(bytes) !== digest) throw Error(`Invalid checksum for ${name}`);
    await writeFile(file, bytes);
  }
  await writeFile(`${dir}/${name}.txt`, bytes.toString('base64'));
}

await Promise.all([
  model('hand_landmarker', 'hand_landmarker', 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1'),
  model('pose_landmarker', 'pose_landmarker_lite', '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a'),
]);
for (const ext of ['js', 'wasm']) {
  const path = import.meta.resolve(`@mediapipe/tasks-vision/vision_wasm_internal.${ext}`);
  const data = await readFile(fileURLToPath(path));
  await writeFile(`${dir}/${ext}.txt`, data.toString('base64'));
}
