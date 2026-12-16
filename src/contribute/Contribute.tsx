import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Download, Hand, Moon, Sun, VideoOff } from 'lucide-react';
import consent from '../../docs/data/CONSENT_DRAFT.md?raw';
import submission from '../../docs/data/SUBMISSION.md?raw';
import { levels, terms, signs, wordLabel, wordLimit, type Session, type Take, exportTake, exportLetter, staticLetters } from './sequence';
import { Replay } from './Replay';
import { useRecorder } from './useRecorder';
import './contribute.css';

function paragraphs(text: string) {
  return text.trim().replace(/^# /, '').split(/\r?\n\r?\n/)
    .map(p => p.replace(/^TODO \d+ · /, '').replace(/^DECISION NEEDED\. /, 'Proposed age requirement. '))
    .filter(p => !p.includes('[INSERT PRIVATE SUBMISSION INSTRUCTIONS]'));
}

const [heading, review, ...agreement] = paragraphs(consent);
const [closed, ...instructions] = paragraphs(submission);

type Saved = Take & { checkLetter?: string };

function download(item: Saved, number: number) {
  const { checkLetter, ...take } = item;
  const file = new Blob([checkLetter ? exportLetter(take, checkLetter) : exportTake(take)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = checkLetter ? `signify-letter-${checkLetter}-${number}.json` : `signify-${take.sign_status === 'proposed' ? 'proposed' : take.sign}-${number}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function Studio({ session }: { session: Session }) {
  const [preset, setPreset] = useState(signs[0]);
  const [custom, setCustom] = useState(false);
  const [word, setWord] = useState('');
  const [letter, setLetter] = useState('');
  const sign = letter ? 'LETTER-' + letter : custom ? wordLabel(word) : preset;
  const invalid = custom && word.length > 0 && !sign;
  const [kept, setKept] = useState<Saved[]>([]);
  const { phase, video, prepare, discard, record, take, seconds, error } = useRecorder(session, sign);
  const [notice, setNotice] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  const idle = phase === 'idle';
  const ready = phase === 'ready';
  const counting = phase === 'countdown';
  const recording = phase === 'recording';
  function changePrompt(isCustom: boolean, selected = preset) {
    discard();
    setLetter('');
    setCustom(isCustom);
    setPreset(selected);
    setNotice('');
  }
  const next = () => letter ? setLetter(staticLetters[(staticLetters.indexOf(letter) + 1) % staticLetters.length]) : changePrompt(false, signs[(signs.indexOf(sign) + 1) % signs.length]);
  const start = () => {
    if (!sign) return;
    setNotice('');
    void prepare();
  };
  const keep = () => {
    if (!take) return;
    setKept([...kept, letter ? { ...take, checkLetter: letter } : take]);
    discard();
    setNotice('Take kept in this tab. Download it below before leaving.');
  };
  function save(item: Saved, number: number) {
    try {
      download(item, number);
    } catch {
      setNotice('Download failed. Check your browser settings and try again.');
    }
  }
  useEffect(() => { title.current?.focus(); }, []);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.repeat || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key === 'Escape' && !idle && !take) discard();
      if (!e.altKey || e.target instanceof HTMLSelectElement) return;
      const key = e.key.toLowerCase();
      if (key === 'r' && (ready || idle || take)) { e.preventDefault(); ready ? record() : start(); }
      if (key === 'k' && take) { e.preventDefault(); keep(); }
      if (key === 'n' && idle) { e.preventDefault(); next(); }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  });

  const status = {
    idle: 'Camera off', preparing: 'Preparing local tracking…', requesting: 'Allow camera access in your browser.',
    ready: 'Check your framing', countdown: `Get ready · ${seconds}`, recording: `Recording · ${seconds}`,
    review: 'Review your movement',
  }[phase];
  return <section className="studio">
    <div className="prompt">
      <h1 tabIndex={-1} ref={title}>Record a sign</h1>
      <div className="prompt-mode" role="group" aria-label="Choose a prompt">
        <button disabled={!idle} aria-pressed={!custom && !letter} onClick={() => changePrompt(false)}>From list</button>
        <button disabled={!idle} aria-pressed={custom && !letter} onClick={() => changePrompt(true)}>Other word</button>
        <button disabled={!idle} aria-pressed={!!letter} onClick={() => {
          changePrompt(false);
          setLetter('A');
        }}>Letter check</button>
      </div>
      {letter ? <>
        <label>Letter to hold
          <select disabled={!idle} value={letter} onChange={e => setLetter(e.target.value)}>
            {staticLetters.map(g => <option key={g}>{g}</option>)}
          </select>
        </label>
        <p>Hold one letter for three seconds. J and Z require motion and are unsupported.</p>
        <p>Private evaluation only. These landmark files stay local. Keep them separate from word recordings.</p>
      </> : custom ? <>
        <label htmlFor="custom-word">Your word</label>
        <input id="custom-word" type="text" value={word} disabled={!idle} placeholder="e.g. COFFEE"
          autoComplete="off" spellCheck={false} aria-invalid={invalid} aria-describedby="word-help word-status"
          onChange={e => { setWord(e.target.value.replace(/[a-z]/g, c => c.toUpperCase())); setNotice(''); }} />
        <p id="word-help">If accepted for publication, this word will be public in the dataset. Never enter a person’s name or personal information. Proposed words are reviewed and may be discarded.</p>
        <p id="word-status" role="status" className={invalid ? 'word-error' : undefined}>
          {invalid ? `Use 1–${wordLimit} characters. Uppercase letters, digits and single hyphens between parts only. No spaces.`
            : signs.includes(sign) ? `${sign} is already on the list.` : 'Proposed word, not in the vocabulary yet'}
        </p>
      </> : <label>English gloss
        <select disabled={!idle} value={preset} onChange={e => changePrompt(false, e.target.value)}>
          {signs.map(s => <option key={s}>{s}</option>)}
        </select>
      </label>}
      <p>Frame your upper body, including both hands and hips. {letter ? 'Keep the letter still after the countdown.' : 'After the countdown, sign naturally for three seconds.'}</p>
      <p>Only the movement of your hands and upper body will appear in the replay.</p>
    </div>
    <div className="capture">
      <div className="monitor" style={take ? { aspectRatio: take.capture.width / take.capture.height } : undefined}>
        <video ref={video} aria-label="Mirrored live view" hidden={!!take} playsInline muted autoPlay />
        {take && <Replay take={take} />}
        <div role="status" className={recording || counting ? 'time' : ''}>
          {idle && <VideoOff aria-hidden="true" />}{status}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <p role="status">{notice}</p>
      <div className="actions">
        {idle && <>
          <button className="cta" aria-keyshortcuts="Alt+R" disabled={!sign} onClick={start}>{kept.length ? 'Record another take' : 'Start camera'}</button>
          <button aria-keyshortcuts="Alt+N" onClick={next}>{letter ? 'Next letter' : 'Next sign'} <ArrowRight /></button>
        </>}
        {ready && <button className="cta" aria-keyshortcuts="Alt+R" onClick={record}>Start countdown</button>}
        {!idle && !take && <button aria-keyshortcuts="Escape" onClick={discard}>Cancel</button>}
        {take && <>
          <button className="cta" aria-keyshortcuts="Alt+K" onClick={keep}>Keep take</button>
          <button aria-keyshortcuts="Alt+R" onClick={start}>Re-record</button>
          <button onClick={discard}>Discard</button>
        </>}
      </div>
      <details><summary>Keyboard shortcuts</summary>
        <p>Alt + R opens the camera, starts the countdown when ready or re-records during review.
          Alt + K keeps a take. Alt + N advances when the camera is off. Escape cancels capture.</p>
      </details>
    </div>
    <div className="library">
      <h2>Kept takes ({kept.length})</h2>
      <p>Leaving this page clears all takes from memory. Downloads stay on your device.</p>
      {kept.map((item, i) => <div className="saved" key={i}>
        <strong>{item.sign} · Take {i + 1}{item.checkLetter ? ' · Private check' : item.sign_status === 'proposed' && ' · Proposed'}</strong>
        <button aria-label={`Download JSON for ${item.sign} take ${i + 1}`} onClick={() => save(item, i + 1)}>
          <Download /> Download JSON
        </button>
        <button aria-label={`Discard ${item.sign} take ${i + 1}`} onClick={() => {
          setKept(kept.filter(t => t !== item));
          setNotice('Take discarded from this tab.');
        }}>Discard</button>
      </div>)}
      <h2>{closed}</h2>
      {instructions.map(p => <p key={p}>{p}</p>)}
    </div>
  </section>;
}

export default function Contribute() {
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem('signify-theme') === 'dark'; } catch { return false; }
  });
  const [agreed, setAgreed] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [experience, setExperience] = useState('');
  const [ready, setReady] = useState(false);
  const level = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (session && !ready) level.current?.focus();
  }, [session, ready]);

  return <main className="signify contribute" data-theme={dark ? 'dark' : 'light'} style={{ colorScheme: dark ? 'dark' : 'light' }}>
    <nav aria-label="Signify">
      <a href="#"><ArrowLeft size={18} /> Practice</a>
      <span><Hand /> Signify</span>
      <button onClick={() => setDark(!dark)} aria-label={dark ? 'Use light theme' : 'Use dark theme'}>
        {dark ? <Sun /> : <Moon />}
      </button>
    </nav>
    {!session ? <section className="agreement">
      <div>
        <h1>Contribute a sign</h1>
        <h2>{heading}</h2>
        <p>{review}</p>
        {agreement.map(p => <p key={p}>{p}</p>)}
      </div>
      <aside>
        <h2>Before you start</h2>
        <p>Consent version {terms.text_version.const}</p>
        <p>Proposed license <strong>{terms.license_id.const} (pending)</strong></p>
        <p>Withdrawal ends at publication. Shared copies cannot be recalled.</p>
        <label className="check"><input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} />
          I meet the age requirement and agree to this local test.</label>
        {!globalThis.crypto?.randomUUID && <p role="alert">Use HTTPS or localhost to continue.</p>}
        <button className="cta" disabled={!agreed || !globalThis.crypto?.randomUUID}
          onClick={() => setSession({ id: crypto.randomUUID(), agreedAt: new Date().toISOString(), experience: '' })}>
          Agree and continue <ArrowRight />
        </button>
      </aside>
    </section> : !ready ? <section className="experience">
      <h1>ASL experience</h1>
      <p>This optional detail helps reviewers understand whose signing is represented.</p>
      <label>Experience (optional)
        <select ref={level} value={experience} onChange={e => setExperience(e.target.value)}>
          <option value="">Skip this question</option>
          {levels.map(value => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
        </select>
      </label>
      <button className="cta" onClick={() => setReady(true)}>Continue to recorder <ArrowRight /></button>
    </section> : <Studio session={{ ...session, experience }} />}
  </main>;
}
