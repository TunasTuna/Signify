/// <reference types="vite/client" />
import { useEffect, useState, type RefObject } from 'react';
import handsScript from '@mediapipe/hands/hands.js?url';
import type { Hands } from '@mediapipe/hands';
import type { Prediction } from './types';

import { recognition } from './config';
import { maxGapMs } from './hold';

const endpoint = import.meta.env.VITE_BACKEND_URL || 'http://127.0.0.1:8000/predict';
const empty = () => ({ sign: null, confidence: 0, interrupted: true });

function serviceError(status?: number) {
  if (status === 429) return 'Too many requests. Retrying automatically.';
  if (status === 401 || status === 403) return 'Prediction access denied. Check your service permissions.';
  if (status === 400 || status === 422) return 'Hand data was rejected. Move your hand back into view.';
  if (status === 404) return 'Prediction service not found. Check the service address.';
  return 'Prediction service unreachable. Check your connection. Retrying automatically.';
}

// Load as a classic script. The package declares no side effects, so a bare
// import can be removed during bundling even though it registers window.Hands.
let loading: Promise<typeof Hands> | undefined;
function loadHands() {
  return loading ??= new Promise<typeof Hands>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = handsScript;
    script.onload = () => resolve((window as unknown as { Hands: typeof Hands }).Hands);
    script.onerror = () => {
      loading = undefined;
      reject(new Error('Cannot load hand tracking'));
    };
    document.head.append(script);
  });
}

export function useSignPredictor(ref: RefObject<HTMLVideoElement | null>, enabled: boolean) {
  const [prediction, setPrediction] = useState<Prediction>(empty);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setPrediction(empty());
    setStatus(enabled ? 'checking' : 'idle');
    setError('');
    if (!enabled) return;

    const controller = new AbortController();
    const { signal } = controller;
    let busy = false;
    let retryAt = 0;
    let timer = 0;
    let expiry = 0;
    function delayed() {
      if (signal.aborted) return;
      setPrediction(empty());
      setStatus('slow');
      setError('Predictions are delayed. Check your connection and hold again.');
    }
    let processing: Promise<void> | undefined;
    let frameTime = 0;
    let lastVideoTime = -1;
    let handSession = 0;
    let hands: Hands;

    async function request(landmarks?: Point[]) {
      if (busy || signal.aborted || Date.now() < retryAt) return;
      busy = true;
      const session = handSession;
      const captured = frameTime;
      const pending = new AbortController();
      const cancel = () => pending.abort();
      signal.addEventListener('abort', cancel);
      const deadline = setTimeout(cancel, 3000);
      let problem = serviceError();
      try {
        const response = await fetch(landmarks ? endpoint : endpoint.replace(/\/predict$/, '/health'), {
          signal: pending.signal,
          ...(landmarks && {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ landmarks }),
          }),
        });
        if (!response.ok) {
          problem = serviceError(response.status);
          throw new Error();
        }
        problem = 'Unexpected prediction response. Retrying automatically.';
        const data = await response.json();
        if (signal.aborted || (landmarks && session !== handSession)) return;
        if (landmarks) {
          clearTimeout(expiry);
          if (performance.now() - captured > maxGapMs) return delayed();
          if (data?.error === 'no_hand_detected') {
            setPrediction({ sign: null, confidence: 0 });
          } else if (!data?.error && typeof data?.predicted_sign === 'string' &&
              /^[A-Z]$/.test(data.predicted_sign) && typeof data.confidence === 'number' &&
              data.confidence >= 0 && data.confidence <= 1) {
            setPrediction({ sign: data.predicted_sign, confidence: data.confidence, capturedAt: captured });
            expiry = window.setTimeout(delayed, maxGapMs);
          } else throw new Error();
        } else if (data?.status !== 'ok') throw new Error();
        setStatus('live');
        setError('');
      } catch {
        if (signal.aborted || (landmarks && session !== handSession)) return;
        clearTimeout(expiry);
        setStatus('unreachable');
        setError(problem);
        setPrediction(empty());
        retryAt = Date.now() + 5000;
      } finally {
        signal.removeEventListener('abort', cancel);
        clearTimeout(deadline);
        busy = false;
      }
    }

    void request();
    const health = setInterval(() => void request(), 5000);
    function trackingFailed() {
      if (signal.aborted) return;
      controller.abort();
      clearTimeout(expiry);
      clearInterval(health);
      setPrediction(empty());
      setStatus('tracking failed');
      setError('Hand tracking stopped. Check your connection and retry tracking.');
    }
    async function initialize() {
      const Constructor = await loadHands();
      if (signal.aborted) return;
      hands = new Constructor({
        locateFile: file => 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/' + file,
      });
      hands.setOptions({ maxNumHands: 1, modelComplexity: 1 });
      hands.onResults(results => {
        if (signal.aborted) return;
        const points = results.multiHandLandmarks?.[0];
        if (!points) {
          clearTimeout(expiry);
          handSession++;
          setPrediction({ sign: null, confidence: 0 });
        } else {
          void request(points.map(({ x, y, z }) => ({ x, y, z })));
        }
      });
      void frame();
    }

    async function frame() {
      const video = ref.current;
      const start = performance.now();
      try {
        if (video && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          frameTime = start;
          processing = hands.send({ image: video });
          await processing;
        }
      } catch {
        trackingFailed();
        return;
      }
      if (!signal.aborted) timer = window.setTimeout(frame, recognition.intervalMs - (performance.now() - start));
    }
    void initialize().catch(trackingFailed);
    return () => {
      controller.abort();
      clearInterval(health);
      clearTimeout(timer);
      clearTimeout(expiry);
      void Promise.resolve(processing).catch(() => {}).then(() => hands?.close()).catch(() => {});
    };
  }, [enabled, ref, attempt]);

  return { prediction, status, error, retry: () => setAttempt(value => value + 1) };
}

type Point = { x: number; y: number; z: number };
