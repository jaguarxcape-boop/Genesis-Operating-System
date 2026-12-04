import { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronRight, AlertCircle, AlertTriangle, X } from 'lucide-react';
import ProjectionNavbar from './Projection/ProjectionNavbar';
import ProjectionSettingsTray from './Projection/ProjectionSettingsTray';
import ProjectionCard from './Projection/ProjectionCard';
import ProjectionFooter from './Projection/ProjectionFooter';
import ProjectionBlackout from './Projection/ProjectionBlackout';
import ProjectionTestSummary from './Projection/ProjectionTestSummary';
import ProjectionLaunchpad from './Projection/ProjectionLaunchpad';
import InteractiveVoiceTutor from './Projection/InteractiveVoiceTutor';
import { useProjectionKeyboard } from './Projection/useProjectionKeyboard';
import { playSound, setSoundVolume } from '../../utils/soundEngine';
import './QuestionProjection.css';

const SETTINGS_KEY = 'questionProjectionSettings';

const DEFAULT_SETTINGS = {
  // Group 1: Question Flow & Evaluation
  soundOnSelect: true,
  soundVolume: 0.85,
  defaultExpandExplanation: true,
  maxWidth: 'standard',
  defaultMode: 'interactive', // 'interactive' | 'test' | 'timed'
  timedDuration: 60, // seconds per question in Timed Challenge

  // Group 2: Display & Vision
  textSize: 1.5,
  contrastMode: 'medium',
  colorBlindnessMode: 'none'
};

function loadSavedSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      textSize: typeof parsed.textSize === 'number' ? Math.min(2.0, Math.max(1.0, parsed.textSize)) : DEFAULT_SETTINGS.textSize,
      soundOnSelect: typeof parsed.soundOnSelect === 'boolean' ? parsed.soundOnSelect : DEFAULT_SETTINGS.soundOnSelect,
      soundVolume: typeof parsed.soundVolume === 'number' ? Math.min(1.0, Math.max(0.0, parsed.soundVolume)) : DEFAULT_SETTINGS.soundVolume,
      defaultExpandExplanation: typeof parsed.defaultExpandExplanation === 'boolean' ? parsed.defaultExpandExplanation : DEFAULT_SETTINGS.defaultExpandExplanation,
      defaultMode: ['interactive', 'test', 'timed'].includes(parsed.defaultMode) ? parsed.defaultMode : DEFAULT_SETTINGS.defaultMode,
      timedDuration: typeof parsed.timedDuration === 'number' ? parsed.timedDuration : DEFAULT_SETTINGS.timedDuration
    };
  } catch (e) {
    console.error('Error loading projection settings:', e);
    return DEFAULT_SETTINGS;
  }
}

