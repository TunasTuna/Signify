import { useState } from 'react';
import { ArrowLeft, Hand, Moon, Sun, VideoOff } from 'lucide-react';
import { useCapture } from '../contribute/useRecorder';
import { suggest, words } from './predict';
import binary from './dynasl.bin?url&inline';
import '../contribute/contribute.css';
import './words.css';

const weights = new Float32Array(Uint8Array.from(atob(binary.split(',')[1]), c => c.charCodeAt(0)).buffer);

export default function Words({ message, onChange }: { message: string; onChange: (value: string) => void }) {
  const [left, setLeft] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.style.colorScheme === 'dark');
  const [notice, setNotice] = useState('');
  const { phase, seconds, video, take: word, prepare, record, discard, error } = useCapture(
    (_, __, frames) => suggest(frames, left, weights), { duration: 2000, handsOnly: true },
  );
  const idle = phase === 'idle';
  const status = {
    idle: 'Camera off', preparing: 'Preparing hand tracking…', requesting: 'Allow camera access to continue.',
    ready: 'Check your framing', countdown: `Get ready · ${seconds}`,
    recording: `Sign now · ${seconds}`, review: 'Closest match',
  }[phase];

  function add() {
    if (!word) return;
    onChange(message + (message && !/\s$/.test(message) ? ' ' : '') + word);
    setNotice(`Added ${word} to your draft.`);
    discard();
  }

  return <main className="signify contribute words" data-theme={dark ? 'dark' : 'light'}
    style={{ colorScheme: dark ? 'dark' : 'light' }}>
    <nav aria-label="Signify">
      <a href="#"><ArrowLeft size={18} /> Practice</a>
      <span><Hand /> Signify</span>
      <button onClick={() => setDark(!dark)} aria-label={dark ? 'Use light theme' : 'Use dark theme'}>
        {dark ? <Sun /> : <Moon />}
      </button>
    </nav>
    <section className="studio">
      <div className="prompt">
        <h1>Sign a word</h1>
        <p>Keep both hands and your upper body in view. When you see “Sign now”, make one sign within two seconds.</p>
        <label>Signing hand
          <select disabled={!idle} value={left ? 'left' : 'right'} onChange={e => setLeft(e.target.value === 'left')}>
            <option value="right">Right</option><option value="left">Left</option>
          </select>
        </label>
        <details open>
          <summary>{words.length} supported words</summary>
          <ul>{words.map(w => <li key={w}>{w.toLowerCase()}</li>)}</ul>
        </details>
      </div>
      <div className="capture">
        <div className="monitor">
          <video ref={video} aria-label="Mirrored live view" muted playsInline autoPlay />
          <div role="status" className={phase === 'recording' || phase === 'countdown' ? 'time' : ''}
            data-center={idle || !!word}>
            {idle && <VideoOff aria-hidden="true" />}{status}
            {word && <strong>{word}</strong>}
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        {word && <p>Check the match before adding it. Even an unlisted sign can produce a match.</p>}
        <div className="actions">
          {word && <button className="cta" onClick={add}>Add {word} to draft</button>}
          {(idle || word) && <button className={idle ? 'cta' : ''} onClick={() => { setNotice(''); void prepare(); }}>
            {word ? 'Try again' : 'Start camera'}
          </button>}
          {phase === 'ready' && <button className="cta" onClick={record}>Start countdown</button>}
          {!idle && <button onClick={discard}>{word ? 'Discard' : 'Cancel'}</button>}
        </div>
        <p role="status">{notice}</p>
        <label>Your draft
          <textarea rows={2} value={message} onChange={e => { setNotice(''); onChange(e.target.value); }} />
        </label>
        <a href="#">Return to practice to speak your draft</a>
      </div>
    </section>
    <footer>
      <p>Trained on one signer. Unfamiliar signs can produce wrong matches. Check each suggestion.
        Processing stays in this tab. No recording is saved or uploaded.</p>
      <p>Adapted from <a href="https://doi.org/10.5281/zenodo.21462002">DynASL-24</a> by Youssef Farhan and Abdessalam Ait Madi
        {' '}(<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>). The authors do not endorse Signify.</p>
    </footer>
  </main>;
}
