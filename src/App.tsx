import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { flushSync } from 'react-dom';
import { recognition } from './config';
import { advance, initialHold, cancelHold } from './hold';
import { characterCount, editMessage } from './message';
import { useSpeech } from './useSpeech';
import {
  CircleHelp, Delete, Hand, Lightbulb, Moon, Space, Square, Sun, Trash2,
  Undo2, Video, VideoOff, Volume2, X,
} from 'lucide-react';
import { HandGuide } from './HandGuide';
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

  useEffect(() => stopCamera, [stopCamera]);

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
  const connected = cameraStatus === 'connected';
  const requesting = cameraStatus === 'requesting';
  const cameraFailed = cameraStatus === 'error';
  const themeLabel = isDarkMode ? 'Switch to light mode' : 'Switch to dark mode';
  const blocked = hold.blocked && hold.blocked === prediction.sign;
  const feedback = !mock && live.error ? 'Prediction paused'
    : isConfidenceTooLow ? 'Adjust your hand'
    : added ? `Added ${added}`
    : blocked ? 'Lower your hand'
    : mock && !manual && !isMockStreamRunning ? 'Simulator paused'
    : prediction.sign ? 'Hold steady'
    : live.status === 'checking' ? 'Connecting…'
    : 'Show one hand';
  const percentage = Math.round(prediction.confidence * 100);

  return (
    <div className="signify" data-theme={isDarkMode ? 'dark' : 'light'}>
      <div className="workspace">
        <header>
          <h1><span className="mark"><Hand size={24} /></span>Signify</h1>
          <button className="help-trigger" popoverTarget="instructions">
            <CircleHelp /> How to use
          </button>
          <button id="btn-theme-toggle" className="icon-button" onClick={() => setIsDarkMode(!isDarkMode)}
            aria-label={themeLabel} title={themeLabel}>
            {isDarkMode ? <Sun /> : <Moon />}
          </button>
          <aside id="instructions" popover="auto" aria-labelledby="instructions-title">
            <div className="row">
              <h2 id="instructions-title">ASL fingerspelling</h2>
              <button className="icon-button" popoverTarget="instructions" popoverTargetAction="hide"
                aria-label="Close instructions"><X /></button>
            </div>
            <ol>
              <li>Start the camera and allow access. Keep one hand in view.</li>
              <li>Check the predicted letter. Hold it steady until the ring fills and the letter appears in your message.</li>
              <li>Lower your hand between repeated letters. Edit the text, then choose Speak message to hear it.</li>
            </ol>
            <p>Signify reads individual handshapes. It can’t follow the motion in J or Z.</p>
            <p>Video stays on your device. Only hand coordinates go to the prediction service.</p>
            <dl>
              <div><dt>Prediction service</dt><dd>{mock ? 'Simulator' : live.status}</dd></div>
              <div><dt>Hold time</dt><dd>{holdDurationMs / 1000} s</dd></div>
              <div><dt>Model confidence</dt><dd>{prediction.sign ? prediction.confidence.toFixed(2) : '—'}</dd></div>
            </dl>
          </aside>
        </header>

        <main>
          <section className="camera" aria-label="ASL fingerspelling camera">
            <div className={`lens${connected ? ' live' : ''}`}>
              <video ref={videoRef} hidden={!connected} autoPlay playsInline muted aria-label="Mirrored camera preview" />
              <div className="cam-state" id="camera-status-indicator">
                <span />{connected ? 'Camera on' : requesting ? 'Connecting' : cameraFailed ? 'Camera unavailable' : 'Camera off'}
              </div>
              {connected ? (
                <button id="btn-stop-camera" className="icon-button" onClick={stopCamera}
                  aria-label="Stop camera" title="Stop camera"><VideoOff /></button>
              ) : (
                <div className="welcome">
                  <HandGuide />
                  <div role="status" className="camera-prompt">
                    {requesting ? 'Allow camera access in your browser.' : cameraErrorMsg}
                  </div>
                  <button className="primary" id={requesting ? 'btn-stop-camera' : 'btn-start-camera'}
                    onClick={requesting ? stopCamera : startCamera}>
                    {requesting ? <X /> : <Video />}
                    {requesting ? 'Cancel' : cameraFailed ? 'Retry camera' : 'Start camera'}
                  </button>
                  {!cameraFailed && !requesting && !mock && <p>Practice ASL fingerspelling</p>}
                </div>
              )}

              {(connected || mock) && (
                <div className="prediction">
                  <div className="letter" role="progressbar" aria-label="Letter confirmation"
                    aria-valuenow={progress} aria-valuetext={`${prediction.sign ?? 'No letter'}, ${progress}%`}>
                    <svg viewBox="0 0 60 60" aria-hidden="true">
                      <circle cx="30" cy="30" r="27" />
                      <circle className="fill" cx="30" cy="30" r="27" pathLength="100"
                        strokeDasharray="100" strokeDashoffset={100 - progress} />
                    </svg>
                    {prediction.sign ?? '—'}
                  </div>
                  <div>
                    <strong>{feedback}</strong>
                    <span id="confidence-status-indicator">{prediction.sign
                      ? `${percentage}% confidence`
                      : `${holdDurationMs / 1000} s hold`}</span>
                  </div>
                </div>
              )}
            </div>
            <span className="sr-only" role="status">{added && `Added ${added} to your message`}</span>
            <div role="status">
              {connected && !mock && live.error && (
                <div className="problem">
                  <span>{live.error}</span>
                  <button onClick={live.retry}>{live.status === 'tracking failed' ? 'Retry tracking' : 'Retry now'}</button>
                </div>
              )}
            </div>
          </section>

          <section className="composer" aria-label="Message editor">
            <div className="row">
              <label htmlFor="message-buffer-input">Your message</label>
              {messageBuffer && <span className="counts">{counts}</span>}
              {cleared && <button className="undo" onClick={() => {
                changeDraft(cleared);
                editor.current?.focus();
              }}><Undo2 /> Undo clear</button>}
            </div>
            <textarea
              id="message-buffer-input" ref={editor} dir="auto" rows={3}
              className={messageBuffer.length > 30 ? 'long' : ''}
              value={messageBuffer} onChange={event => changeDraft(event.target.value)}
              placeholder="Sign or type…"
            />
            <div className="tools">
              <button id="btn-space" onClick={() => edit(' ')}><Space />Space</button>
              <button id="btn-backspace" onClick={() => edit('')} disabled={!messageBuffer}>
                <Delete />Backspace
              </button>
              <button id="btn-clear" onClick={handleClearBuffer}
                disabled={!messageBuffer && !prediction.sign && !hold.sign}>
                <Trash2 />Clear
              </button>
            </div>
            <button className="primary" id="btn-speak" onClick={() => speech.toggle(messageBuffer)}
              disabled={!isSpeaking && !messageBuffer.trim()}>
              {isSpeaking ? <Square fill="currentColor" /> : <Volume2 />}
              {isSpeaking ? 'Stop speaking' : 'Speak message'}
            </button>
            <p role="status" className="speech-error">{speech.error}</p>
          </section>
          <p className="tip"><Lightbulb />Lower your hand between repeated letters.</p>
        </main>

        {mock && (
          <section className="simulator" aria-label="Simulator">
            <h2>Simulator</h2>
            <div className="settings">
              <button id="btn-toggle-stream" onClick={() => {
                release();
                setIsMockStreamRunning(prev => !prev);
              }}>{isMockStreamRunning ? 'Pause Auto Stream' : 'Resume Auto Stream'}</button>
              <button id="btn-toggle-confidence" aria-pressed={forceLowConfidence}
                onClick={() => setForceLowConfidence(prev => !prev)}>
                Force low confidence
              </button>
              <span>Hold time</span>
              {[600, 1000, 1500].map(ms => (
                <button key={ms} onClick={() => setHoldDurationMs(ms)} aria-pressed={holdDurationMs === ms}>
                  {ms} ms
                </button>
              ))}
            </div>
            <p>Press and hold a letter to test it.</p>
            <div className="letters">
              {['A', 'B', 'C', 'H', 'E', 'L', 'O', 'S', 'I', 'G', 'N', 'Y'].map(letter => (
                <button key={letter}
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
                >{letter}</button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
