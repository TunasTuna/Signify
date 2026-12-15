import { useCallback, useEffect, useRef, useState } from 'react';
import { type Frame, type Session, sequence } from './sequence';
import { createTracker } from './tracker';
import { trackingMessage } from './runtime';

type Phase = 'idle' | 'preparing' | 'requesting' | 'ready' | 'countdown' | 'recording' | 'review';
type Tracker = Awaited<ReturnType<typeof createTracker>>;

function cameraMessage(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'Camera permission denied. Allow access in your browser and retry.';
    if (error.name === 'NotFoundError') return 'No camera found. Connect a camera and retry.';
  }
  return 'Camera unavailable. Close other camera apps and try again.';
}

export function useRecorder(session: Session, sign: string) {
  return useCapture((w, h, frames) => sequence(session, sign, w, h, frames));
}

export function useCapture<T>(
  finish: (width: number, height: number, frames: Frame[]) => T,
  { duration = 3000, handsOnly = false } = {},
) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(3);
  const [take, setTake] = useState<T | null>(null);
  const [error, setError] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const tracker = useRef<Tracker | null>(null);
  const generation = useRef(0);
  const timer = useRef<number>(0);
  const stream = useRef<MediaStream | null>(null);

  const stop = useCallback(() => {
    generation.current++;
    clearTimeout(timer.current);
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    tracker.current?.close();
    tracker.current = null;
  }, []);

  const discard = useCallback(() => {
    stop();
    setTake(null);
    setError('');
    setPhase('idle');
  }, [stop]);

  useEffect(() => {
    const interrupt = () => {
      if (document.hidden && (stream.current || tracker.current)) discard();
    };
    document.addEventListener('visibilitychange', interrupt);
    return () => { stop(); document.removeEventListener('visibilitychange', interrupt); };
  }, [discard, stop]);

  async function prepare() {
    discard();
    const id = generation.current;
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Open this page on HTTPS or localhost in a browser with camera support.');
      return;
    }
    setPhase('preparing');
    try {
      const active = await createTracker(handsOnly);
      if (id !== generation.current || document.hidden) {
        active.close();
        if (id === generation.current) discard();
        return;
      }
      tracker.current = active;
    } catch (error) {
      if (id === generation.current) {
        discard();
        setError(trackingMessage(error, handsOnly));
      }
      return;
    }
    setPhase('requesting');
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      if (id !== generation.current) { media.getTracks().forEach(t => t.stop()); return; }
      stream.current = media;
      media.getVideoTracks()[0].onended = () => {
        if (id === generation.current) { discard(); setError('Camera disconnected. Reconnect and try again.'); }
      };
      const el = video.current!;
      el.srcObject = media;
      await el.play();
      if (id === generation.current) setPhase('ready');
    } catch (e) {
      if (id === generation.current) { discard(); setError(cameraMessage(e)); }
    }
  }

  function record() {
    if (phase !== 'ready') return;
    const el = video.current!;
    const { videoWidth: width, videoHeight: height } = el;
    const start = performance.now() + 3000;
    const frames: Frame[] = [];
    let last = -1;
    const tick = () => {
      const now = performance.now();
      const elapsed = Math.floor(now - start);
      if (elapsed >= duration) {
        stop();
        try {
          setTake(finish(width, height, frames));
          setPhase('review');
        } catch (e) {
          setError((e as Error).message);
          setPhase('idle');
        }
        return;
      }
      if (elapsed < 0) {
        setPhase('countdown');
        setSeconds(Math.ceil(-elapsed / 1000));
      } else {
        setPhase('recording');
        setSeconds(Math.ceil((duration - elapsed) / 1000));
        if (el.readyState >= 2 && el.currentTime !== last) {
          last = el.currentTime;
          try {
            if (el.videoWidth !== width || el.videoHeight !== height) throw Error('Frame size changed');
            frames.push(tracker.current!.read(el, now, elapsed));
          } catch {
            discard();
            setError('Tracking interrupted. Keep the camera steady and try again.');
            return;
          }
        }
      }
      timer.current = window.setTimeout(tick, Math.max(1, 67 - (performance.now() - now)));
    };
    tick();
  }

  return { video, take, phase, seconds, error, prepare, record, discard };
}
