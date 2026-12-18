import { useEffect, useState } from 'react';
import { useSound } from '../../hooks/useSound';
import { listenForLearnerTaps } from './learnerTapFeedback';

const VIBRATION_KEY = 'genesis_learner_vibration_enabled';

function readVibrationPreference() {
  try {
    return { enabled: window.localStorage.getItem(VIBRATION_KEY) !== 'false', error: false };
  } catch (error) {
    console.warn('Could not read vibration preference.', error);
    return { enabled: true, error: true };
  }
}

export default function useLearnerTapFeedback(active) {
  const { isMuted, setMuted, playTap } = useSound();
  const [vibration, setVibration] = useState(readVibrationPreference);
  const vibrationAvailable = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  useEffect(() => {
    if (!active) return undefined;
    return listenForLearnerTaps(document, () => {
      playTap();
      if (vibration.enabled && vibrationAvailable) {
        try {
          navigator.vibrate(8);
        } catch (error) {
          console.warn('Could not vibrate for learner feedback.', error);
        }
      }
    });
  }, [active, vibrationAvailable, vibration.enabled, playTap]);

  useEffect(() => {
    const sync = (event) => {
      if (event.key === VIBRATION_KEY || event.key === null) {
        setVibration({ enabled: event.newValue !== 'false', error: false });
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function toggleVibration() {
    const enabled = !vibration.enabled;
    try {
      window.localStorage.setItem(VIBRATION_KEY, String(enabled));
      setVibration({ enabled, error: false });
    } catch (error) {
      console.warn('Could not save vibration preference.', error);
      setVibration({ enabled, error: true });
    }
  }

  return { isMuted, setMuted, vibrationEnabled: vibration.enabled, vibrationAvailable, vibrationError: vibration.error, toggleVibration };
}
