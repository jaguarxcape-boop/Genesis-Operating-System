import { useEffect, useState } from 'react';
import { playSound } from '../../../utils/soundEngine';

export function useProjectionTimedChallenge({
  mode,
  isBlackout,
  settings,
  revealed,
  selectedOption,
  currentQuestion,
  index,
  setRevealed,
  setRevealedMap,
}) {
  const [timedSecondsLeft, setTimedSecondsLeft] = useState(settings.timedDuration || 60);
  const [timedIsRunning, setTimedIsRunning] = useState(true);

  useEffect(() => {
    if (mode !== 'timed' || isBlackout || !timedIsRunning) return undefined;

    const interval = window.setInterval(() => {
      setTimedSecondsLeft((previous) => {
        if (previous <= 1) {
          if (!revealed) {
            setRevealed(true);
            setRevealedMap((map) => ({ ...map, [index]: true }));
            if (settings.soundOnSelect) {
              const isCorrect = selectedOption === currentQuestion?.correct_answer;
              playSound(isCorrect ? 'duo_correct' : 'duo_incorrect');
            }
          }
          return 0;
        }
        return previous - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [
    mode,
    isBlackout,
    timedIsRunning,
    revealed,
    selectedOption,
    currentQuestion,
    settings.soundOnSelect,
    index,
    setRevealed,
    setRevealedMap,
  ]);

  const resetTimedChallenge = () => {
    setTimedSecondsLeft(settings.timedDuration || 60);
    setTimedIsRunning(true);
  };

  return {
    timedSecondsLeft,
    setTimedSecondsLeft,
    timedIsRunning,
    setTimedIsRunning,
    resetTimedChallenge,
  };
}
