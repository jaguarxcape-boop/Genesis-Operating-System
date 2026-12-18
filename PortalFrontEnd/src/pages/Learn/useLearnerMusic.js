import { useEffect, useState } from 'react';
import { isSoundMuted } from '../../utils/soundEngine';
import { createLearnerMusicBuffer } from './learnerMusic';

const MUSIC_KEY = 'genesis_learner_music_enabled';

function readPreference() {
  try {
    const saved = window.localStorage.getItem(MUSIC_KEY);
    return { enabled: saved === null ? !isSoundMuted() : saved === 'true', error: false };
  } catch (error) {
    console.warn('Could not read the music preference.', error);
    return { enabled: !isSoundMuted(), error: true };
  }
} 

export default function useLearnerMusic(active) {
  const [preference, setPreference] = useState(readPreference);
  const [status, setStatus] = useState('off');
  useEffect(() => {
    const sync = (event) => {
      if (event.key === MUSIC_KEY || event.key === null) {
        setPreference({ enabled: event.newValue === null ? !isSoundMuted() : event.newValue === 'true', error: false });
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useEffect(() => {
    if (!active || !preference.enabled) return undefined;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) {
      // Playback support is determined by the browser when the music starts.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatus('unavailable');
      return undefined;
    }

    let context;
    let source;
    let disposed = false;
    try {
      context = new AudioContext();
      source = context.createBufferSource();
      source.buffer = createLearnerMusicBuffer(context);
      source.loop = true;
      const gain = context.createGain();
      gain.gain.value = 0.35;
      source.connect(gain);
      gain.connect(context.destination);
      source.start();
    } catch (error) {
      console.warn('Could not prepare background music.', error);
      if (context && context.state !== 'closed') {
        context.close().catch((closeError) => console.warn('Could not close music audio.', closeError));
      }
      setStatus('unavailable');
      return undefined;
    }

    function updateStatus() {
      if (!disposed && !document.hidden) setStatus(context.state === 'running' ? 'playing' : 'waiting');
    }

    function resume() {
      if (disposed || document.hidden) return;
      if (context.state === 'running') {
        updateStatus();
        return;
      }
      context.resume().then(updateStatus).catch((error) => {
        if (disposed) return;
        console.warn('Could not start background music.', error);
        setStatus(error.name === 'NotAllowedError' ? 'waiting' : 'unavailable');
      });
    }

    function onVisibilityChange() {
      if (document.hidden && context.state === 'running') {
        context.suspend().then(() => {
          if (!document.hidden) resume();
        }).catch((error) => console.warn('Could not pause background music.', error));
      } else if (!document.hidden) {
        updateStatus();
        resume();
      }
    }

    context.addEventListener('statechange', updateStatus);
    document.addEventListener('pointerdown', resume, true);
    document.addEventListener('keydown', resume, true);
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (document.hidden) onVisibilityChange();
    else {
      updateStatus();
      resume();
    }

    return () => {
      disposed = true;
      context.removeEventListener('statechange', updateStatus);
      document.removeEventListener('pointerdown', resume, true);
      document.removeEventListener('keydown', resume, true);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      source.stop();
      context.close().catch((error) => console.warn('Could not close music audio.', error));
    };
  }, [active, preference.enabled]);

  function toggle() {
    const enabled = !preference.enabled;
    try {
      window.localStorage.setItem(MUSIC_KEY, String(enabled));
      setPreference({ enabled, error: false });
    } catch (error) {
      console.warn('Could not save the music preference.', error);
      setPreference({ enabled, error: true });
    }
  }

  return { enabled: preference.enabled, status: active && preference.enabled ? status : 'off', preferenceError: preference.error, toggle };
}
