import { Check, X, ChevronDown, ChevronUp, Sparkles, Ban } from 'lucide-react';

export default function ProjectionCard({
  question,
  currentIndex,
  totalQuestions,
  revealed,
  selectedOption,
  onSelectOption,
  eliminatedOptions,
  onToggleEliminateOption,
  explanationExpanded,
  onToggleExplanation
}) {
  if (!question) return null;

  const options = question.options || {};
  const optionEntries = Object.entries(options);

  return (
    <article className="projection-interactive-card" aria-live="polite">
      {/* Eyebrow: Current Index & Indicator */}
      <div className="projection-card-eyebrow">
        <div className="projection-card-badge">
          <span>QUESTION</span>
          <strong>{String(currentIndex + 1).padStart(2, '0')}</strong>
          <span className="projection-badge-total">/ {String(totalQuestions).padStart(2, '0')}</span>
        </div>

        {selectedOption && !revealed && (
          <div className="projection-class-choice-pill" title="Class prediction staged">
            <Sparkles size={14} />
            <span>Class Guess: Option {selectedOption}</span>
          </div>
        )}
      </div>

      {/* Main Question Text */}
      <h2 className="projection-card-question-text" id="projection-question-title">
        {question.question_text}
      </h2>

      {/* Multiple-Choice Options Grid */}
      <ul className="projection-card-options-grid" role="list">
        {optionEntries.map(([key, value]) => {
          const isSelected = selectedOption === key;
          const isEliminated = eliminatedOptions.has(key);
          const isCorrect = revealed && key === question.correct_answer;
          const isIncorrectGuess = revealed && isSelected && !isCorrect;

          let stateClass = '';
          if (isCorrect) stateClass = 'is-correct';
          else if (isIncorrectGuess) stateClass = 'is-incorrect';
          else if (isSelected && !revealed) stateClass = 'is-selected';
          else if (isEliminated) stateClass = 'is-eliminated';

          return (
            <li
              key={key}
              className={`projection-card-option-item ${stateClass}`}
              onClick={() => {
                if (!revealed) {
                  onSelectOption(isSelected ? null : key);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                if (!revealed) {
                  onToggleEliminateOption(key);
                }
              }}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              aria-label={`Option ${key}: ${value}${isCorrect ? ' (Correct)' : ''}${isEliminated ? ' (Eliminated)' : ''}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  if (!revealed) {
                    onSelectOption(isSelected ? null : key);
                  }
                }
              }}
            >
              {/* Option Key Badge */}
              <div className="projection-option-badge">
                <span>{key}</span>
              </div>

              {/* Option Label / Value */}
              <div className="projection-option-text">
                {value}
              </div>

              {/* Distractor Elimination Button */}
              {!revealed && (
                <button
                  type="button"
                  className={`projection-eliminate-btn ${isEliminated ? 'is-eliminated' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleEliminateOption(key);
                  }}
                  title={isEliminated ? `Restore Option ${key}` : `Eliminate Distractor Option ${key}`}
                  aria-label={isEliminated ? `Restore Option ${key}` : `Eliminate Option ${key}`}
                >
                  <Ban size={15} />
                </button>
              )}

              {/* Reveal Status Badges */}
              {isCorrect && (
                <div className="projection-option-verdict-badge is-correct" aria-hidden="true">
                  <Check size={18} strokeWidth={2.5} />
                </div>
              )}

              {isIncorrectGuess && (
                <div className="projection-option-verdict-badge is-incorrect" aria-hidden="true">
                  <X size={18} strokeWidth={2.5} />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {/* Answer & Explanation Box */}
      {revealed && (
        <section className="projection-card-answer-box" aria-label="Question Explanation">
          <div className="projection-answer-box-header">
            <div className="projection-answer-title-group">
              <span className="projection-answer-label">Correct Answer:</span>
              <span className="projection-answer-key-pill">{question.correct_answer}</span>
              {selectedOption && (
                <span className={`projection-verdict-text ${selectedOption === question.correct_answer ? 'is-match' : 'is-miss'}`}>
                  {selectedOption === question.correct_answer ? '🎉 Class prediction was correct!' : `(Class guessed ${selectedOption})`}
                </span>
              )}
            </div>

            {question.explanation && (
              <button
                type="button"
                className="projection-toggle-explanation-btn"
                onClick={onToggleExplanation}
                aria-expanded={explanationExpanded}
              >
                <span>{explanationExpanded ? 'Hide Explanation' : 'View Explanation'}</span>
                {explanationExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
            )}
          </div>

          {explanationExpanded && question.explanation && (
            <div className="projection-explanation-content">
              <p>{question.explanation}</p>
            </div>
          )}
        </section>
      )}
    </article>
  );
}
