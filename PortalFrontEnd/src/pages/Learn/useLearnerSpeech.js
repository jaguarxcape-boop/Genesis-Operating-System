import { useCallback, useEffect, useState } from 'react';

function pickVoice(speechSynthesis) {
  const voices = speechSynthesis?.getVoices?.() || [];
  if (!voices.length) return null;
  return (
    voices.find((voice) => /^en[-_]?gh/i.test(voice.lang))
    || voices.find((voice) => /^en[-_]?gb/i.test(voice.lang))
    || voices.find((voice) => /^en/i.test(voice.lang))
    || voices[0]
  );
}

export default function useLearnerSpeech() {
  const supported = typeof window !== 'undefined'
    && 'speechSynthesis' in window
    && typeof window.SpeechSynthesisUtterance === 'function';
  const [speaking, setSpeaking] = useState(false);

  const stop = useCallback(() => {
    if (!supported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Speech synthesis may already be idle.
    }
    setSpeaking(false);
  }, [supported]);

  const speak = useCallback((text) => {
    if (!supported) return;
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(clean);
      const voice = pickVoice(window.speechSynthesis);
      if (voice) utterance.voice = voice;
      utterance.lang = voice?.lang || 'en-GB';
      utterance.rate = 0.94;
      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeaking(false);
    }
  }, [supported]);

  useEffect(() => () => stop(), [stop]);

  return { supported, speaking, speak, stop };
}
