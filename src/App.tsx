import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { flushSync } from 'react-dom';
import { recognition } from './config';
import { advance, initialHold, cancelHold } from './hold';
import { characterCount, editMessage } from './message';
import { useSpeech } from './useSpeech';
import { Moon, Sun } from 'lucide-react';
import { CameraStatus, Prediction } from './types.ts';
import { useSignPredictor } from './useSignPredictor';
const mock = new URLSearchParams(location.search).get('mock') === '1';
const MOCK_PHRASES = ['SIGNIFY', 'HELLO', 'WORLD', 'FAST'];

export default function App() {
  const [isDarkMode, setIsDarkMode] = useState<boolean>(
    () => {
      try { return localStorage.getItem('signify-theme') === 'dark'; }
      catch { return false; }
    },
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [cameraErrorMsg, setCameraErrorMsg] = useState<string>('');

  useEffect(() => {
    try { localStorage.setItem('signify-theme', isDarkMode ? 'dark' : 'light'); }
    catch { /* The theme can still change when storage is blocked. */ }
    document.documentElement.style.colorScheme = isDarkMode ? 'dark' : 'light';
  }, [isDarkMode]);

  const generation = useRef(0);
  const startCamera = useCallback(async () => {
    const id = ++generation.current;
    setCameraStatus('requesting');
    setCameraErrorMsg('');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatus('error');
        setCameraErrorMsg('Camera access requires HTTPS and a supported browser.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      });
      if (generation.current !== id) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      streamRef.current = stream;
      stream.getVideoTracks()[0].onended = () => {
        if (generation.current !== id) return;
        stopCamera();
        setCameraStatus('error');
        setCameraErrorMsg('Camera disconnected. Reconnect it and try again.');
      };
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraStatus('connected');
    } catch (err: unknown) {
      if (generation.current !== id) return;
      setCameraStatus('error');
      setCameraErrorMsg(err instanceof DOMException && err.name === 'NotAllowedError'
        ? 'Camera permission denied. Allow camera access in your browser and retry.'
        : err instanceof DOMException && err.name === 'NotFoundError'
        ? 'Camera not found. Connect a webcam and retry.'
        : 'Camera unavailable. Close other camera apps and try again.');
    }
  }, []);

  const stopCamera = useCallback(() => {
    generation.current++;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraStatus('idle');
  }, []);

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
    };
  }, [startCamera, stopCamera]);

  const live = useSignPredictor(videoRef, !mock && cameraStatus === 'connected');
  const [simulated, setPrediction] = useState<Prediction>({
    sign: null,
    confidence: 0,
  });

  const prediction: Prediction = mock ? simulated : live.prediction;
  const [isMockStreamRunning, setIsMockStreamRunning] = useState<boolean>(true);
  const [forceLowConfidence, setForceLowConfidence] = useState<boolean>(false);
  const [holdDurationMs, setHoldDurationMs] = useState(recognition.holdMs);

  const mockStateRef = useRef<{
    phraseIndex: number;
    charIndex: number;
    holdTicksRemaining: number;
    pauseTicksRemaining: number;
  }>({
    phraseIndex: 0,
    charIndex: 0,
    holdTicksRemaining: 14,
    pauseTicksRemaining: 0,
  });

  const getNextMockPrediction = useCallback((): Prediction => {
    if (forceLowConfidence) {
      return {
        sign: 'A',
        confidence: Number((0.35 + Math.random() * 0.25).toFixed(2)),
      };
    }

    const state = mockStateRef.current;
    const currentPhrase = MOCK_PHRASES[state.phraseIndex % MOCK_PHRASES.length];

    if (state.pauseTicksRemaining > 0) {
      state.pauseTicksRemaining -= 1;
      return { sign: null, confidence: 0.1 };
    }

    if (state.holdTicksRemaining > 0) {
      state.holdTicksRemaining -= 1;
      const currentChar = currentPhrase[state.charIndex % currentPhrase.length];
      const confidence = Number((0.82 + Math.random() * 0.16).toFixed(2));
      return { sign: currentChar, confidence };
    }

    state.charIndex += 1;
    if (state.charIndex >= currentPhrase.length) {
      state.charIndex = 0;
      state.phraseIndex += 1;
      state.pauseTicksRemaining = 4;
    } else {
      state.pauseTicksRemaining = 2;
    }
    state.holdTicksRemaining = 14;

    return { sign: null, confidence: 0.2 };
  }, [forceLowConfidence]);

  const [manual, setManual] = useState<string | null>(null);
  const pointer = useRef<number | null>(null);
  const release = useCallback(() => {
    pointer.current = null;
    setManual(null);
    setPrediction({ sign: null, confidence: 0 });
  }, []);

  useEffect(() => {
    if (!mock || (!isMockStreamRunning && !manual)) return;
    const sample = () => setPrediction(manual
      ? { sign: manual, confidence: forceLowConfidence ? 0.52 : 0.95 }
      : getNextMockPrediction());
    sample();
    const timer = setInterval(sample, recognition.intervalMs);
    return () => clearInterval(timer);
  }, [isMockStreamRunning, manual, getNextMockPrediction, forceLowConfidence]);

  useEffect(() => {
    if (!manual) return;
    window.addEventListener('blur', release);
    return () => window.removeEventListener('blur', release);
  }, [manual, release]);

  const editor = useRef<HTMLTextAreaElement>(null);
  const [messageBuffer, setMessageBuffer] = useState('');
  const [cleared, setCleared] = useState('');
  const [added, setAdded] = useState('');
  const speech = useSpeech();
  const [hold, setHold] = useState(initialHold);
  const current = useRef(initialHold);
  const publish = useCallback((next: typeof initialHold) => {
    current.current = next;
    setHold(next);
  }, []);

  useEffect(() => {
    if ((!mock && cameraStatus !== 'connected') || (mock && !isMockStreamRunning && !manual)) {
      publish(initialHold);
      setAdded('');
      return;
    }
    const previous = current.current;
    const next = advance(previous, prediction, prediction.capturedAt ?? performance.now(), holdDurationMs);
    publish(next);
    if (next.progress === 100 && previous.progress !== 100 && next.sign) {
      setMessageBuffer(text => text + next.sign);
      setCleared('');
      setAdded(next.sign);
    } else if (next.progress !== 100) {
      setAdded('');
    }
  }, [prediction, cameraStatus, isMockStreamRunning, manual, holdDurationMs, publish]);

  function changeDraft(text: string) {
    setCleared('');
    setAdded('');
    setMessageBuffer(text);
  }

  function handleClearBuffer() {
    publish(cancelHold(current.current, prediction.sign));
    speech.stop();
    if (messageBuffer) setCleared(messageBuffer);
    setAdded('');
    setMessageBuffer('');
  }

  function edit(insert: '' | ' ') {
    const field = editor.current!;
    const { text, caret } = editMessage(field.value, field.selectionStart, field.selectionEnd, insert);
    flushSync(() => changeDraft(text));
    field.focus();
    field.setSelectionRange(caret, caret);
  }

  const counts = useMemo(() => {
    const chars = characterCount(messageBuffer);
    const words = messageBuffer.match(/\S+/g)?.length ?? 0;
    return `${chars} char${chars === 1 ? '' : 's'} · ${words} word${words === 1 ? '' : 's'}`;
  }, [messageBuffer]);
  const { progress } = hold;
  const isSpeaking = speech.speaking;
  const isConfidenceTooLow = prediction.sign !== null && prediction.confidence < recognition.confidence;
  const guidance = !mock && cameraStatus === 'requesting' ? 'Waiting for permission'
    : !mock && cameraStatus !== 'connected' ? 'Camera off'
    : !mock && live.error ? 'Prediction paused'
    : isConfidenceTooLow ? 'Adjust your hand'
    : hold.blocked && hold.blocked === prediction.sign ? 'Lower your hand to repeat'
    : hold.sign ? `Holding ${hold.sign}`
    : mock && !manual && !isMockStreamRunning ? 'Simulator paused'
    : 'Hold a sign steady';

  return (
    <div
      className="signify-theme min-h-screen bg-white text-slate-900 p-4 sm:p-6 lg:p-8"
      data-theme={isDarkMode ? 'dark' : 'light'}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-[28px] border border-[#1a2d41] bg-[#071b2b]/85 p-4 shadow-[0_0_36px_rgba(53,122,179,0.15)] backdrop-blur-sm sm:p-5">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-black tracking-[-0.04em] text-white sm:text-3xl">Signify</h1>
              <button
                id="btn-theme-toggle"
                type="button"
                onClick={() => setIsDarkMode((current) => !current)}
                aria-label={`Switch to ${isDarkMode ? 'light' : 'dark'} mode`}
                aria-pressed={isDarkMode}
                title={`Switch to ${isDarkMode ? 'light' : 'dark'} mode`}
                className="rounded-full border border-slate-300 bg-white p-2 text-slate-700 transition hover:bg-slate-100"
              >
                {isDarkMode ? <Sun aria-hidden="true" size={16} /> : <Moon aria-hidden="true" size={16} />}
              </button>
              <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-200">
                {mock ? 'Simulator' : live.status === 'tracking failed' ? 'Tracking failed' : 'Backend: ' + live.status}
              </span>
            </div>
            <p className="mt-1 font-mono text-[11px] text-slate-300 sm:text-xs">
              Sign Language Fingerspelling Translator &middot; Confirm-by-Hold Engine
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] sm:text-xs">
            <div
              id="camera-status-indicator"
              className={`rounded-full border px-2.5 py-1.5 font-semibold uppercase ${
                cameraStatus === 'connected'
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                  : cameraStatus === 'requesting'
                  ? 'border-amber-400/30 bg-amber-500/10 text-amber-300'
                  : 'border-slate-500/30 bg-slate-500/10 text-slate-300'
              }`}
            >
              CAM: {cameraStatus === 'connected' ? 'CONNECTED' : cameraStatus.toUpperCase()}
            </div>

            <div
              id="confidence-status-indicator"
              className={`rounded-full border px-2.5 py-1.5 font-semibold uppercase ${
                prediction.sign === null
                  ? 'border-slate-600/40 bg-slate-500/10 text-slate-400'
                  : isConfidenceTooLow
                  ? 'border-rose-400/30 bg-rose-500/10 text-rose-300'
                  : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
              }`}
            >
              {prediction.sign === null
                ? 'CONFIDENCE: IDLE'
                : isConfidenceTooLow
                ? `CONFIDENCE: ${(prediction.confidence * 100).toFixed(0)}% (LOW)`
                : `CONFIDENCE: ${(prediction.confidence * 100).toFixed(0)}% (OK)`}
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="flex flex-col gap-4 lg:col-span-7">
            <div className="rounded-[26px] border border-[#1a2d41] bg-[#071b2b]/80 p-3 shadow-[0_0_30px_rgba(44,96,146,0.12)] sm:p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/80 pb-3">
                <span className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-slate-300">
                  Camera
                </span>
                <div className="text-sm font-semibold empty:hidden" role="status">
                  {added && `Added ${added}`}
                </div>
                <div className="flex items-center gap-2">
                  {cameraStatus === 'connected' || cameraStatus === 'requesting' ? (
                    <button
                      id="btn-stop-camera"
                      onClick={stopCamera}
                      className="rounded-xl border border-slate-600 bg-slate-700/80 px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase text-slate-100 transition hover:bg-slate-600"
                    >
                      {cameraStatus === 'requesting' ? 'Cancel' : 'Stop camera'}
                    </button>
                  ) : (
                    <button
                      id="btn-start-camera"
                      onClick={startCamera}
                      className="rounded-xl border border-sky-500/60 bg-sky-500/80 px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase text-slate-950 transition hover:bg-sky-400"
                    >
                      {cameraStatus === 'error' ? 'Retry camera' : 'Start camera'}
                    </button>
                  )}
                </div>
              </div>

              <div role="status" className="text-sm">
                {!mock && live.error && (
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span>{live.error}</span>
                    <button className="font-semibold underline" onClick={live.retry}>
                      {live.status === 'tracking failed' ? 'Retry tracking' : 'Retry now'}
                    </button>
                  </div>
                )}
              </div>

              <div className="mb-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>{guidance}</span>
                  <span className="tabular-nums">{holdDurationMs / 1000} s hold</span>
                </div>
                <div
                  id="hold-timer-container"
                  role="progressbar"
                  aria-label="Letter confirmation"
                  aria-valuenow={progress}
                  className="h-2 w-full overflow-hidden rounded-full bg-slate-800"
                >
                  <div id="hold-timer-bar" className="h-full bg-current motion-safe:transition-[width]"
                    style={{ width: `${progress}%` }} />
                </div>
              </div>

              <div className="relative flex aspect-4/3 items-center justify-center overflow-hidden rounded-[22px] border border-slate-700 bg-slate-950">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`h-full w-full object-cover -scale-x-100 ${
                    cameraStatus === 'connected' ? 'block' : 'hidden'
                  }`}
                />

                {cameraStatus !== 'connected' && (
                  <div role="status" className="max-w-sm px-4 py-12 text-center text-white">
                    {cameraStatus === 'requesting' ? 'Allow camera access in your browser.'
                      : cameraStatus === 'error' ? cameraErrorMsg
                      : 'Camera stopped. Select Start camera to practice.'}
                  </div>
                )}

                {(mock || cameraStatus === 'connected') && (
                  <div className="absolute start-3 top-3 max-w-[90%] rounded-full bg-black/80 px-3 py-1.5 text-sm text-white">
                    Prediction <strong>{prediction.sign ?? '—'}</strong>
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-4 lg:col-span-5">
            <div className="space-y-3 rounded-[26px] border border-[#1a2d41] bg-[#071b2b]/80 p-4 shadow-[0_0_30px_rgba(44,96,146,0.12)]">
              <div className="flex flex-wrap gap-2 items-center justify-between border-b border-slate-700/80 pb-2">
                <label
                  htmlFor="message-buffer-input"
                  className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-slate-300"
                >
                  Your message
                </label>
                <span className="font-mono text-[10px] text-slate-400">
                  {counts}
                </span>
              </div>

              <div className="relative">
                <textarea
                  id="message-buffer-input"
                  ref={editor}
                  dir="auto"
                  rows={4}
                  value={messageBuffer}
                  onChange={(e) => changeDraft(e.target.value)}
                  placeholder="Sign or type a message…"
                  className="w-full resize-none rounded-2xl border border-slate-700 bg-slate-900/80 p-3 font-mono text-lg font-bold tracking-[0.18em] text-slate-100 outline-none transition focus:border-sky-400 focus:bg-slate-900"
                />
              </div>

              <div className="message-actions grid gap-2">
                <button
                  id="btn-space"
                  onClick={() => edit(' ')}
                  className="rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 font-mono text-[10px] font-bold uppercase text-slate-100 transition hover:bg-slate-700"
                >
                  Space
                </button>
                <button
                  id="btn-backspace"
                  onClick={() => edit('')}
                  disabled={messageBuffer.length === 0}
                  className="rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 font-mono text-[10px] font-bold uppercase text-slate-100 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Backspace
                </button>
                <button
                  id="btn-clear"
                  onClick={handleClearBuffer}
                  disabled={!messageBuffer && !prediction.sign && !hold.sign}
                  className="rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 font-mono text-[10px] font-bold uppercase text-slate-100 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Clear
                </button>
              </div>

              {cleared && (
                <button className="font-semibold underline" onClick={() => {
                  changeDraft(cleared);
                  editor.current?.focus();
                }}>Undo clear</button>
              )}

              <div className="border-t border-slate-700/80 pt-2">
                <button
                  id="btn-speak"
                  onClick={() => speech.toggle(messageBuffer)}
                  disabled={!isSpeaking && !messageBuffer.trim()}
                  className={`w-full rounded-2xl border px-4 py-3 font-mono text-sm font-black uppercase tracking-[0.12em] transition ${
                    isSpeaking
                      ? 'border-slate-600 bg-slate-800 text-slate-100'
                      : messageBuffer.trim().length === 0
                      ? 'cursor-not-allowed border-slate-700 bg-slate-800 text-slate-500'
                      : 'border-sky-500/60 bg-sky-500/80 text-slate-950 hover:bg-sky-400'
                  }`}
                >
                  {isSpeaking ? 'Stop speaking' : 'Speak message'}
                </button>
                <p role="status" className="mt-2 text-sm empty:hidden">{speech.error}</p>
              </div>
            </div>

            <div className="space-y-4 rounded-[26px] border border-[#1a2d41] bg-[#071b2b]/80 p-4 shadow-[0_0_30px_rgba(44,96,146,0.12)]">
              <div className="flex items-center justify-between border-b border-slate-700/80 pb-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-slate-300">
                  {mock ? 'Mock Backend Simulator' : 'Live Predictions'}
                </span>
                <span className="font-mono text-[10px] font-semibold text-slate-400">
                  {mock ? (isMockStreamRunning ? '[STREAMING]' : '[PAUSED]') : live.status}
                </span>
              </div>

              <div className="space-y-2 rounded-2xl border border-slate-700 bg-slate-900/70 p-3 font-mono text-[11px]">
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Raw Prediction:</span>
                  <span className="font-bold text-slate-100">
                    {prediction.sign ? `"${prediction.sign}"` : '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Raw Confidence:</span>
                  <span
                    className={`font-bold ${
                      isConfidenceTooLow ? 'text-rose-300' : 'text-slate-100'
                    }`}
                  >
                    {prediction.confidence.toFixed(2)} ({(prediction.confidence * 100).toFixed(0)}%)
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Hold Duration:</span>
                  <span className="font-bold text-slate-100">{holdDurationMs}ms</span>
                </div>
              </div>

              {!mock ? <p className="text-sm text-slate-300">
                Lower your hand between repeated letters. You can edit your message before speaking.
              </p> : (<>
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    id="btn-toggle-stream"
                    onClick={() => {
                      release();
                      setIsMockStreamRunning((prev) => !prev);
                    }}
                    className={`rounded-xl border px-2 py-2 font-mono text-[10px] font-bold uppercase transition ${
                      isMockStreamRunning
                        ? 'border-sky-500/50 bg-sky-500/80 text-slate-950 hover:bg-sky-400'
                        : 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
                    }`}
                  >
                    {isMockStreamRunning ? 'Pause Auto Stream' : 'Resume Auto Stream'}
                  </button>

                  <button
                    id="btn-toggle-confidence"
                    onClick={() => setForceLowConfidence((prev) => !prev)}
                    className={`rounded-xl border px-2 py-2 font-mono text-[10px] font-bold uppercase transition ${
                      forceLowConfidence
                        ? 'border-rose-500/50 bg-rose-500/10 text-rose-200'
                        : 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
                    }`}
                  >
                    {forceLowConfidence ? 'Force Low Conf: ON' : 'Force Low Conf: OFF'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 font-mono text-[10px]">
                  <span className="font-bold uppercase tracking-[0.12em] text-slate-300">Hold Speed:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {[600, 1000, 1500].map((ms) => (
                      <button
                        key={ms}
                        onClick={() => setHoldDurationMs(ms)}
                        className={`rounded-lg border px-2 py-1 font-bold transition ${
                          holdDurationMs === ms
                            ? 'border-sky-500/50 bg-sky-500/80 text-slate-950'
                            : 'border-slate-600 bg-slate-900 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {ms}ms
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-700/80 pt-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-slate-300">
                    Manual Sign Injection (Hold to test):
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">Click &amp; Hold</span>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {['A', 'B', 'C', 'H', 'E', 'L', 'O', 'S', 'I', 'G', 'N', 'Y'].map((letter) => (
                    <button
                      key={letter}
                      onPointerDown={event => {
                        if (pointer.current !== null || event.button !== 0 || !event.isPrimary) return;
                        pointer.current = event.pointerId;
                        event.currentTarget.setPointerCapture(event.pointerId);
                        setIsMockStreamRunning(false);
                        setManual(letter);
                      }}
                      onLostPointerCapture={event => {
                        if (pointer.current === event.pointerId) release();
                      }}
                      onPointerCancel={event => {
                        if (pointer.current === event.pointerId) release();
                      }}
                      onKeyDown={event => {
                        if (event.key !== ' ' && event.key !== 'Enter') return;
                        event.preventDefault();
                        if (event.repeat || manual) return;
                        setIsMockStreamRunning(false);
                        setManual(letter);
                      }}
                      onKeyUp={event => {
                        if (event.key === ' ' || event.key === 'Enter') release();
                      }}
                      onBlur={() => { if (manual === letter) release(); }}
                      className="select-none rounded-xl border border-slate-600 bg-slate-800 px-1 py-2 font-mono text-sm font-black text-slate-100 shadow-sm transition hover:bg-slate-700 active:bg-sky-400 active:text-slate-950"
                    >
                      {letter}
                    </button>
                  ))}
                </div>
                <p className="font-mono text-[10px] text-slate-400">
                  Tip: Hold down any letter button above to fill the hold bar and lock it in.
                </p>
              </div>
              </>)}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
