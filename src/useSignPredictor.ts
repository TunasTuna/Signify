/// <reference types="vite/client" />
import { useEffect, useRef, useState, type RefObject } from 'react';
import { recognition } from './config';
import { initial, Recognizer } from './words/recognizer';
import { specialists } from './words/models';
import { Push } from './words/push';
import type { Token } from './words/tokens';

type Match = { word: string; score: number };

export function useSignPredictor(video: RefObject<HTMLVideoElement>, enabled: boolean,
                                 left: boolean, auto: boolean, onToken: (token: Token) => void) {
  const [result, setResult] = useState(initial);
  const [choices, setChoices] = useState<Match[]>([]);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [attempt, restart] = useState(0);
  const controls = useRef<{start(): void; end(): void; cancel(): void; clear(): void} | null>(null);

  useEffect(() => {
    setResult(initial);
    setReady(false);
    setChoices([]);
    setError('');
    if (!enabled) return;
    const waiting = { ...initial, hint: 'Hold to sign' };
    let reviewing = false, cancelled = false, request = 0, last = -Infinity, timestamp = -1;
    const models = specialists(left, options => {
      reviewing = true;
      setChoices(options);
    });
    let machine = new Recognizer(models, left);
    const push = new Push(models, left);
    let tracker: Awaited<ReturnType<typeof import('./contribute/tracker').createTracker>>;
    function publish(next: typeof initial) {
      if (next.token?.kind === 'letter') onToken(next.token);
      setResult(reviewing ? { ...next, hint: next.token ? 'Choose a match' : 'Not recognized, try again' } : next);
    }
    function close() {
      cancelAnimationFrame(request);
      tracker?.close();
      tracker = undefined;
      controls.current = null;
    }
    function fail() {
      close();
      if (!cancelled) {
        setReady(false);
        setError('Tracking unavailable. Retry or reload the page.');
      }
    }
    const clear = () => {
      reviewing = false;
      setChoices([]);
      setResult(auto ? initial : waiting);
    };
    const cancel = () => {
      push.cancel();
      machine = new Recognizer(models, left);
      clear();
    };
    function read(t: number) {
      if (cancelled) return;
      try {
        const el = video.current;
        if (!document.hidden && !reviewing && (auto || push.active) &&
            el && el.readyState >= 2 && t - last >= recognition.frameMs && timestamp !== el.currentTime) {
          last = t;
          timestamp = el.currentTime;
          publish((auto ? machine : push).step(tracker.read(el, t, t)));
        }
        request = requestAnimationFrame(read);
      } catch { fail(); }
    }
    setResult({ ...initial, hint: 'Starting tracker…' });
    import('./contribute/tracker').then(async ({createTracker}) => {
      if (cancelled) return;
      tracker = await createTracker();
      if (cancelled) return close();
      controls.current = { clear, cancel,
        start() { if (!auto && !reviewing && !push.active) { clear(); push.begin(); } },
        end() { if (push.active) publish(push.end(performance.now())); },
      };
      setReady(true);
      clear();
      request = requestAnimationFrame(read);
    }).catch(fail);
    const blur = () => { if (push.active || (auto && !reviewing)) cancel(); };
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', blur);
    return () => {
      cancelled = true;
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', blur);
      close();
    };
  }, [enabled, attempt, left, auto, video, onToken]);

  useEffect(() => {
    if (!ready || auto) return;
    function key(e: KeyboardEvent) {
      if (e.code !== 'Space') return;
      if (e.type === 'keyup') { controls.current?.end(); return; }
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target instanceof Element &&
        e.target.closest('textarea,input,button,select,a,[contenteditable]'))) return;
      e.preventDefault();
      if (!e.repeat) controls.current?.start();
    }
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
    };
  }, [ready, auto]);

  return { ...result, choices, controls, ready, error,
    status: !enabled ? 'Off' : error ? 'Paused' : 'On device',
    retry: () => restart(x => x + 1) };
}
