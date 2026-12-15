import {lazy, StrictMode, Suspense, useState, useSyncExternalStore} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const Contribute = lazy(() => import('./contribute/Contribute').catch(() => ({
  default: () => <p role="alert">Recorder unavailable. Check your connection and reload. <a href="#">Return to practice</a></p>,
})));
const Words = lazy(() => import('./words/Words').catch(() => ({
  default: () => <p role="alert">Word model unavailable. Reload to try again. <a href="#">Return to practice</a></p>,
})));

function subscribe(notify: () => void) {
  window.addEventListener('hashchange', notify);
  return () => window.removeEventListener('hashchange', notify);
}

function Route() {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  // Keep the draft in memory while practice unmounts and releases its camera.
  const [message, setMessage] = useState('');
  if (hash === '#/words') {
    return <Suspense fallback={<p className="word-loading" role="status">Loading the word model and hand tracker…</p>}>
      <Words message={message} onChange={setMessage} />
    </Suspense>;
  }
  if (hash !== '#/contribute') return <App messageBuffer={message} setMessageBuffer={setMessage} />;
  return <Suspense fallback={<p role="status">Loading the local recorder…</p>}><Contribute /></Suspense>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Route />
  </StrictMode>,
);
