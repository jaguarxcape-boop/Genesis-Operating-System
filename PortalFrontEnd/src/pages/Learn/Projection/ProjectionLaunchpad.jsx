import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Presentation,
  ClipboardCheck,
  Zap,
  ArrowRight,
  X,
  Check
} from 'lucide-react';

const TIMED_DURATIONS = [30, 45, 60, 90];

const MODES = [
  {
    id: 'interactive',
    title: 'Interactive Stage',
    icon: Presentation,
    description: 'Teacher-led. Reveal answers and discuss with the class.',
    detail: 'You control the pace'
  },
  {
    id: 'test',
    title: 'Test',
    icon: ClipboardCheck,
    description: 'Pupils answer on their own. Answers show at the end.',
    detail: 'Scores shown after submission'
  },
  {
    id: 'timed',
    title: 'Timed Challenge',
    icon: Zap,
    description: 'A countdown for each question.',
    detail: 'Time per question:'
  }
];

function getEstimatedDuration(questionCount, secondsPerQuestion) {
  const totalSeconds = questionCount * secondsPerQuestion;
  if (totalSeconds < 60) {
    return `about ${totalSeconds} sec`;
  }
  return `about ${Math.round(totalSeconds / 60)} min`;
}

export default function ProjectionLaunchpad({
  batch,
  onSelectMode,
  onClose,
  onChangeDefaultDuration,
  subjective = false,
}) {
  const [selectedModeId, setSelectedModeId] = useState('interactive');
  const [timedDuration, setTimedDuration] = useState(60);
  const [hasInteractedWithCard, setHasInteractedWithCard] = useState(false);
  const cardRefs = useRef({});

  const totalQuestions = batch?.questions?.length || 0;
  const subject = batch?.indicator?.subject || 'Subject';
  const classLevel = batch?.indicator?.level || 'Class level';
  const contextLabel = `${subject} · ${classLevel} · ${totalQuestions} questions`;

  const handleSelectMode = useCallback((modeId) => {
    setSelectedModeId(modeId);
    setHasInteractedWithCard(true);
  }, []);

  const handleLaunch = useCallback((modeId) => {
    const targetMode = subjective ? 'interactive' : (modeId || selectedModeId);
    const duration = TIMED_DURATIONS.includes(timedDuration) ? timedDuration : 60;
    if (targetMode === 'timed' && onChangeDefaultDuration) {
      onChangeDefaultDuration(duration);
    }
    onSelectMode(targetMode, duration);
  }, [onChangeDefaultDuration, onSelectMode, selectedModeId, subjective, timedDuration]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      const target = e.target;
      const isTextEntry = target instanceof HTMLElement && (
        target.matches('input, textarea, select, [contenteditable="true"]') ||
        target.isContentEditable
      );
      if (isTextEntry) return;

      if (e.key === '1') {
        handleSelectMode('interactive');
      } else if (!subjective && e.key === '2') {
        handleSelectMode('test');
      } else if (!subjective && e.key === '3') {
        handleSelectMode('timed');
      } else if (
        e.key === 'Enter' &&
        hasInteractedWithCard &&
        target instanceof HTMLElement &&
        !target.closest('button, a, [role="radio"]')
      ) {
        e.preventDefault();
        handleLaunch(selectedModeId);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleLaunch, handleSelectMode, selectedModeId, subjective, hasInteractedWithCard]);

  const availableModes = subjective ? MODES.filter((mode) => mode.id === 'interactive') : MODES;
  const selectedMode = availableModes.find((mode) => mode.id === selectedModeId) || availableModes[0];

  return (
    <div className="projection-launchpad-overlay" role="dialog" aria-modal="true" aria-labelledby="launchpad-title">
      <div
        className={`projection-launchpad-container${subjective ? ' is-subjective' : ''}`}
      >
        <div className="projection-launchpad-scroll-content">
          <div className="projection-launchpad-header">
            <div className="projection-launchpad-title-block">
              <p className="projection-launchpad-kicker">{contextLabel}</p>
              <h2 id="launchpad-title" className="projection-launchpad-title">
                Choose how to present
              </h2>
            </div>

            <button
              type="button"
              className="projection-launchpad-close"
              onClick={onClose}
              aria-label="Close projection setup"
              title="Close"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>

          <div className="projection-launchpad-grid" role="radiogroup" aria-label="Presentation mode">
          {availableModes.map((mode, index) => {
            const Icon = mode.icon;
            const isSelected = selectedModeId === mode.id;

            return (
              <div
                key={mode.id}
                ref={(element) => { cardRefs.current[mode.id] = element; }}
                className={`projection-launchpad-card ${isSelected ? 'is-selected' : ''} ${mode.id}`}
                onClick={() => handleSelectMode(mode.id)}
                role="radio"
                aria-checked={isSelected}
                aria-label={`${mode.title}. ${mode.description} ${mode.detail}`}
                tabIndex={isSelected ? 0 : -1}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;

                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectMode(mode.id);
                  } else if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
                    e.preventDefault();
                    const direction = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : -1;
                    const nextIndex = (index + direction + availableModes.length) % availableModes.length;
                    const nextMode = availableModes[nextIndex];
                    handleSelectMode(nextMode.id);
                    cardRefs.current[nextMode.id]?.focus();
                  }
                }}
              >
                <div className="projection-card-top">
                  <div className="projection-card-mode-icon" aria-hidden="true">
                    <Icon size={20} />
                  </div>
                  {isSelected && <Check size={20} className="projection-card-check" aria-hidden="true" />}
                </div>

                <div className="projection-card-content">
                  <h3 className="projection-card-name">{mode.title}</h3>
                  <p className="projection-card-desc">{mode.description}</p>
                </div>

                {mode.id === 'timed' ? (
                  <div className="projection-launchpad-detail projection-launchpad-timed-detail">
                    <span className="projection-card-detail-label">{mode.detail}</span>
                    <div className="projection-duration-pills" role="group" aria-label="Time per question">
                      {TIMED_DURATIONS.map((seconds) => (
                        <button
                          key={seconds}
                          type="button"
                          className={`projection-duration-pill ${timedDuration === seconds ? 'is-active' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setTimedDuration(seconds);
                            handleSelectMode('timed');
                          }}
                          aria-label={`${seconds} seconds per question`}
                          aria-pressed={timedDuration === seconds}
                        >
                          {seconds}s
                        </button>
                      ))}
                    </div>
                    {totalQuestions > 0 && (
                      <span className="projection-launchpad-estimate">
                        {getEstimatedDuration(totalQuestions, timedDuration)}
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="projection-launchpad-detail">{mode.detail}</p>
                )}
              </div>
            );
          })}
          </div>
        </div>

        <div className="projection-launchpad-footer">
          <div className="projection-launchpad-footer-info">
            <span className="projection-launchpad-warning">You can&apos;t switch mode after you launch.</span>
            {!subjective && (
              <span className="projection-launchpad-keyboard-hint" aria-label="Keyboard shortcuts: 1, 2, 3 to select">
                <kbd className="projection-kbd-chip">1</kbd>
                <kbd className="projection-kbd-chip">2</kbd>
                <kbd className="projection-kbd-chip">3</kbd>
                <span>to select</span>
              </span>
            )}
          </div>

          <div className="projection-launchpad-footer-actions">
            <button
              type="button"
              className="projection-launchpad-cancel-btn"
              onClick={onClose}
            >
              Cancel
            </button>

            <div className="projection-launchpad-start-group">
              <span className="projection-launchpad-selected-mode">
                Selected: {selectedMode.title}
              </span>
              <button
                type="button"
                className="projection-launchpad-primary-start-btn"
                onClick={() => handleLaunch(selectedModeId)}
                title={`Start ${selectedMode.title}`}
              >
                <span className="projection-launchpad-start-wide">
                  Start {selectedMode.title}
                </span>
                <span className="projection-launchpad-start-narrow">Start</span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
