import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, ChevronRight, ListRestart, LogOut, RotateCcw } from 'lucide-react';
import { DIFFICULTY_HELP, DIFFICULTY_LABELS } from '../QuestionGenerator/constants';

export default function ProjectionInteractiveCompletion({
  totalQuestions,
  completionHeadingRef,
  nextIndicator,
  difficulty,
  onRestart,
  onEnd,
  onNextIndicator,
  onRetryDifficulty,
}) {
  const [choosingDifficulty, setChoosingDifficulty] = useState(false);
  const [selectedDifficulty, setSelectedDifficulty] = useState('');
  const [preparing, setPreparing] = useState(false);
  const [prepareError, setPrepareError] = useState('');
  const retryButtonRef = useRef(null);
  const difficultyRef = useRef(null);

  useEffect(() => {
    if (choosingDifficulty) difficultyRef.current?.querySelector('input:not(:disabled)')?.focus();
  }, [choosingDifficulty]);

  function closeDifficulty() {
    setChoosingDifficulty(false);
    setSelectedDifficulty('');
    setPrepareError('');
    retryButtonRef.current?.focus();
  }

  async function prepareRetry() {
    if (!selectedDifficulty || preparing) return;
    setPreparing(true);
    setPrepareError('');
    try {
      await onRetryDifficulty(selectedDifficulty);
    } catch (error) {
      setPrepareError(error.message || 'Could not prepare this question set. Please try again.');
      setPreparing(false);
    }
  }

  return (
    <section
      className="projection-interactive-completion-screen"
      aria-labelledby="projection-interactive-completion-title"
    >
      <div className="projection-interactive-completion-icon" aria-hidden="true">
        <CheckCircle2 size={32} />
      </div>
      <span className="projection-interactive-completion-kicker">SESSION COMPLETE</span>
      <h1
        ref={completionHeadingRef}
        id="projection-interactive-completion-title"
        tabIndex={-1}
      >
        You have finished the set
      </h1>
      <p className="projection-interactive-completion-copy">
        You completed {totalQuestions} question{totalQuestions === 1 ? '' : 's'}.
        Choose what to do next.
      </p>
      <div className="projection-completion-choices">
        <div className="projection-completion-choice">
          <div className="projection-completion-choice-heading">
            <span className="projection-completion-choice-icon"><ListRestart size={20} aria-hidden="true" /></span>
            <div>
              <h2>Try a different difficulty</h2>
              <p>Prepare new questions on the same topics.</p>
            </div>
          </div>
          <button type="button" ref={retryButtonRef} className="projection-completion-choice-button"
            aria-expanded={choosingDifficulty} aria-controls={choosingDifficulty ? 'projection-completion-difficulty' : undefined}
            disabled={preparing} onClick={() => choosingDifficulty ? closeDifficulty() : setChoosingDifficulty(true)}>
            Choose difficulty <ChevronRight size={17} aria-hidden="true" />
          </button>
          {choosingDifficulty && (
            <div id="projection-completion-difficulty" className="projection-completion-difficulty" ref={difficultyRef} onKeyDown={(event) => {
              if (event.key === 'Escape' && !preparing) {
                event.preventDefault();
                event.stopPropagation();
                closeDifficulty();
              }
            }}>
              <fieldset disabled={preparing}>
                <legend>Select a different difficulty</legend>
                <div className="projection-completion-difficulty-options">
                  {Object.entries(DIFFICULTY_LABELS).map(([value, label]) => (
                    <label key={value} className={selectedDifficulty === value ? 'is-selected' : ''}>
                      <input type="radio" name="projection-retry-difficulty" value={value}
                        checked={selectedDifficulty === value} disabled={value === difficulty}
                        onChange={() => setSelectedDifficulty(value)} />
                      <span>
                        <strong>{label}{value === difficulty ? ' (current)' : ''}</strong>
                        <small>{DIFFICULTY_HELP[value]}</small>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {prepareError && <p className="projection-completion-error" role="alert">{prepareError}</p>}
              <div className="projection-completion-difficulty-actions">
                <button type="button" onClick={closeDifficulty} disabled={preparing}>Cancel</button>
                <button type="button" className="projection-completion-choice-button" onClick={prepareRetry}
                  disabled={!selectedDifficulty || preparing}>
                  {preparing ? 'Preparing…' : 'Regenerate Questions'} <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
        {nextIndicator && (
          <div className="projection-completion-choice">
            <div className="projection-completion-choice-heading">
              <span className="projection-completion-choice-icon"><ChevronRight size={20} aria-hidden="true" /></span>
              <div>
                <h2>Next indicator</h2>
                <p className="projection-completion-indicator-code">{nextIndicator.code}</p>
                <p>{nextIndicator.description}</p>
              </div>
            </div>
            <button type="button" className="projection-completion-choice-button" onClick={onNextIndicator} disabled={preparing}>
              Prepare questions <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <div className="projection-interactive-completion-actions">
        <button type="button" className="projection-completion-restart" onClick={onRestart} disabled={preparing}>
          <RotateCcw size={17} aria-hidden="true" />
          <span>Restart questions</span>
        </button>
        <button type="button" className="projection-completion-end" onClick={onEnd} disabled={preparing}>
          <LogOut size={17} aria-hidden="true" />
          <span>End session</span>
        </button>
      </div>
    </section>
  );
}
