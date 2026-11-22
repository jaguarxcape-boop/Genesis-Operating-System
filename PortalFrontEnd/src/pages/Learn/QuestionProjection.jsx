import { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronRight } from 'lucide-react';
import ProjectionNavbar from './Projection/ProjectionNavbar';
import ProjectionSettingsTray from './Projection/ProjectionSettingsTray';
import ProjectionCard from './Projection/ProjectionCard';
import ProjectionFooter from './Projection/ProjectionFooter';
import ProjectionBlackout from './Projection/ProjectionBlackout';
import { useProjectionKeyboard } from './Projection/useProjectionKeyboard';
import { playSound, setSoundVolume } from '../../utils/soundEngine';
import './QuestionProjection.css';

const SETTINGS_KEY = 'questionProjectionSettings';

const DEFAULT_SETTINGS = {
  // Group 1: Question Flow & Evaluation
  soundOnSelect: true,
  soundVolume: 0.85, // Classroom-ready, loud and punchy default
  autoAdvance: false,
  defaultExpandExplanation: true,
  maxWidth: 'standard',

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
      autoAdvance: typeof parsed.autoAdvance === 'boolean' ? parsed.autoAdvance : DEFAULT_SETTINGS.autoAdvance,
      defaultExpandExplanation: typeof parsed.defaultExpandExplanation === 'boolean' ? parsed.defaultExpandExplanation : DEFAULT_SETTINGS.defaultExpandExplanation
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

  // Presentation State
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [explanationExpanded, setExplanationExpanded] = useState(true);
  const [selectedOption, setSelectedOption] = useState(null);
  const [eliminatedOptions, setEliminatedOptions] = useState(new Set());
  const [revealedMap, setRevealedMap] = useState({});

  // Settings & HUD State
  const [settings, setSettings] = useState(loadSavedSettings);
  const [showSettings, setShowSettings] = useState(false);
  const [isBlackout, setIsBlackout] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));

  const currentQuestion = questions[index];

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

    // Automatically enter true app-like fullscreen mode on launch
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
  // LocalStorage Persistence
  // --------------------------------------------------
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {
      console.error('Could not save projection settings:', e);
    }
  }, [settings]);

  // --------------------------------------------------
  // LocalStorage Persistence & Sound Engine Sync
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
  // Navigation & Question State
  // --------------------------------------------------
  const handleNavigate = useCallback((nextIndex) => {
    if (nextIndex < 0 || nextIndex >= totalQuestions) return;

    setIndex(nextIndex);
    setRevealed(false);
    setSelectedOption(null);
    setEliminatedOptions(new Set());
    setExplanationExpanded(settings.defaultExpandExplanation);
  }, [totalQuestions, settings.defaultExpandExplanation]);

  // --------------------------------------------------
  // Answer Selection Handler (Never reveals until explicitly clicking reveal)
  // --------------------------------------------------
  const handleSelectOption = useCallback((optionKey) => {
    if (revealed || !currentQuestion) return;

    // Toggle option selection: clicking the same option again unselects it
    setSelectedOption((curr) => {
      const next = curr === optionKey ? null : optionKey;
      if (next && settings.soundOnSelect) {
        playSound('select');
      }
      return next;
    });
  }, [revealed, currentQuestion, settings.soundOnSelect]);

  const handleToggleReveal = useCallback(() => {
    setRevealed((prev) => {
      const next = !prev;
      if (next) {
        setRevealedMap((m) => ({ ...m, [index]: true }));
        setExplanationExpanded(settings.defaultExpandExplanation);

        // Duolingo audio feedback plays ONLY after selecting an answer upon explicit reveal
        if (settings.soundOnSelect && selectedOption && currentQuestion) {
          const isCorrect = selectedOption === currentQuestion.correct_answer;
          playSound(isCorrect ? 'duo_correct' : 'duo_incorrect');
        }

        // Auto-advance after reveal if enabled
        if (settings.autoAdvance && index < totalQuestions - 1) {
          setTimeout(() => {
            handleNavigate(index + 1);
          }, 3000);
        }
      }
      return next;
    });
  }, [index, settings.defaultExpandExplanation, selectedOption, settings.soundOnSelect, settings.autoAdvance, totalQuestions, currentQuestion, handleNavigate]);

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
    onClose,
    isBlackout,
    showSettings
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

  return (
    <dialog
      ref={dialogRef}
      className={`question-projection ${contrastClass}`}
      aria-labelledby="projection-question-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
    >
      {/* 1. Dedicated Top Navigation Bar */}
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
        onClose={onClose}
        contrastMode={settings.contrastMode}
        colorBlindnessMode={settings.colorBlindnessMode}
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

      {/* 4. Main Interactive Question Stage */}
      <main className="question-projection-content">
        <ProjectionCard
          question={currentQuestion}
          currentIndex={index}
          totalQuestions={totalQuestions}
          revealed={revealed}
          selectedOption={selectedOption}
          onSelectOption={handleSelectOption}
          eliminatedOptions={eliminatedOptions}
          onToggleEliminateOption={handleToggleEliminateOption}
          explanationExpanded={explanationExpanded}
          onToggleExplanation={() => setExplanationExpanded((e) => !e)}
          onToggleReveal={handleToggleReveal}
        />

        {/* Next in Syllabus prompt — visible on last question after reveal */}
        {nextIndicator && index === totalQuestions - 1 && revealed && (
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

      {/* 5. Clean Stage Navigation Footer */}
      <ProjectionFooter
        currentIndex={index}
        totalQuestions={totalQuestions}
        onPrev={() => handleNavigate(index - 1)}
        onNext={() => handleNavigate(index + 1)}
      />
    </dialog>
  );
}
