import { FilesetResolver, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
import hands from '../../.cache/signify/hand_landmarker.txt?raw';
import pose from '../../.cache/signify/pose_landmarker_lite.txt?raw';
import loader from '../../.cache/signify/js.txt?raw';
import wasm from '../../.cache/signify/wasm.txt?raw';
import { sample } from './sequence';

function unpack(data: string) {
  const decoded = atob(data);
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = decoded.charCodeAt(i);
  return bytes;
}

// Both bootstraps use the same global ModuleFactory. Serialize them, including
// a retry after the user cancels a previous initialization.
let loading = Promise.resolve();
export function createTracker() {
  const next = loading.then(initialize);
  loading = next.then(() => {}, () => {});
  return next;
}

async function initialize() {
  if (!await FilesetResolver.isSimdSupported()) throw Error('This browser needs WebAssembly SIMD. Try a current browser.');
  const files = {
    wasmLoaderPath: 'data:text/javascript;base64,' + loader,
    wasmBinaryPath: 'data:application/wasm;base64,' + wasm,
  };
  const hand = await HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: unpack(hands) }, runningMode: 'VIDEO', numHands: 2,
  });
  try {
    const body = await PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetBuffer: unpack(pose) }, runningMode: 'VIDEO', numPoses: 1,
    });
    return {
      read(video: HTMLVideoElement, time: number, elapsed: number) {
        const result = hand.detectForVideo(video, time);
        return sample(elapsed, result, body.detectForVideo(video, time).landmarks[0]);
      },
      close() { hand.close(); body.close(); },
    };
  } catch (error) {
    hand.close();
    throw error;
  }
}
