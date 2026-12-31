import { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronRight } from 'lucide-react';
import ProjectionNavbar from './Projection/ProjectionNavbar';
import ProjectionSettingsTray from './Projection/ProjectionSettingsTray';
import ProjectionCard from './Projection/ProjectionCard';
import AIGeneratedNotice from './AnswerChallenge/AIGeneratedNotice';
import ProjectionFooter from './Projection/ProjectionFooter';
import ProjectionBlackout from './Projection/ProjectionBlackout';
import ProjectionTestSummary from './Projection/ProjectionTestSummary';
import ProjectionLaunchpad from './Projection/ProjectionLaunchpad';
import { useProjectionKeyboard } from './Projection/useProjectionKeyboard';
import { playSound } from '../../utils/soundEngine';
import { prefetchQuestionAudioWindow } from '../../utils/questionAudioCache';
import ProjectionLeaveConfirm from './Projection/ProjectionLeaveConfirm';
import ProjectionInteractiveCompletion from './Projection/ProjectionInteractiveCompletion';
import ProjectionToast from './Projection/ProjectionToast';
import ProjectionMobileVoiceSheet from './Projection/ProjectionMobileVoiceSheet';
import { useProjectionSettings } from './Projection/useProjectionSettings';
import { useProjectionTimedChallenge } from './Projection/useProjectionTimedChallenge';
import { useProjectionTestSession } from './Projection/useProjectionTestSession';
import './QuestionProjection.css';
const MOBILE_VOICE_ACTION_EXIT_MS = 260;
const IS_ANDROID = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

function clearTimeoutRef(timeoutRef) {
  if (timeoutRef.current === null) return;
  window.clearTimeout(timeoutRef.current);
  timeoutRef.current = null;
}