export default function QuestionProjection({
  batch,
  nextIndicator,
  onClose,
  onNextIndicator
}) {
  const dialogRef = useRef(null);

  const questions = batch?.questions || [];
  const totalQuestions = questions.length;

  // Settings & HUD State
  const [settings, setSettings] = useState(loadSavedSettings);
  const [showSettings, setShowSettings] = useState(false);
  const [isBlackout, setIsBlackout] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));

  // Mode Selection: 'interactive' | 'test' | 'timed'
  const isSubjective = batch?.question_format === 'subjective';
  const [mode, setMode] = useState(isSubjective ? 'interactive' : (settings.defaultMode || 'interactive'));
  const [sessionStarted, setSessionStarted] = useState(false);
  const [voiceTutorEnabled, setVoiceTutorEnabled] = useState(false);
  const [questionHelpRequestId, setQuestionHelpRequestId] = useState(0);

  // Presentation State (Interactive Mode)
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [explanationExpanded, setExplanationExpanded] = useState(true);
  const [selectedOption, setSelectedOption] = useState(null);
  const [eliminatedOptions, setEliminatedOptions] = useState(new Set());
  const [revealedMap, setRevealedMap] = useState({});

  // Test & Assessment Mode State
  const [testAnswers, setTestAnswers] = useState({}); // { [idx]: 'A' | 'B' | 'C' | 'D' }
  const [testSkipped, setTestSkipped] = useState({}); // { [idx]: boolean }
  const [isTestSubmitted, setIsTestSubmitted] = useState(false);
  const [isReviewMode, setIsReviewMode] = useState(false);
  const [testElapsedSeconds, setTestElapsedSeconds] = useState(0);
  const [unansweredHighlightIndices, setUnansweredHighlightIndices] = useState(new Set());
  const [incompleteToast, setIncompleteToast] = useState(null);

  // Leave / Stay Confirmation Dialog State (Accidental Back/Exit Protection)
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  // Timed Challenge Mode State
  const [timedSecondsLeft, setTimedSecondsLeft] = useState(settings.timedDuration || 60);
  const [timedIsRunning, setTimedIsRunning] = useState(true);

  const currentQuestion = questions[index];

  // Leave Confirmation Interceptors
  const handleRequestClose = useCallback(() => {
    setShowLeaveConfirm(true);
  }, []);

  const handleConfirmLeave = useCallback(() => {
    setShowLeaveConfirm(false);
    onClose?.();
  }, [onClose]);

  // Trap Browser Back Button to prevent accidental exit
  useEffect(() => {
    window.history.pushState({ projectionModal: true }, '');

    const handlePopState = () => {
      // Re-push state so user doesn't navigate away and show the leave confirm modal
      window.history.pushState({ projectionModal: true }, '');
      setShowLeaveConfirm(true);
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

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

  // --------------------------------------------------
  // Dialog Open/Close Lifecycle & Auto-Fullscreen
  // --------------------------------------------------
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!dialog.open) {
      dialog.showModal();
    }

    enterFullscreen();

    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      exitFullscreen();
      if (dialog.open) {
        dialog.close();
      }
    };
  }, [enterFullscreen, exitFullscreen]);

  // --------------------------------------------------
  // CSS Custom Properties Sync
  // --------------------------------------------------
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const contrastFilters = {
      high: 'contrast(1.5) brightness(1.1)',
      soft: 'contrast(0.8) saturate(0.9)',
      medium: 'none'
    };

    const colorFilters = {
      none: 'none',
      deuteranopia: 'saturate(0.5) hue-rotate(-60deg)',
      protanopia: 'saturate(0.5) hue-rotate(-30deg)',
      tritanopia: 'saturate(0.5) hue-rotate(15deg)'
    };

    dialog.style.setProperty('--qproj-font-size-base', `${settings.textSize}rem`);
    dialog.style.setProperty('--qproj-contrast-filter', contrastFilters[settings.contrastMode] || 'none');
    dialog.style.setProperty('--qproj-color-filter', colorFilters[settings.colorBlindnessMode] || 'none');
    dialog.style.setProperty('--qproj-max-width', settings.maxWidth === 'wide' ? '1100px' : '860px');
  }, [settings]);

  // --------------------------------------------------
  // LocalStorage Persistence & Sound Volume Sync
  // --------------------------------------------------
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {
      console.error('Could not save projection settings:', e);
    }

    if (typeof settings.soundVolume === 'number') {
      setSoundVolume(settings.soundVolume);
    }
  }, [settings]);

  // --------------------------------------------------
  // Test Mode Timer Elapsed Counter
  // --------------------------------------------------
  useEffect(() => {
    if (mode !== 'test' || isTestSubmitted || isReviewMode) return;

    const interval = setInterval(() => {
      setTestElapsedSeconds((s) => s + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [mode, isTestSubmitted, isReviewMode]);

  // --------------------------------------------------
  // Timed Challenge Countdown Timer
  // --------------------------------------------------
  useEffect(() => {
    if (mode !== 'timed' || isBlackout || !timedIsRunning) return;

    const interval = setInterval(() => {
      setTimedSecondsLeft((prev) => {
        if (prev <= 1) {
          // Timer Expired: Check answer if selected, or reveal
          if (!revealed) {
            setRevealed(true);
            setRevealedMap((m) => ({ ...m, [index]: true }));
            if (settings.soundOnSelect) {
              const isCorrect = selectedOption === currentQuestion?.correct_answer;
              playSound(isCorrect ? 'duo_correct' : 'duo_incorrect');
            }
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [mode, isBlackout, timedIsRunning, revealed, selectedOption, currentQuestion, settings.soundOnSelect, index]);

  // --------------------------------------------------
  // Navigation & Question State
  // --------------------------------------------------
  const handleNavigate = useCallback((nextIndex) => {
    if (nextIndex < 0 || nextIndex >= totalQuestions) return;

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
  }, [totalQuestions, settings.defaultExpandExplanation, mode, testAnswers, settings.timedDuration]);

  // --------------------------------------------------
  // Mode Change Handler
  // --------------------------------------------------
  const handleChangeMode = useCallback((newMode) => {
    const nextMode = isSubjective ? 'interactive' : newMode;
    setMode(nextMode);
    if (nextMode !== 'interactive') setVoiceTutorEnabled(false);
    playSound('toggle');

    if (nextMode === 'timed') {
      setTimedSecondsLeft(settings.timedDuration || 60);
      setTimedIsRunning(true);
    }
  }, [settings.timedDuration, isSubjective]);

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
  }, [mode, isReviewMode, revealed, currentQuestion, index, settings.soundOnSelect]);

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
  }, [mode, isReviewMode, index]);

  // --------------------------------------------------
  // Test Mode: Submit Test & Validation
  // --------------------------------------------------
  const unresolvedQuestions = questions
    .map((_, idx) => idx)
    .filter((idx) => !testAnswers[idx] && !testSkipped[idx]);

  const canSubmitTest = unresolvedQuestions.length === 0 && totalQuestions > 0;

  const handleSubmitTest = useCallback(() => {
    if (mode !== 'test' || isReviewMode) return;

    const missing = questions
      .map((_, idx) => idx)
      .filter((idx) => !testAnswers[idx] && !testSkipped[idx]);

    if (missing.length > 0) {
      setUnansweredHighlightIndices(new Set(missing));
      setIncompleteToast(
        `Please answer or skip all questions before submitting. (${missing.length} remaining: ${missing.map(m => `Q${m + 1}`).join(', ')})`
      );
      playSound('error');

      // Auto-jump to the first missing question
      handleNavigate(missing[0]);

      // Hide toast after 4.5s
      setTimeout(() => {
        setIncompleteToast(null);
      }, 4500);
      return;
    }

    // Successfully submit test
    setIsTestSubmitted(true);
    playSound('success');
  }, [mode, isReviewMode, questions, testAnswers, testSkipped, handleNavigate]);

  // --------------------------------------------------
  // Review Mode Controls (Walk Class Through Answers)
  // --------------------------------------------------
  const handleStartReview = useCallback((targetIndex = 0) => {
    setIsTestSubmitted(false);
    setIsReviewMode(true);
    handleNavigate(targetIndex);
    playSound('navigate');
  }, [handleNavigate]);

  const handleExitReview = useCallback(() => {
    setIsReviewMode(false);
    setIsTestSubmitted(true);
  }, []);

  const handleRetakeTest = useCallback(() => {
    setTestAnswers({});
    setTestSkipped({});
    setIsTestSubmitted(false);
    setIsReviewMode(false);
    setTestElapsedSeconds(0);
    setIndex(0);
    handleNavigate(0);
    playSound('generate');
  }, [handleNavigate]);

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

  const handleUpdateSetting = useCallback((key, value) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleResetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const handleChangeTextSize = useCallback((delta) => {
    setSettings((prev) => ({
      ...prev,
      textSize: Math.min(2.0, Math.max(1.0, Math.round((prev.textSize + delta) * 100) / 100))
    }));
  }, []);

  const handleCycleContrast = useCallback(() => {
    setSettings((prev) => {
      const cycle = { medium: 'high', high: 'soft', soft: 'medium' };
      return { ...prev, contrastMode: cycle[prev.contrastMode] || 'medium' };
    });
  }, []);

  const handleCycleColorBlindness = useCallback(() => {
    setSettings((prev) => {
      const cycle = {
        none: 'deuteranopia',
        deuteranopia: 'protanopia',
        protanopia: 'tritanopia',
        tritanopia: 'none'
      };
      return { ...prev, colorBlindnessMode: cycle[prev.colorBlindnessMode] || 'none' };
    });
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
    onNext: () => handleNavigate(index + 1),
    onPrev: () => handleNavigate(index - 1),
    onToggleReveal: handleToggleReveal,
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
    isReviewMode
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
          <div
            className="projection-leave-overlay"
            role="dialog"
            aria-modal="true"
            aria-labelledby="projection-leave-title-pre"
          >
            <div className="projection-leave-modal">
              <div className="projection-leave-icon-wrap" aria-hidden="true">
                <AlertTriangle size={26} className="projection-leave-icon" />
              </div>

              <div className="projection-leave-body">
                <h3 id="projection-leave-title-pre" className="projection-leave-title">
                  Exit Projection Mode?
                </h3>
                <p className="projection-leave-desc">
                  Are you sure you want to exit projection setup and return to the lesson view?
                </p>
              </div>

              <div className="projection-leave-actions">
                <button
                  type="button"
                  className="projection-leave-stay-btn"
                  onClick={() => setShowLeaveConfirm(false)}
                  autoFocus
                >
                  Stay in Projection
                </button>
                <button
                  type="button"
                  className="projection-leave-exit-btn"
                  onClick={handleConfirmLeave}
                >
                  Leave Projection
                </button>
              </div>
            </div>
          </div>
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
      aria-labelledby="projection-question-title"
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
      />

      {/* Incomplete Test Warning Toast Banner */}
      {incompleteToast && (
        <div className="projection-toast-banner" role="alert">
          <AlertCircle size={18} className="projection-toast-icon" />
          <span className="projection-toast-text">{incompleteToast}</span>
          <button
            type="button"
            className="projection-toast-close"
            onClick={() => setIncompleteToast(null)}
            aria-label="Dismiss warning"
          >
            <X size={15} />
          </button>
        </div>
      )}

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
          onRetakeTest={handleRetakeTest}
          onChangeMode={() => {
            setIsTestSubmitted(false);
            setSessionStarted(false);
          }}
          onClose={handleRequestClose}
        />
      )}

      {/* 5. Main Interactive Question Stage */}
      <main className="question-projection-content">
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
          onExplainQuestion={() => setQuestionHelpRequestId((requestId) => requestId + 1)}
          // Test & Review Props
          isReviewMode={isReviewMode}
          isSkipped={activeIsSkipped}
          onToggleSkip={handleToggleSkip}
          onExitReview={handleExitReview}
          // Timed Props
          timedSecondsLeft={timedSecondsLeft}
          timedDuration={settings.timedDuration || 60}
        />

        {mode === 'interactive' && !isReviewMode && !isSubjective && (
          <InteractiveVoiceTutor
            active={voiceTutorEnabled}
            onStart={() => setVoiceTutorEnabled(true)}
            onStop={() => setVoiceTutorEnabled(false)}
            batch={batch}
            question={currentQuestion}
            questionIndex={index}
            selectedOption={selectedOption}
            revealed={revealed}
            onSelectOption={handleSelectOption}
            mode={mode}
            isReviewMode={isReviewMode}
            questionHelpRequestId={questionHelpRequestId}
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
                onClose?.();
                onNextIndicator?.(nextIndicator);
              }}
            >
              Prepare next indicator <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </main>

      {/* 6. Clean Stage Navigation Footer with Submit Button in Test Mode */}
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
      />

      {/* 7. Leave / Stay Confirmation Dialog (Session Protection) */}
      {showLeaveConfirm && (
        <div
          className="projection-leave-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="projection-leave-title-main"
        >
          <div className="projection-leave-modal">
            <div className="projection-leave-icon-wrap" aria-hidden="true">
              <AlertTriangle size={26} className="projection-leave-icon" />
            </div>

            <div className="projection-leave-body">
              <h3 id="projection-leave-title-main" className="projection-leave-title">
                Exit Projection Mode?
              </h3>
              <p className="projection-leave-desc">
                {mode === 'test' && !isTestSubmitted && (Object.keys(testAnswers).length > 0 || Object.keys(testSkipped).length > 0)
                  ? 'Are you sure you want to exit? Your recorded test answers and progress will be lost.'
                  : isReviewMode
                    ? 'Are you sure you want to finish reviewing and exit projection?'
                    : 'Are you sure you want to leave classroom projection? Any active question session will close.'}
              </p>
            </div>

            <div className="projection-leave-actions">
              <button
                type="button"
                className="projection-leave-stay-btn"
                onClick={() => setShowLeaveConfirm(false)}
                autoFocus
              >
                Stay in Projection
              </button>
              <button
                type="button"
                className="projection-leave-exit-btn"
                onClick={handleConfirmLeave}
              >
                Leave Projection
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
