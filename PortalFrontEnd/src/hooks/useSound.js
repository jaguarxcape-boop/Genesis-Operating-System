import { useState, useEffect, useCallback } from 'react';
import {
  playSound,
  playStreakChime,
  playFanfare,
  isSoundMuted,
  setSoundMuted,
  toggleSound,
  subscribeSound,
  getSoundVolume,
  setSoundVolume,
  getSoundCategories,
  setSoundCategoryEnabled,
} from '../utils/soundEngine';

/**
 * Custom React hook for GenesisOS auditory feedback.
 * Provides easy-to-use helpers for clicks, navigation, success, errors, volume controls, and answer evaluation.
 */
export function useSound() {
  const [muted, setMuted] = useState(() => isSoundMuted());
  const [volume, setVolumeState] = useState(() => getSoundVolume());
  const [categories, setCategories] = useState(() => getSoundCategories());

  useEffect(() => {
    const unsubscribe = subscribeSound((newMuted, newVolume, newCategories) => {
      setMuted(newMuted);
      if (typeof newVolume === 'number') {
        setVolumeState(newVolume);
      }
      if (newCategories) {
        setCategories(newCategories);
      }
    });
    return unsubscribe;
  }, []);

  const play = useCallback((type) => {
    playSound(type);
  }, []);

  const playClick = useCallback(() => playSound('click'), []);
  const playTap = useCallback(() => playSound('tap'), []);
  const playNavigate = useCallback(() => playSound('navigate'), []);
  const playPageEnter = useCallback(() => playSound('page_enter'), []);
  const playPageBack = useCallback(() => playSound('page_back'), []);
  const playPanelOpen = useCallback(() => playSound('panel_open'), []);
  const playPanelClose = useCallback(() => playSound('panel_close'), []);
  const playStepAdvance = useCallback(() => playSound('step_advance'), []);
  const playSelect = useCallback(() => playSound('select'), []);
  const playGenerate = useCallback(() => playSound('generate'), []);
  const playSuccess = useCallback(() => playSound('success'), []);
  const playError = useCallback(() => playSound('error'), []);
  const playCopy = useCallback(() => playSound('copy'), []);
  const playToggle = useCallback(() => playSound('toggle'), []);
  const playDelete = useCallback(() => playSound('delete'), []);
  const playNotify = useCallback(() => playSound('notify'), []);
  const playDuoCorrect = useCallback(() => playSound('duo_correct'), []);
  const playDuoIncorrect = useCallback(() => playSound('duo_incorrect'), []);
  const playStreak = useCallback((streak) => playStreakChime(streak), []);
  const playCelebration = useCallback(() => playFanfare(), []);
  const playAnswerFeedback = useCallback((isCorrect) => {
    playSound(isCorrect ? 'duo_correct' : 'duo_incorrect');
  }, []);

  const toggle = useCallback(() => {
    const nextState = toggleSound();
    setMuted(nextState);
    if (!nextState) {
      playSound('toggle');
    }
    return nextState;
  }, []);

  const setMuteState = useCallback((val) => {
    setSoundMuted(val);
    setMuted(Boolean(val));
  }, []);

  const setVolume = useCallback((val) => {
    const next = setSoundVolume(val);
    setVolumeState(next);
  }, []);

  const setCategoryEnabled = useCallback((category, enabled) => {
    const next = setSoundCategoryEnabled(category, enabled);
    setCategories(next);
  }, []);

  return {
    isMuted: muted,
    volume,
    categories,
    setVolume,
    setCategoryEnabled,
    toggleMute: toggle,
    setMuted: setMuteState,
    play,
    playClick,
    playTap,
    playNavigate,
    playPageEnter,
    playPageBack,
    playPanelOpen,
    playPanelClose,
    playStepAdvance,
    playSelect,
    playGenerate,
    playSuccess,
    playError,
    playCopy,
    playToggle,
    playDelete,
    playNotify,
    playDuoCorrect,
    playDuoIncorrect,
    playStreak,
    playCelebration,
    playAnswerFeedback,
  };
}

export default useSound;
