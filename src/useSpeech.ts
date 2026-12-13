import { useCallback, useEffect, useRef, useState } from 'react';

export function useSpeech() {
  const active = useRef<SpeechSynthesisUtterance | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState('');

  const stop = useCallback(() => {
    setError('');
    if (!active.current) return;
    active.current = null;
    setSpeaking(false);
    window.speechSynthesis.cancel();
  }, []);

  useEffect(() => stop, [stop]);

  function toggle(message: string) {
    if (active.current) return stop();
    const text = message.trim();
    if (!text) return;
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      setError('Speech is unavailable in this browser. Try another browser to hear your message.');
      return;
    }
    setError('');
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.95;
      // Some engines deliver cancellation events after a new utterance starts.
      utterance.onend = utterance.onerror = event => {
        if (active.current !== utterance) return;
        active.current = null;
        setSpeaking(false);
        if (event.type === 'error') {
          setError('Couldn’t read the message. Check your voice settings or try a shorter message.');
        }
      };
      active.current = utterance;
      setSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      active.current = null;
      setSpeaking(false);
      setError('Couldn’t start speech. Check your browser’s voice settings and try again.');
    }
  }
  return { speaking, error, toggle, stop };
}
