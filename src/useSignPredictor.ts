/// <reference types="vite/client" />
import { useEffect, useState, type RefObject } from 'react';
import { recognition } from './config';
import { initial, Recognizer } from './words/recognizer';
import { specialists } from './words/models';
import type { Token } from './words/tokens';

export function useSignPredictor(video: RefObject<HTMLVideoElement>, enabled: boolean,
                                 left: boolean, onToken: (token: Token) => void) {
  const [result, setResult] = useState(initial);
  const [error, setError] = useState('');
  const [attempt, restart] = useState(0);
  useEffect(() => {
    setResult(initial);
    setError('');
    if (!enabled) return;
    const machine = new Recognizer(specialists(left));
    let cancelled = false, request = 0, last = -Infinity, timestamp = -1;
    let tracker: Awaited<ReturnType<typeof import('./contribute/tracker').createTracker>>;
    function close() {
      cancelAnimationFrame(request);
      tracker?.close();
      tracker = undefined;
    }
    function fail() {
      close();
      if (!cancelled) setError('Tracking unavailable. Retry or reload the page.');
    }
    function read(t: number) {
      if (cancelled) return;
      try {
        const el = video.current;
        if (el && el.readyState >= 2 && t - last >= recognition.frameMs && timestamp !== el.currentTime) {
          last = t;
          timestamp = el.currentTime;
          const next = machine.step(tracker.read(el, t, t));
          if (next.token) onToken(next.token);
          setResult(next);
        }
        request = requestAnimationFrame(read);
      } catch { fail(); }
    }
    setResult({ ...initial, hint: 'Starting tracker…' });
    import('./contribute/tracker').then(async ({createTracker}) => {
      if (cancelled) return;
      tracker = await createTracker();
      if (cancelled) close();
      else request = requestAnimationFrame(read);
    }).catch(fail);
    return () => { cancelled = true; close(); };
  }, [enabled, attempt, left, video, onToken]);
  return { ...result, error, status: !enabled ? 'Off' : error ? 'Paused' : 'On device',
    retry: () => restart(x => x + 1) };
}
