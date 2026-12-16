import { words } from './words/predict';
import { join, type Entry, type Token } from './words/tokens';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { flushSync } from 'react-dom';
import { recognition } from './config';
import { advance, initialHold, cancelHold } from './hold';
import { characterCount, editMessage } from './message';
import { useSpeech } from './useSpeech';
import {
  ArrowLeftRight, CircleHelp, Delete, Hand, Maximize, Minimize, Moon, Plus, Scan, Space, Square, Sun, Trash2,
  Undo2, Video, VideoOff, Volume2, X,
} from 'lucide-react';
import { CameraStatus, Prediction } from './types.ts';
import { useSignPredictor } from './useSignPredictor';
const mock = new URLSearchParams(location.search).get('mock') === '1';
const MOCK_PHRASES = ['SIGNIFY', 'HELLO', 'WORLD', 'FAST'];

type PracticeProps = {
  messageBuffer: string;
  setMessageBuffer: React.Dispatch<React.SetStateAction<string>>;
};

export default function App({ messageBuffer, setMessageBuffer }: PracticeProps) {
  const [isDarkMode, setIsDarkMode] = useState<boolean>(
    () => {
      try { return localStorage.getItem('signify-theme') === 'dark'; }
      catch { return false; }
    },
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [fillPreview, setFillPreview] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [swapped, setSwapped] = useState(false);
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
          width: { ideal: 1280 },
          height: { ideal: 720 },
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
    setFillPreview(false);
    setExpanded(false);
    setCameraStatus('idle');
  }, []);

  useEffect(() => stopCamera, [stopCamera]);

  useEffect(() => {
    if (!expanded) return;
    function restore(event: KeyboardEvent) {
      if (event.key === 'Escape' && !document.querySelector('#instructions:popover-open')) {
        setExpanded(false);
      }
    }
    window.addEventListener('keydown', restore);
    return () => window.removeEventListener('keydown', restore);
  }, [expanded]);

  const [left, setLeft] = useState(() => {
    try { return localStorage.getItem('signify-hand') === 'left'; } catch { return false; }
  });
  const [auto, setAuto] = useState(false);
  const debug = new URLSearchParams(location.search).get('debug') === '1';
  const [pending, setPending] = useState<Token[]>([]);
  const history = useRef<Entry[]>([]);
  const queue = useCallback((item: Token) => setPending(q => [...q, item]), []);
  const live = useSignPredictor(videoRef, !mock && cameraStatus === 'connected', left, auto, queue);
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
    if (!mock) return;
    if (!isMockStreamRunning && !manual) {
      publish(initialHold);
      setAdded('');
      return;
    }
    const previous = current.current;
    const next = advance(previous, prediction, prediction.capturedAt ?? performance.now(), holdDurationMs);
    publish(next);
    if (next.progress === 100 && previous.progress !== 100 && next.sign) {
      queue({ sign: next.sign, at: performance.now(), kind: 'letter' });
      setCleared('');

    } else if (next.progress !== 100) {
      setAdded('');
    }
  }, [prediction, cameraStatus, isMockStreamRunning, manual, holdDurationMs, publish]);

  function dismiss(item: Token) {
    setPending(q => q.filter(token => token !== item));
  }

  useEffect(() => {
    const item = pending[0];
    if (!item) return;
    const timer = setTimeout(() => {
      const entry = join(messageBuffer, history.current.at(-1), item);
      history.current = [...history.current.slice(-99), entry];
      setMessageBuffer(entry.after);
      setCleared('');
      setAdded(item.sign);
      dismiss(item);
    }, Math.max(0, item.at + recognition.pendingMs - performance.now()));
    return () => clearTimeout(timer);
  }, [pending, messageBuffer, setMessageBuffer]);

  function removeLast() {
    if (pending.length) {
      dismiss(pending.at(-1)!);
      return true;
    }
    const last = history.current.at(-1);
    if (!last || messageBuffer !== last.after) return false;
    history.current.pop();
    setMessageBuffer(last.before);
    setAdded('');
    return true;
  }

  function changeDraft(text: string) {
    history.current = [];
    setPending([]);
    setCleared('');
    setAdded('');
    setMessageBuffer(text);
  }

  function handleClearBuffer() {
    history.current = [];
    setPending([]);
    if (!mock) live.controls.current?.cancel();
    publish(cancelHold(current.current, prediction.sign));
    speech.stop();
    if (messageBuffer) setCleared(messageBuffer);
    setAdded('');
    setMessageBuffer('');
  }

  function edit(insert: '' | ' ') {
    const field = editor.current!;
    if (!insert && (pending.length || field.selectionStart === field.selectionEnd) && removeLast()) return;
    if (insert && pending.length) {
      const appended = pending.reduce<Entry>((last, item) =>
        join(last?.after ?? messageBuffer, last, item), history.current.at(-1));
      changeDraft(appended.after + ' ');
      return;
    }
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
  const { progress } = mock ? hold : live;
  const isSpeaking = speech.speaking;
  const isConfidenceTooLow = prediction.sign !== null && prediction.confidence < recognition.confidence;
  const connected = cameraStatus === 'connected';
  const requesting = cameraStatus === 'requesting';
  const cameraFailed = cameraStatus === 'error';
  const fitLabel = fillPreview ? 'Fit frame' : 'Fill preview';
  const expandLabel = expanded ? 'Show message' : 'Expand camera';
  const themeLabel = isDarkMode ? 'Switch to light mode' : 'Switch to dark mode';
  const blocked = hold.blocked && hold.blocked === prediction.sign;
  const feedback = !mock && live.error ? 'Prediction paused'
    : !mock ? live.hint
    : isConfidenceTooLow ? 'Not recognized, try again'
    : added ? `Added ${added}`
    : blocked ? 'Lower your hand'
    : mock && !manual && !isMockStreamRunning ? 'Simulator paused'
    : prediction.sign ? 'Hold steady'
    : 'Show one hand';
  const percentage = Math.round(prediction.confidence * 100);

  return (
    <main className="signify" data-theme={isDarkMode ? 'dark' : 'light'}>
      <div className="practice">
        <header>
          <h1><span className="mark"><Hand size={24} /></span>Signify</h1>
          <a className="contribute-link" href="#/contribute" aria-label="Contribute a sign">
            <Plus size={18} aria-hidden="true" />
            <span>Contribute<span className="link-detail"> a sign</span></span>
          </a>
          {expanded && isSpeaking && (
            <button className="stop-speech" onClick={speech.stop} aria-label="Stop speaking" title="Stop speaking">
              <Square fill="currentColor" /><span>Stop speaking</span>
            </button>
          )}
          {connected && (
            <button onClick={() => setFillPreview(value => !value)} aria-label={fitLabel} title={fitLabel}>
              <Scan /><span>{fitLabel}</span>
            </button>
          )}
          <button className="help-trigger" aria-label="How to use" popoverTarget="instructions">
            <CircleHelp /><span>How to use</span>
          </button>
          <button id="btn-theme-toggle" className="icon-button" onClick={() => setIsDarkMode(!isDarkMode)}
            aria-label={themeLabel} title={themeLabel}>
            {isDarkMode ? <Sun /> : <Moon />}
          </button>
        </header>
        <aside id="instructions" popover="auto" aria-labelledby="instructions-title">
          <div className="row">
            <h2 id="instructions-title">ASL practice</h2>
            <button className="icon-button" popoverTarget="instructions" popoverTargetAction="hide"
              aria-label="Close instructions"><X /></button>
          </div>
          <ol>
            <li>Start the camera once. Frame both hands and your upper body.</li>
            <li>Hold Space or the sign button for one gesture. Release after a steady letter or a moving word. Choose a word to add it.</li>
            <li>Dismiss a pending match within 1.5 seconds or let it join your message. Review it before choosing Speak.</li>
          </ol>
          <label>Signing hand <select value={left ? 'left' : 'right'} onChange={e => {
            setLeft(e.target.value === 'left');
            try { localStorage.setItem('signify-hand', e.target.value); } catch { /* Session only. */ }
          }}><option value="right">Right</option><option value="left">Left</option></select></label>
          <p><label><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} /> Automatic detection (experimental)</label></p>
          <p>Automatic detection can add unintended letters. Lower your hand between repeated signs.</p>
          <p>Only isolated signs. J and Z require motion and are unsupported. Unknown signs can look like familiar words.</p>
          <details><summary>24 supported words</summary><p>{words.join(' · ')}</p></details>
          <p>Word model trained on one signer. DynASL-24 by Youssef Farhan and Abdessalam Ait Madi, CC BY 4.0. Filtered hand landmarks.</p>
          <p>Video and landmarks stay on this device. Fit frame shows the whole image. Expand camera hides the editor until you press Escape.</p>
          <dl>
            <div><dt>Recognition</dt><dd>{mock ? 'Simulator' : live.status}</dd></div>
            <div><dt>Hold time</dt><dd>{holdDurationMs / 1000} s</dd></div>
            <div><dt>Model confidence</dt><dd>{prediction.sign ? prediction.confidence.toFixed(2) : '—'}</dd></div>
          </dl>
        </aside>

        <section className="camera" aria-label="ASL practice camera">
          <video ref={videoRef} hidden={!connected} className={fillPreview ? 'fill-preview' : ''}
            autoPlay playsInline muted aria-label="Mirrored camera preview" />

          {!connected && (
            <div className="welcome">
              <VideoOff size={38} strokeWidth={1.7} />
              <div id="camera-status-indicator" role="status">
                {requesting ? 'Allow camera access in your browser.'
                  : cameraFailed ? cameraErrorMsg : 'Camera off'}
              </div>
              <button id={requesting ? 'btn-stop-camera' : 'btn-start-camera'}
                onClick={requesting ? stopCamera : startCamera}>
                {requesting ? <X /> : <Video />}
                {requesting ? 'Cancel' : cameraFailed ? 'Retry camera' : 'Start camera'}
              </button>
            </div>
          )}

          {connected && !mock && live.error && (
            <div className="problem" role="alert">
              <span>{live.error}</span>
              <button onClick={live.retry}>Retry tracking</button>
            </div>
          )}

          {connected && !mock && debug && <output className="diagnostics">
            {auto ? 'Auto' : 'Manual'} · {live.phase} · {left ? 'Left' : 'Right'} · {live.progress}%
            {live.choices.map(m => ' · ' + m.word + ' ' + m.score.toFixed(2))}
          </output>}
          <div className="pending" aria-live="polite">
            {pending.map(item => <button key={item.at} onClick={() => dismiss(item)}
              aria-label={'Dismiss pending ' + item.sign}>Closest match · {item.sign} <X size={18} /></button>)}
          </div>
          {(connected || mock) && (
            <div className="overlay" data-swapped={swapped}>
              <div className="prediction">
                <div className="letter">{prediction.sign ?? '—'}</div>
                <div>
                  <strong>{feedback}</strong>
                  <span id="confidence-status-indicator">{prediction.sign
                    ? `${percentage}% confidence`
                    : `${holdDurationMs / 1000} s hold`}</span>
                </div>
                <div className="track" role="progressbar" aria-label="Letter confirmation"
                  aria-valuenow={progress} aria-valuetext={`${prediction.sign ?? 'No letter'}, ${progress}%`}>
                  <div style={{ width: `${progress}%` }} />
                </div>
              </div>
              {connected && (
                <div className="camera-tools">
                  <button onClick={() => setSwapped(value => !value)} aria-pressed={swapped}
                    aria-label="Swap prediction side" title="Swap prediction side"><ArrowLeftRight /></button>
                  <button onClick={() => setExpanded(value => !value)} aria-controls="editor"
                    aria-expanded={!expanded} aria-label={expandLabel} title={expandLabel}>
                    {expanded ? <Minimize /> : <Maximize />}
                  </button>
                  <button id="btn-stop-camera" onClick={stopCamera} aria-label="Stop camera" title="Stop camera">
                    <VideoOff /><span>Stop camera</span>
                  </button>
                </div>
              )}
            </div>
          )}
          <span className="sr-only" role="status">{added && `Added ${added} to your message`}</span>
        </section>

        {connected && !mock && live.ready && (
          <div className="sign-bar">
            {live.choices.length > 0 ? <>
              <span>Closest matches</span>
              {live.choices.map(match => <button key={match.word} onClick={() => {
                queue({ sign: match.word, at: performance.now(), kind: 'word' });
                live.controls.current?.clear();
              }}>{match.word}</button>)}
              <button aria-label="Dismiss matches" onClick={() => live.controls.current?.clear()}><X /></button>
            </> : auto ? <button onClick={() => setAuto(false)}>Auto on · Switch to hold</button> :
              <button className="press" aria-keyshortcuts="Space" onContextMenu={e => e.preventDefault()}
                onPointerDown={e => {
                  if (e.button !== 0 || !e.isPrimary) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  live.controls.current?.start();
                }}
                onPointerUp={e => { if (e.isPrimary) live.controls.current?.end(); }}
                onPointerCancel={() => live.controls.current?.cancel()}
                onKeyDown={e => {
                  if (![' ', 'Enter'].includes(e.key)) return;
                  e.preventDefault();
                  if (!e.repeat) live.controls.current?.start();
                }}
                onKeyUp={e => { if ([' ', 'Enter'].includes(e.key)) live.controls.current?.end(); }}
                onBlur={() => { if (!live.choices.length) live.controls.current?.cancel(); }}>
                <Hand size={20} /> Hold to sign <kbd>Space</kbd>
              </button>}
          </div>
        )}
        <section className="composer" hidden={expanded} id="editor" aria-label="Message editor">
          <div className="row">
            <label htmlFor="message-buffer-input">Your message</label>
            {messageBuffer && <span className="sr-only">{counts}</span>}
            {cleared && <button className="undo" onClick={() => {
              changeDraft(cleared);
              editor.current?.focus();
            }}><Undo2 /> Undo clear</button>}
          </div>
          <textarea
            id="message-buffer-input" ref={editor} dir="auto" rows={1}
            className={messageBuffer.length > 30 ? 'long' : ''}
            onKeyDown={e => {
              if (e.key === 'Backspace' && !e.nativeEvent.isComposing &&
                  e.currentTarget.selectionStart === messageBuffer.length && removeLast()) e.preventDefault();
            }}
            value={messageBuffer} onChange={event => changeDraft(event.target.value)}
            placeholder="Sign or type a message"
          />
          <div className="tools">
            <button id="btn-space" aria-label="Space" title="Space" onClick={() => edit(' ')}><Space /><span>Space</span></button>
            <button id="btn-backspace" aria-label="Backspace" title="Backspace" onClick={() => edit('')} disabled={!messageBuffer && !pending.length}>
              <Delete /><span>Backspace</span>
            </button>
            <button id="btn-clear" aria-label="Clear" title="Clear" onClick={handleClearBuffer}
              disabled={!pending.length && !messageBuffer && !prediction.sign && !hold.sign}>
              <Trash2 /><span>Clear</span>
            </button>
          </div>
          <button className="primary" id="btn-speak" onClick={() => speech.toggle(messageBuffer)}
            disabled={!isSpeaking && !messageBuffer.trim()}>
            {isSpeaking ? <Square fill="currentColor" /> : <Volume2 />}
            {isSpeaking ? 'Stop speaking' : 'Speak'}
          </button>
          <p role="status" className="speech-error">{speech.error}</p>
        </section>
      </div>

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
    </main>
  );
}
