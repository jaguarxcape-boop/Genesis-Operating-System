import { useEffect } from 'react';

/**
 * Custom hook to handle projection shortcuts and presentation clicker events.
 * Compatible with standard presentation clickers (PageUp, PageDown, Arrow keys, B, F).
 */
export function useProjectionKeyboard({
  dialogRef,
  onNext,
  onPrev,
  onToggleReveal,
  onToggleBlackout,
  onToggleSettings,
  onToggleFullscreen,
  onResetSettings,
  onChangeTextSize,
  onCycleContrast,
  onCycleColorBlindness,
  onSelectOption,
  onToggleSkip,
  onSubmitTest,
  onCycleMode,
  onClose,
  isBlackout,
  showSettings,
  showLeaveConfirm = false,
  onDismissLeaveConfirm,
  isTestMode = false,
  isReviewMode = false,
  isInteractiveCompletion = false,
}) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (isInteractiveCompletion && event.key !== 'Escape') return;
      // Don't hijack if user is typing in an input or textarea
      const tag = event.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') {
        if (event.key === 'Escape') {
          event.target.blur();
        }
        return;
      }

      // If in blackout mode, pressing 'b', Space, or Escape exits blackout
      if (isBlackout) {
        if (['b', 'B', '.', 'Escape', ' '].includes(event.key)) {
          event.preventDefault();
          onToggleBlackout();
          return;
        }
      }

      // Escape key precedence
      if (event.key === 'Escape') {
        event.preventDefault();
        if (showLeaveConfirm) {
          onDismissLeaveConfirm?.();
          return;
        }
        if (showSettings) {
          onToggleSettings(false);
          return;
        }
        onClose?.();
        return;
      }

      // Ctrl-modified shortcuts
      if (event.ctrlKey && !event.altKey && !event.metaKey) {
        const key = event.key.toLowerCase();
        switch (key) {
          case '+':
          case '=':
            event.preventDefault();
            onChangeTextSize(0.25);
            break;
          case '-':
            event.preventDefault();
            onChangeTextSize(-0.25);
            break;
          case 'c':
            event.preventDefault();
            onCycleContrast();
            break;
          case 'a':
            event.preventDefault();
            onCycleColorBlindness();
            break;
          case 'r':
            event.preventDefault();
            onResetSettings();
            break;
          case 'enter':
            // Ctrl+Enter submits test in test mode
            if (isTestMode && !isReviewMode && onSubmitTest) {
              event.preventDefault();
              onSubmitTest();
            }
            break;
          default:
            break;
        }
        return;
      }

      // Unmodified single-key shortcuts & Presentation Clicker actions
      if (!event.ctrlKey && !event.altKey && !event.metaKey) {
        // Presentation Clickers send PageDown / PageUp
        if (event.key === 'PageDown' || event.key === 'ArrowRight') {
          event.preventDefault();
          onNext();
          return;
        }

        if (event.key === 'PageUp' || event.key === 'ArrowLeft') {
          event.preventDefault();
          onPrev();
          return;
        }

        if (event.key === 'Enter') {
          event.preventDefault();
          if (isTestMode && !isReviewMode) {
            // In test mode, enter does not reveal answers; it can trigger submit if on last question or all answered
            onSubmitTest?.();
          } else if (!isTestMode) {
            onToggleReveal();
          }
          return;
        }

        // Space bar: Advance question if not on an interactive button
        if (event.code === 'Space' && event.target?.tagName !== 'BUTTON') {
          event.preventDefault();
          onNext();
          return;
        }

        // 'B' or '.' is standard PowerPoint/Keynote blackout
        if (event.key === 'b' || event.key === 'B' || event.key === '.') {
          event.preventDefault();
          onToggleBlackout();
          return;
        }

        // 'F' or 'f' toggles native fullscreen
        if (event.key === 'f' || event.key === 'F') {
          event.preventDefault();
          onToggleFullscreen();
          return;
        }

        // 'S' or 's' toggles dedicated settings drawer
        if (event.key === 's' || event.key === 'S') {
          event.preventDefault();
          onToggleSettings();
          return;
        }

        // 'K' or 'k' toggles "I don't know the answer" (Skip) in Test Mode
        if ((event.key === 'k' || event.key === 'K') && isTestMode && !isReviewMode) {
          event.preventDefault();
          onToggleSkip?.();
          return;
        }

        // Number keys 1-4 or A-D select options
        const optionKeys = {
          '1': 'A', 'a': 'A',
          '2': 'B', 'b': 'B',
          '3': 'C', 'c': 'C',
          '4': 'D', 'd': 'D'
        };
        if (optionKeys[event.key]) {
          onSelectOption?.(optionKeys[event.key]);
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    onNext,
    onPrev,
    onToggleReveal,
    onToggleBlackout,
    onToggleSettings,
    onToggleFullscreen,
    onResetSettings,
    onChangeTextSize,
    onCycleContrast,
    onCycleColorBlindness,
    onSelectOption,
    onToggleSkip,
    onSubmitTest,
    onCycleMode,
    onClose,
    isBlackout,
    showSettings,
    isTestMode,
    isReviewMode,
    isInteractiveCompletion,
  ]);
}
