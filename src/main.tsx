import {lazy, useEffect, StrictMode, Suspense, useState, useSyncExternalStore} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const Contribute = lazy(() => import('./contribute/Contribute').catch(() => ({
  default: () => <p role="alert">Recorder unavailable. Check your connection and reload. <a href="#">Return to practice</a></p>,
})));
function subscribe(notify: () => void) {
  window.addEventListener('hashchange', notify);
  return () => window.removeEventListener('hashchange', notify);
}

function Route() {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  // Keep the draft in memory while practice unmounts and releases its camera.
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (hash === '#/words') history.replaceState(null, '', location.pathname + location.search);
  }, [hash]);
  if (hash !== '#/contribute') return <App messageBuffer={message} setMessageBuffer={setMessage} />;
  return <Suspense fallback={<p role="status">Loading the local recorder…</p>}><Contribute /></Suspense>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Route />
  </StrictMode>,
);
