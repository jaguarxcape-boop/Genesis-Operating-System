import { useEffect, useState } from 'react';
import { isSoundMuted } from '../../utils/soundEngine';
import learnerBackgroundMusic from '../../assets/learn/learner-background-music.mp3';

const MUSIC_KEY = 'genesis_learner_music_enabled';
const MUSIC_VOLUME = 0.25;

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
    if (typeof window === 'undefined' || typeof window.Audio !== 'function') {
      // Playback support is determined by the browser when the music starts.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatus('unavailable');
      return undefined;
    }

    let audio;
    let disposed = false;
    try {
      audio = new window.Audio(learnerBackgroundMusic);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = MUSIC_VOLUME;
    } catch (error) {
      console.warn('Could not prepare background music.', error);
      setStatus('unavailable');
      return undefined;
    }

    function updateStatus() {
      if (!disposed && !document.hidden) {
        setStatus(!audio.paused ? 'playing' : 'waiting');
      }
    }

    function resume() {
      if (disposed || document.hidden) return;
      if (!audio.paused) {
        updateStatus();
        return;
      }
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(updateStatus).catch((error) => {
          if (disposed || error?.name === 'AbortError') return;
          console.warn('Could not start background music.', error);
          setStatus(error?.name === 'NotAllowedError' ? 'waiting' : 'unavailable');
        });
      } else {
        updateStatus();
      }
    }

    function onVisibilityChange() {
      if (document.hidden && !audio.paused) {
        audio.pause();
      } else if (!document.hidden) {
        updateStatus();
        resume();
      }
    }

    function onAudioError() {
      if (!disposed) {
        console.warn('Background music audio failed to load or play.');
        setStatus('unavailable');
      }
    }

    audio.addEventListener('playing', updateStatus);
    audio.addEventListener('pause', updateStatus);
    audio.addEventListener('error', onAudioError);
    document.addEventListener('pointerdown', resume, true);
    document.addEventListener('keydown', resume, true);
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (document.hidden) onVisibilityChange();
    else resume();

    return () => {
      disposed = true;
      audio.removeEventListener('playing', updateStatus);
      audio.removeEventListener('pause', updateStatus);
      audio.removeEventListener('error', onAudioError);
      document.removeEventListener('pointerdown', resume, true);
      document.removeEventListener('keydown', resume, true);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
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