export default function QuestionProjection({
  batch,
  nextIndicator,
  onClose,
  onNextIndicator,
  onRetryDifficulty,
  initialVoiceTutorEnabled = false,
}) {
  const dialogRef = useRef(null);
  const questionStageRef = useRef(null);
  const previousQuestionIndexRef = useRef(0);
  const questionScrollCancelRef = useRef(null);
  const completionHeadingRef = useRef(null);
  const mobileVoiceTutorTriggerRef = useRef(null);
  const mobileVoiceTutorDialogRef = useRef(null);
  const mobileVoiceTutorTitleRef = useRef(null);
  const mobileVoiceTutorWasOpenRef = useRef(false);
  const mobileVoiceTutorActionTimeoutRef = useRef(null);

  const questions = batch?.questions || [];
  const totalQuestions = questions.length;

  // Settings & HUD State
  const {
    settings,
    showSettings,
    setShowSettings,
    updateSetting: handleUpdateSetting,
    resetSettings: handleResetSettings,
    changeTextSize: handleChangeTextSize,
    cycleContrast: handleCycleContrast,
    cycleColorBlindness: handleCycleColorBlindness,
  } = useProjectionSettings(dialogRef);
  const [isBlackout, setIsBlackout] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));

  // Mode Selection: 'interactive' | 'test' | 'timed'
  const isSubjective = batch?.question_format === 'subjective';
  const [mode, setMode] = useState(isSubjective ? 'interactive' : (settings.defaultMode || 'interactive'));
  const [sessionStarted, setSessionStarted] = useState(false);
  const [voiceTutorEnabled, setVoiceTutorEnabled] = useState(Boolean(initialVoiceTutorEnabled));
  const [mobileVoiceTutorOpen, setMobileVoiceTutorOpen] = useState(false);
  const mobileVoiceTutorOpenRef = useRef(false);
  const [mobileVoiceTutorActionsOpen, setMobileVoiceTutorActionsOpen] = useState(false);
  const mobileVoiceTutorActionsOpenRef = useRef(false);
  const [mobileVoiceTutorSelectedAction, setMobileVoiceTutorSelectedAction] = useState(null);
  const [mobileVoiceTutorAction, setMobileVoiceTutorAction] = useState(null);
  const [questionHelpRequestId, setQuestionHelpRequestId] = useState(0);

  // Presentation State (Interactive Mode)
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [showInteractiveCompletion, setShowInteractiveCompletion] = useState(false);
  const [explanationExpanded, setExplanationExpanded] = useState(true);
  const [selectedOption, setSelectedOption] = useState(null);
  const [eliminatedOptions, setEliminatedOptions] = useState(new Set());
  const [revealedMap, setRevealedMap] = useState({});
  const [challengeMap, setChallengeMap] = useState({});

  // Test & Assessment Mode State
  const testNavigationRef = useRef(null);
  const {
    testAnswers,
    setTestAnswers,
    testSkipped,
    setTestSkipped,
    isTestSubmitted,
    setIsTestSubmitted,
    isReviewMode,
    testElapsedSeconds,
    unansweredHighlightIndices,
    setUnansweredHighlightIndices,
    incompleteToast,
    setIncompleteToast,
    unresolvedQuestions,
    canSubmitTest,
    submitTest: handleSubmitTest,
    startReview: handleStartReview,
    exitReview: handleExitReview,
    retakeTest: handleRetakeTest,
  } = useProjectionTestSession({
    mode,
    questions,
    handleNavigate: (targetIndex) => testNavigationRef.current?.(targetIndex),
  });

  // Leave / Stay Confirmation Dialog State (Accidental Back/Exit Protection)
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  const currentQuestion = questions[index];

  // Timed Challenge Mode State
  const {
    timedSecondsLeft,
    setTimedSecondsLeft,
    setTimedIsRunning,
  } = useProjectionTimedChallenge({
    mode,
    isBlackout,
    settings,
    revealed,
    selectedOption,
    currentQuestion,
    index,
    setRevealed,
    setRevealedMap,
  });

  useEffect(() => () => clearTimeoutRef(mobileVoiceTutorActionTimeoutRef), []);

  useEffect(() => {
    if (mode !== 'interactive' || isReviewMode || isSubjective || !questions.length) {
      return undefined;
    }
    const abortController = new AbortController();
    prefetchQuestionAudioWindow({
      batch,
      questions,
      startIndex: index,
      lookahead: 2,
      signal: abortController.signal,
    });
    return () => abortController.abort();
  }, [batch, questions, index, mode, isReviewMode, isSubjective]);

  useEffect(() => {
    if (previousQuestionIndexRef.current === index) return;
    previousQuestionIndexRef.current = index;
    questionScrollCancelRef.current?.();

    const stage = questionStageRef.current;
    const questionCard = stage?.querySelector('.projection-interactive-card');
    if (!stage || !questionCard) return;

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const stageRect = stage.getBoundingClientRect();
    const cardRect = questionCard.getBoundingClientRect();
    const topPadding = Number.parseFloat(window.getComputedStyle(stage).paddingTop) || 0;
    const targetTop = Math.max(0, Math.min(
      stage.scrollHeight - stage.clientHeight,
      stage.scrollTop + cardRect.top - stageRect.top - stage.clientTop - topPadding,
    ));

    if (prefersReducedMotion) {
      stage.scrollTop = targetTop;
      return;
    }

    const startTop = stage.scrollTop;
    const distance = targetTop - startTop;
    if (Math.abs(distance) < 1) return;

    const durationMs = 850;
    const startedAt = performance.now();
    let animationFrameId;
    let interrupted = false;

    const cleanup = () => {
      stage.removeEventListener('wheel', interruptScroll);
      stage.removeEventListener('touchstart', interruptScroll);
      stage.removeEventListener('pointerdown', interruptScroll);
    };
    const interruptScroll = () => {
      interrupted = true;
      window.cancelAnimationFrame(animationFrameId);
      cleanup();
      if (questionScrollCancelRef.current === interruptScroll) {
        questionScrollCancelRef.current = null;
      }
    };
    const animateScroll = (now) => {
      if (interrupted) return;
      const progress = Math.min((now - startedAt) / durationMs, 1);
      const easedProgress = progress < 0.5
        ? 4 * progress ** 3
        : 1 - ((-2 * progress + 2) ** 3) / 2;
      stage.scrollTop = startTop + distance * easedProgress;

      if (progress < 1) {
        animationFrameId = window.requestAnimationFrame(animateScroll);
      } else {
        cleanup();
        if (questionScrollCancelRef.current === interruptScroll) {
          questionScrollCancelRef.current = null;
        }
      }
    };

    questionScrollCancelRef.current = interruptScroll;
    stage.addEventListener('wheel', interruptScroll, { passive: true });
    stage.addEventListener('touchstart', interruptScroll, { passive: true });
    stage.addEventListener('pointerdown', interruptScroll);
    animationFrameId = window.requestAnimationFrame(animateScroll);

    return () => {
      interrupted = true;
      window.cancelAnimationFrame(animationFrameId);
      cleanup();
      if (questionScrollCancelRef.current === interruptScroll) {
        questionScrollCancelRef.current = null;
      }
    };
  }, [index]);

  useEffect(() => {
    if (!showInteractiveCompletion) return;
    questionScrollCancelRef.current?.();
    if (questionStageRef.current) questionStageRef.current.scrollTop = 0;
    completionHeadingRef.current?.focus({ preventScroll: true });
  }, [showInteractiveCompletion]);

  // Leave Confirmation Interceptors
  const handleRequestClose = useCallback(() => {
    if (mobileVoiceTutorOpenRef.current) {
      setMobileVoiceTutorOpen(false);
      setMobileVoiceTutorAction(null);
      return;
    }
    if (mobileVoiceTutorActionTimeoutRef.current !== null) {
      clearTimeoutRef(mobileVoiceTutorActionTimeoutRef);
      setMobileVoiceTutorSelectedAction(null);
      setMobileVoiceTutorAction(null);
      mobileVoiceTutorTriggerRef.current?.focus();
      return;
    }
    if (mobileVoiceTutorActionsOpenRef.current) {
      setMobileVoiceTutorActionsOpen(false);
      setMobileVoiceTutorSelectedAction(null);
      mobileVoiceTutorTriggerRef.current?.focus();
      return;
    }
    setShowLeaveConfirm(true);
  }, [setMobileVoiceTutorOpen, setMobileVoiceTutorActionsOpen, setMobileVoiceTutorSelectedAction, setMobileVoiceTutorAction, setShowLeaveConfirm]);

  const handleConfirmLeave = useCallback(() => {
    setShowLeaveConfirm(false);
    onClose?.();
  }, [onClose, setShowLeaveConfirm]);

  // Trap Browser Back Button to prevent accidental exit
  useEffect(() => {
    window.history.pushState({ projectionModal: true }, '');

    const handlePopState = () => {
      window.history.pushState({ projectionModal: true }, '');
      if (mobileVoiceTutorOpenRef.current) {
        setMobileVoiceTutorOpen(false);
        setMobileVoiceTutorSelectedAction(null);
        setMobileVoiceTutorAction(null);
      } else if (mobileVoiceTutorActionTimeoutRef.current !== null) {
        clearTimeoutRef(mobileVoiceTutorActionTimeoutRef);
        setMobileVoiceTutorSelectedAction(null);
        setMobileVoiceTutorAction(null);
        mobileVoiceTutorTriggerRef.current?.focus();
      } else if (mobileVoiceTutorActionsOpenRef.current) {
        setMobileVoiceTutorActionsOpen(false);
        setMobileVoiceTutorSelectedAction(null);
        mobileVoiceTutorTriggerRef.current?.focus();
      } else {
        setShowLeaveConfirm(true);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  useEffect(() => {
    const tutorDialog = mobileVoiceTutorDialogRef.current;
    if (!tutorDialog) return;
    if (mobileVoiceTutorOpen && !tutorDialog.open) {
      tutorDialog.showModal();
    } else if (!mobileVoiceTutorOpen && tutorDialog.open) {
      tutorDialog.close();
    }
  }, [mobileVoiceTutorOpen]);

  useEffect(() => {
    mobileVoiceTutorOpenRef.current = mobileVoiceTutorOpen;
    mobileVoiceTutorActionsOpenRef.current = mobileVoiceTutorActionsOpen;
    if (mobileVoiceTutorOpen) {
      mobileVoiceTutorTitleRef.current?.focus();
    } else if (mobileVoiceTutorWasOpenRef.current) {
      const trigger = mobileVoiceTutorTriggerRef.current;
      if (trigger?.isConnected && trigger.getClientRects().length > 0) trigger.focus();
    }
    mobileVoiceTutorWasOpenRef.current = mobileVoiceTutorOpen;
  }, [mobileVoiceTutorOpen, mobileVoiceTutorActionsOpen]);

  useEffect(() => {
    if (!mobileVoiceTutorActionsOpen) return undefined;
    const handleOutsidePointerDown = (event) => {
      if (event.target instanceof Element && event.target.closest('.projection-footer-voice-actions, .projection-footer-voice-btn')) return;
      setMobileVoiceTutorActionsOpen(false);
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [mobileVoiceTutorActionsOpen]);

  // Trap browser reload or accidental tab closure during test or active session
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (sessionStarted || Object.keys(testAnswers).length > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [sessionStarted, testAnswers]);

  // Fullscreen handlers
  const enterFullscreen = useCallback(() => {
    // Keep Android in the normal browser window so system/browser navigation
    // remains accessible. The projection dialog already fills the viewport.
    if (IS_ANDROID) return;
    const elem = document.documentElement;
    if (!document.fullscreenElement && elem.requestFullscreen) {
      elem.requestFullscreen().catch(() => {
        dialogRef.current?.requestFullscreen?.().catch(() => {});
      });
    }
  }, []);

  const exitFullscreen = useCallback(() => {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      enterFullscreen();
    } else {
      exitFullscreen();
    }
  }, [enterFullscreen, exitFullscreen]);

  // The launchpad and active stage use separate dialog elements.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog.open) {
        dialog.close();
      }
    };
  }, [sessionStarted]);

  // --------------------------------------------------
  // Auto-Fullscreen Lifecycle
  // --------------------------------------------------
  useEffect(() => {
    enterFullscreen();

    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      exitFullscreen();
    };
  }, [enterFullscreen, exitFullscreen]);

  // --------------------------------------------------
  // Navigation & Question State
  // --------------------------------------------------
  const handleNavigate = useCallback((nextIndex) => {
    if (nextIndex < 0 || nextIndex >= totalQuestions) return;

    clearTimeoutRef(mobileVoiceTutorActionTimeoutRef);
    setMobileVoiceTutorOpen(false);
    setMobileVoiceTutorActionsOpen(false);
    setMobileVoiceTutorSelectedAction(null);
    setMobileVoiceTutorAction(null);
    setShowInteractiveCompletion(false);
    setIndex(nextIndex);
    setRevealed(false);
    setSelectedOption(mode === 'test' ? testAnswers[nextIndex] || null : null);
    setEliminatedOptions(new Set());
    setExplanationExpanded(settings.defaultExpandExplanation);

    // Reset countdown if in Timed mode
    if (mode === 'timed') {
      setTimedSecondsLeft(settings.timedDuration || 60);
      setTimedIsRunning(true);
    }
  }, [
    totalQuestions,
    settings.defaultExpandExplanation,
    mode,
    testAnswers,
    settings.timedDuration,
    setMobileVoiceTutorOpen,
    setMobileVoiceTutorActionsOpen,
    setMobileVoiceTutorSelectedAction,
    setMobileVoiceTutorAction,
    setShowInteractiveCompletion,
    setIndex,
    setRevealed,
    setSelectedOption,
    setEliminatedOptions,
    setExplanationExpanded,
    setTimedSecondsLeft,
    setTimedIsRunning,
  ]);
  useEffect(() => {
    testNavigationRef.current = handleNavigate;
  }, [handleNavigate]);

  // --------------------------------------------------
  // Mode Change Handler
  // --------------------------------------------------
  const handleChangeMode = useCallback((newMode) => {
    const nextMode = isSubjective ? 'interactive' : newMode;
    clearTimeoutRef(mobileVoiceTutorActionTimeoutRef);
    setMobileVoiceTutorOpen(false);
    setMobileVoiceTutorActionsOpen(false);
    setMobileVoiceTutorSelectedAction(null);
    setMobileVoiceTutorAction(null);
    setShowInteractiveCompletion(false);
    setMode(nextMode);
    if (nextMode !== 'interactive') setVoiceTutorEnabled(false);
    playSound('toggle');

    if (nextMode === 'timed') {
      setTimedSecondsLeft(settings.timedDuration || 60);
      setTimedIsRunning(true);
    }
  }, [
    settings.timedDuration,
    isSubjective,
    setMobileVoiceTutorOpen,
    setMobileVoiceTutorActionsOpen,
    setMobileVoiceTutorSelectedAction,
    setMobileVoiceTutorAction,
    setShowInteractiveCompletion,
    setMode,
    setVoiceTutorEnabled,
    setTimedSecondsLeft,
    setTimedIsRunning,
  ]);

  const handleCycleMode = useCallback((specificMode) => {
    if (specificMode) {
      handleChangeMode(specificMode);
      return;
    }
    const order = isSubjective ? ['interactive'] : ['interactive', 'test', 'timed'];
    const nextMode = order[(order.indexOf(mode) + 1) % order.length];
    handleChangeMode(nextMode);
  }, [mode, handleChangeMode, isSubjective]);

  // --------------------------------------------------
  // Answer Selection Handler
  // --------------------------------------------------
  const handleSelectOption = useCallback((optionKey) => {
    if (!currentQuestion) return;

    if (mode === 'test' && !isReviewMode) {
      // Test Mode: Store choice, clear skip, clear from missing alert
      setTestAnswers((prev) => {
        const next = { ...prev, [index]: optionKey };
        return next;
      });
      setTestSkipped((prev) => {
        const next = { ...prev };
        delete next[index];
        return next;
      });
      setUnansweredHighlightIndices((prev) => {
        const next = new Set(prev);
        next.delete(index);
        return next;
      });

      if (settings.soundOnSelect) {
        playSound('select');
      }
      return;
    }

    if (revealed || isReviewMode) return;

    // Interactive or Timed Mode
    setSelectedOption((curr) => {
      const next = curr === optionKey ? null : optionKey;
      if (next && settings.soundOnSelect) {
        playSound('select');
      }
      return next;
    });
  }, [
    mode,
    isReviewMode,
    revealed,
    currentQuestion,
    index,
    settings.soundOnSelect,
    setTestAnswers,
    setTestSkipped,
    setUnansweredHighlightIndices,
  ]);

  // --------------------------------------------------
  // Test Mode: Toggle "I Don't Know the Answer" Checkbox
  // --------------------------------------------------
  const handleToggleSkip = useCallback((explicitChecked) => {
    if (mode !== 'test' || isReviewMode) return;

    setTestSkipped((prev) => {
      const willSkip = explicitChecked !== undefined ? explicitChecked : !prev[index];
      const next = { ...prev };

      if (willSkip) {
        next[index] = true;
        // Unset any staged answer
        setTestAnswers((ans) => {
          const a = { ...ans };
          delete a[index];
          return a;
        });
        playSound('tap');
      } else {
        delete next[index];
      }
      return next;
    });

    // Clear from missing highlight
    setUnansweredHighlightIndices((prev) => {
      const next = new Set(prev);
      next.delete(index);
      return next;
    });
  }, [
    mode,
    isReviewMode,
    index,
    setTestSkipped,
    setTestAnswers,
    setUnansweredHighlightIndices,
  ]);

  const handleRestartInteractive = () => {
    setShowInteractiveCompletion(false);
    setIndex(0);
    setRevealed(false);
    setSelectedOption(null);
    setEliminatedOptions(new Set());
    setRevealedMap({});
    setChallengeMap({});
    setExplanationExpanded(settings.defaultExpandExplanation);
    playSound('generate');
  };

  const handleFinishInteractive = () => {
    clearTimeoutRef(mobileVoiceTutorActionTimeoutRef);
    setMobileVoiceTutorOpen(false);
    setMobileVoiceTutorActionsOpen(false);
    setMobileVoiceTutorSelectedAction(null);
    setMobileVoiceTutorAction(null);
    setShowInteractiveCompletion(true);
    playSound('success');
  };

  // --------------------------------------------------
  // Interactive Reveal Handler
  // --------------------------------------------------
  const handleToggleReveal = useCallback(() => {
    if (mode === 'test' && !isReviewMode) return;

    setRevealed((prev) => {
      const next = !prev;
      if (next) {
        setRevealedMap((m) => ({ ...m, [index]: true }));
        setExplanationExpanded(settings.defaultExpandExplanation);

        if (settings.soundOnSelect && selectedOption && currentQuestion) {
          const isCorrect = selectedOption === currentQuestion.correct_answer;
          playSound(isCorrect ? 'duo_correct' : 'duo_incorrect');
        }

      }
      return next;
    });
  }, [mode, isReviewMode, index, settings.defaultExpandExplanation, selectedOption, currentQuestion, settings.soundOnSelect]);

  const handleToggleBlackout = useCallback(() => {
    setIsBlackout((prev) => !prev);
  }, []);

  const handleToggleEliminateOption = useCallback((optionKey) => {
    setEliminatedOptions((prev) => {
      const next = new Set(prev);
      if (next.has(optionKey)) {
        next.delete(optionKey);
      } else {
        next.add(optionKey);
      }
      return next;
    });
  }, []);

  // --------------------------------------------------
  // Presentation Clicker & Keyboard Control
  // --------------------------------------------------
  useProjectionKeyboard({
    dialogRef,
    onNext: () => {
      if (showInteractiveCompletion) return;
      if (mode === 'interactive' && !isReviewMode && index === totalQuestions - 1 && revealed) {
        handleFinishInteractive();
        return;
      }
      handleNavigate(index + 1);
    },
    onPrev: () => {
      if (!showInteractiveCompletion) handleNavigate(index - 1);
    },
    onToggleReveal: showInteractiveCompletion ? () => {} : handleToggleReveal,
    onToggleBlackout: handleToggleBlackout,
    onToggleSettings: (forcedState) => setShowSettings(forcedState !== undefined ? forcedState : (s) => !s),
    onToggleFullscreen: handleToggleFullscreen,
    onResetSettings: handleResetSettings,
    onChangeTextSize: handleChangeTextSize,
    onCycleContrast: handleCycleContrast,
    onCycleColorBlindness: handleCycleColorBlindness,
    onSelectOption: handleSelectOption,
    onToggleSkip: handleToggleSkip,
    onSubmitTest: handleSubmitTest,
    onCycleMode: handleCycleMode,
    onClose: handleRequestClose,
    isBlackout,
    showSettings,
    showLeaveConfirm,
    onDismissLeaveConfirm: () => setShowLeaveConfirm(false),
    isTestMode: mode === 'test',
    isReviewMode,
    isInteractiveCompletion: showInteractiveCompletion,
  });

  if (!currentQuestion) {
    return null;
  }

  const contrastClass =
    settings.contrastMode === 'high'
      ? 'question-projection--contrast-high'
      : settings.contrastMode === 'soft'
        ? 'question-projection--contrast-soft'
        : '';

  // Mode Selection Screen (Appears FIRST upon clicking project questions)
  if (!sessionStarted) {
    return (
      <dialog
        ref={dialogRef}
        className={`question-projection ${contrastClass} projection-launchpad-dialog`}
        aria-labelledby="launchpad-title"
        onCancel={(e) => {
          e.preventDefault();
          handleRequestClose();
        }}
      >
        <ProjectionLaunchpad
          batch={batch}
          onChangeDefaultDuration={(dur) => handleUpdateSetting('timedDuration', dur)}
          onSelectMode={(chosenMode, chosenDuration) => {
            setMode(isSubjective ? 'interactive' : chosenMode);
            if (chosenDuration) {
              setTimedSecondsLeft(chosenDuration);
            }
            setSessionStarted(true);
            playSound('navigate');
            enterFullscreen();
          }}
          onClose={handleRequestClose}
          subjective={isSubjective}
        />

        {/* Leave / Stay Confirmation Dialog on Launchpad */}
        {showLeaveConfirm && (
          <ProjectionLeaveConfirm
            launchpad
            id="projection-leave-title-pre"
            onStay={() => setShowLeaveConfirm(false)}
            onLeave={handleConfirmLeave}
          />
        )}
      </dialog>
    );
  }

  // Active option to display
  const activeSelectedOption =
    mode === 'test' || isReviewMode
      ? testAnswers[index] || null
      : selectedOption;

  const activeIsSkipped = mode === 'test' || isReviewMode ? Boolean(testSkipped[index]) : false;

  return (
    <dialog
      ref={dialogRef}
      className={`question-projection ${contrastClass} mode-${mode} ${isReviewMode ? 'is-in-review' : ''}`}
      aria-labelledby={showInteractiveCompletion ? 'projection-interactive-completion-title' : 'projection-question-title'}
      onCancel={(e) => {
        e.preventDefault();
        handleRequestClose();
      }}
    >
      {/* 1. Dedicated Top Navigation Bar with Mode Selector */}
      <ProjectionNavbar
        batch={batch}
        currentIndex={index}
        totalQuestions={totalQuestions}
        revealedMap={revealedMap}
        onNavigate={handleNavigate}
        isBlackout={isBlackout}
        onToggleBlackout={handleToggleBlackout}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        showSettings={showSettings}
        onToggleSettings={setShowSettings}
        onClose={handleRequestClose}
        contrastMode={settings.contrastMode}
        colorBlindnessMode={settings.colorBlindnessMode}
        // Three Modes Props (Locked during session)
        mode={mode}
        testAnswers={testAnswers}
        testSkipped={testSkipped}
        isReviewMode={isReviewMode}
        unansweredHighlightIndices={unansweredHighlightIndices}
        isTestSubmitted={isTestSubmitted}
        isSessionComplete={showInteractiveCompletion}
      />

      {/* Incomplete Test Warning Toast Banner */}
      <ProjectionToast
        message={incompleteToast}
        onDismiss={() => setIncompleteToast(null)}
      />

      {/* 2. Dedicated Settings Drawer / HUD Tray */}
      <ProjectionSettingsTray
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        settings={settings}
        onUpdateSetting={handleUpdateSetting}
        onResetSettings={handleResetSettings}
      />

      {/* 3. Blackout Focus Curtain */}
      {isBlackout && <ProjectionBlackout onResume={handleToggleBlackout} />}

      {/* 4. Test Submission Screen (Summary & Scorecard Stage) */}
      {isTestSubmitted && (
        <ProjectionTestSummary
          questions={questions}
          testAnswers={testAnswers}
          testSkipped={testSkipped}
          durationSeconds={testElapsedSeconds}
          onStartReview={handleStartReview}
          onRetakeTest={() => {
            setChallengeMap({});
            handleRetakeTest();
          }}
          onChangeMode={() => {
            setIsTestSubmitted(false);
            setSessionStarted(false);
          }}
          onClose={handleRequestClose}
        />
      )}

      {/* 5. Main Interactive Question Stage */}
      <main
        ref={questionStageRef}
        className={`question-projection-content${showInteractiveCompletion ? ' is-complete' : ''}`}
      >
        {showInteractiveCompletion ? (
          <ProjectionInteractiveCompletion
            totalQuestions={totalQuestions}
            completionHeadingRef={completionHeadingRef}
            nextIndicator={nextIndicator}
            difficulty={batch?.difficulty_level || batch?.difficulty}
            onRestart={handleRestartInteractive}
            onEnd={handleRequestClose}
            onRetryDifficulty={onRetryDifficulty}
            onNextIndicator={() => onNextIndicator?.(nextIndicator)}
          />
        ) : (
          <>
            {!(mode === 'test' && !isReviewMode) && !isSubjective && (
              <AIGeneratedNotice variant="learner" banner className="mb-3" />
            )}
            <ProjectionCard
              question={currentQuestion}
              currentIndex={index}
              totalQuestions={totalQuestions}
              mode={mode}
              revealed={revealed}
              selectedOption={activeSelectedOption}
              onSelectOption={handleSelectOption}
              eliminatedOptions={eliminatedOptions}
              onToggleEliminateOption={handleToggleEliminateOption}
              explanationExpanded={explanationExpanded}
              onToggleExplanation={() => setExplanationExpanded((e) => !e)}
              onToggleReveal={handleToggleReveal}
              onExplainQuestion={() => {
                const tutorDialog = mobileVoiceTutorDialogRef.current;
                if (window.matchMedia('(max-width: 640px)').matches && tutorDialog && !tutorDialog.open) {
                  tutorDialog.showModal();
                  setMobileVoiceTutorOpen(true);
                }
                setQuestionHelpRequestId((requestId) => requestId + 1);
              }}
              // Test & Review Props
              isReviewMode={isReviewMode}
              isSkipped={activeIsSkipped}
              onToggleSkip={handleToggleSkip}
              onExitReview={handleExitReview}
              // Timed Props
              timedSecondsLeft={timedSecondsLeft}
              timedDuration={settings.timedDuration || 60}
              // Challenge AI Props
              challengeResult={challengeMap[index] || null}
              onChallengeResult={(result) => setChallengeMap((prev) => ({ ...prev, [index]: result }))}
              challengeContext={{
                subject: batch?.subject || batch?.indicator?.subject || '',
                classLevel: batch?.level || batch?.indicator?.level || '',
                indicatorCode: currentQuestion?.indicator_code || batch?.indicator?.code || '',
                indicatorDescription: batch?.indicator?.description || '',
                generationId: batch?.generation_id || null,
              }}
            />

            {mode === 'interactive' && !isReviewMode && !isSubjective && (
              <ProjectionMobileVoiceSheet
                dialogRef={mobileVoiceTutorDialogRef}
                titleRef={mobileVoiceTutorTitleRef}
                open={mobileVoiceTutorOpen}
                batch={batch}
                question={currentQuestion}
                questionIndex={index}
                selectedOption={selectedOption}
                revealed={revealed}
                onSelectOption={handleSelectOption}
                mode={mode}
                isReviewMode={isReviewMode}
                questionHelpRequestId={questionHelpRequestId}
                mobileAction={mobileVoiceTutorAction}
                autoReadOnNext={settings.autoReadOnNext}
                voiceTutorEnabled={voiceTutorEnabled}
                onStart={() => setVoiceTutorEnabled(true)}
                onStop={() => setVoiceTutorEnabled(false)}
                onClose={() => {
                  setMobileVoiceTutorOpen(false);
                  setMobileVoiceTutorSelectedAction(null);
                  setMobileVoiceTutorAction(null);
                }}
              />
            )}

            {/* Next in Syllabus prompt — visible on last question after reveal in interactive mode */}
            {mode === 'interactive' && nextIndicator && index === totalQuestions - 1 && revealed && (
              <div className="projection-next-indicator-banner" role="complementary" aria-label="Next syllabus indicator">
                <span className="projection-next-kicker">NEXT IN SYLLABUS</span>
                <p className="projection-next-label">{nextIndicator.code}: {nextIndicator.description}</p>
                <button
                  type="button"
                  className="projection-next-btn"
                  onClick={() => {
                    onNextIndicator?.(nextIndicator);
                  }}
                >
                  Prepare next indicator <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* 6. Clean Stage Navigation Footer with Submit Button in Test Mode */}
      {!showInteractiveCompletion && (
        <ProjectionFooter
          currentIndex={index}
          totalQuestions={totalQuestions}
          onPrev={() => handleNavigate(index - 1)}
          onNext={() => handleNavigate(index + 1)}
          // Three Modes Props
          mode={mode}
          isReviewMode={isReviewMode}
          onBackToSummary={handleExitReview}
          canSubmitTest={canSubmitTest}
          unresolvedCount={unresolvedQuestions.length}
          onSubmitTest={handleSubmitTest}
          showInteractiveFinish={mode === 'interactive' && !isReviewMode && index === totalQuestions - 1 && revealed}
          onFinishInteractive={handleFinishInteractive}
          showMobileVoiceTutor={mode === 'interactive' && !isReviewMode && !isSubjective}
          voiceTutorActive={voiceTutorEnabled}
          voiceTutorActionsOpen={mobileVoiceTutorActionsOpen}
          voiceTutorSelectedAction={mobileVoiceTutorSelectedAction}
          voiceTutorSheetOpen={mobileVoiceTutorOpen}
          voiceTutorTriggerRef={mobileVoiceTutorTriggerRef}
          onOpenVoiceTutor={() => {
            setMobileVoiceTutorAction(null);
            setMobileVoiceTutorOpen(true);
          }}
          onToggleVoiceTutorActions={() => {
            if (mobileVoiceTutorActionTimeoutRef.current !== null) {
              clearTimeoutRef(mobileVoiceTutorActionTimeoutRef);
              setMobileVoiceTutorSelectedAction(null);
              setMobileVoiceTutorAction(null);
            }
            setMobileVoiceTutorActionsOpen((open) => !open);
          }}
          onStartVoiceTutorGesture={() => {
            clearTimeoutRef(mobileVoiceTutorActionTimeoutRef);
            setMobileVoiceTutorSelectedAction(null);
            setMobileVoiceTutorAction(null);
            setMobileVoiceTutorActionsOpen(true);
          }}
          onCancelVoiceTutorGesture={() => {
            clearTimeoutRef(mobileVoiceTutorActionTimeoutRef);
            setMobileVoiceTutorSelectedAction(null);
            setMobileVoiceTutorAction(null);
            setMobileVoiceTutorActionsOpen(false);
          }}
          onSelectVoiceTutorAction={(action) => {
            clearTimeoutRef(mobileVoiceTutorActionTimeoutRef);
            setMobileVoiceTutorActionsOpen(false);
            setMobileVoiceTutorSelectedAction(action);
            setMobileVoiceTutorAction(action);
            const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (prefersReducedMotion) {
              setMobileVoiceTutorSelectedAction(null);
              setMobileVoiceTutorOpen(true);
              return;
            }
            mobileVoiceTutorActionTimeoutRef.current = window.setTimeout(() => {
              mobileVoiceTutorActionTimeoutRef.current = null;
              setMobileVoiceTutorSelectedAction(null);
              setMobileVoiceTutorOpen(true);
            }, MOBILE_VOICE_ACTION_EXIT_MS);
          }}
        />
      )}

      {/* 7. Leave / Stay Confirmation Dialog (Session Protection) */}
      {showLeaveConfirm && (
        <ProjectionLeaveConfirm
          mode={mode}
          isTestSubmitted={isTestSubmitted}
          isReviewMode={isReviewMode}
          testAnswers={testAnswers}
          testSkipped={testSkipped}
          id="projection-leave-title-main"
          onStay={() => setShowLeaveConfirm(false)}
          onLeave={handleConfirmLeave}
        />
      )}
    </dialog>
  );
}
