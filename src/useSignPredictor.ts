/// <reference types="vite/client" />
import { useEffect, useState, type RefObject } from 'react';
import { recognition } from './config';
import handsScript from '@mediapipe/hands/hands.js?url';
import type { Hands } from '@mediapipe/hands';
import type { Prediction } from './types';

const endpoint = import.meta.env.VITE_BACKEND_URL || 'http://127.0.0.1:8000/predict';
const empty = () => ({ sign: null, confidence: 0 });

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
    let processing: Promise<void> | undefined;

    async function request(landmarks?: Point[]) {
      if (busy || signal.aborted || Date.now() < retryAt) return;
      busy = true;
      const timeout = new AbortController();
      const deadline = setTimeout(() => timeout.abort(), 3000);
      try {
        const response = await fetch(landmarks ? endpoint : endpoint.replace(/\/predict$/, '/health'), {
          signal: AbortSignal.any([signal, timeout.signal]),
          ...(landmarks && {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ landmarks }),
          }),
        });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (signal.aborted) return;
        if (landmarks) {
          setPrediction(!data.error && /^[A-Z]$/.test(data.predicted_sign) &&
            typeof data.confidence === 'number' && data.confidence >= 0 && data.confidence <= 1
            ? { sign: data.predicted_sign, confidence: data.confidence } : empty());
        } else if (data.status !== 'ok') throw new Error();
        setStatus('live');
      } catch {
        if (signal.aborted) return;
        setStatus('unreachable');
        setPrediction(empty());
        retryAt = Date.now() + 5000;
      } finally {
        clearTimeout(deadline);
        busy = false;
      }
    }

    void request();
    const health = setInterval(() => void request(), 5000);
    let hands: Hands;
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
        if (!points) setPrediction(empty());
        else void request(points.map(({ x, y, z }) => ({ x, y, z })));
      });
      void frame();
    }

    async function frame() {
      const video = ref.current;
      const start = performance.now();
      try {
        if (video && video.readyState >= 2) {
          processing = hands.send({ image: video });
          await processing;
        }
      } catch {
        if (!signal.aborted) {
          setPrediction(empty());
          setError('Hand tracking failed. Check your connection and restart the camera.');
        }
        return;
      }
      if (!signal.aborted) timer = window.setTimeout(frame, recognition.intervalMs - (performance.now() - start));
    }
    void initialize().catch(() => {
      if (!signal.aborted) setError('Could not load hand tracking. Restart the camera.');
    });
    return () => {
      controller.abort();
      clearInterval(health);
      clearTimeout(timer);
      void Promise.resolve(processing).catch(() => {}).then(() => hands?.close()).catch(() => {});
    };
  }, [enabled, ref]);

  return { prediction, status, error };
}

type Point = { x: number; y: number; z: number };
