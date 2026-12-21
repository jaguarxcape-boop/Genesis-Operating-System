import { useRef, useEffect, useState } from 'react';
import { Check, X, ChevronDown, ChevronUp, Sparkles, Ban, Eye, EyeOff, HelpCircle, ArrowLeft, Zap, AlertTriangle, BookOpenText, Info } from 'lucide-react';
import MathContent from '../MathContent';
import QuestionVisual from '../QuestionVisual';
import AnswerChallengePanel from '../AnswerChallenge/AnswerChallengePanel';

function SubjectivePromptPart({ part, depth = 0 }) {
  const children = Array.isArray(part.sub_questions) ? part.sub_questions : [];
  return (
    <li>
      <p>{part.prompt_text}</p>
      {part.requires_diagram && part.diagram_spec && <p><em>Diagram: {part.diagram_spec}</em></p>}
      {children.length > 0 && (
        <ol type="i" className="projection-subjective-parts">
          {children.map((child, index) => <SubjectivePromptPart key={`${child.label}-${index}`} part={child} depth={depth + 1} />)}
        </ol>
      )}
    </li>
  );
}

function SubjectiveAnswerPart({ part, depth = 0 }) {
  const children = Array.isArray(part.sub_questions) ? part.sub_questions : [];
  if (children.length) {
    return (
      <li>
        <section>
          <h4>Part · {part.label}</h4>
          <p>{part.prompt_text}</p>
          <ol type="i" className="projection-subjective-answer-parts">
            {children.map((child, index) => <SubjectiveAnswerPart key={`${child.label}-${index}`} part={child} depth={depth + 1} />)}
          </ol>
        </section>
      </li>
    );
  }
  return (
    <li>
      <section>
        <h4>Part · {part.label}</h4>
        <p><strong>Model answer:</strong> {part.model_answer}</p>
        <ul>{(part.marking_guidance?.steps || []).map((step, index) => (
          <li key={index}>{step.description}</li>
        ))}</ul>
      </section>
    </li>
  );
}

function QuestionTextHelpAction({ onExplainQuestion }) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState(null);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    const positionMenu = () => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (!trigger || !menu) return;
      const triggerBounds = trigger.getBoundingClientRect();
      const menuBounds = menu.getBoundingClientRect();
      const edge = 8;
      const left = Math.max(
        edge,
        Math.min(triggerBounds.left, window.innerWidth - menuBounds.width - edge),
      );
      let top = triggerBounds.bottom + 6;
      if (top + menuBounds.height > window.innerHeight - edge) {
        top = triggerBounds.top - menuBounds.height - 6;
      }
      top = Math.max(edge, Math.min(top, window.innerHeight - menuBounds.height - edge));
      setMenuPosition({ left, top });
    };

    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) {
        setIsOpen(false);
        setMenuPosition(null);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        setMenuPosition(null);
        triggerRef.current?.focus();
      }
    };
    positionMenu();
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', positionMenu);
    window.addEventListener('scroll', positionMenu, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', positionMenu);
      window.removeEventListener('scroll', positionMenu, true);
    };
  }, [isOpen]);

  return <span className="projection-question-help-action" ref={containerRef}>
    <button
      ref={triggerRef}
      className="projection-question-help-trigger"
      type="button"
      aria-label="Question help"
      aria-expanded={isOpen}
      aria-controls="projection-question-help-menu"
      title="Question help"
      onClick={() => {
        if (isOpen) {
          setIsOpen(false);
          setMenuPosition(null);
        } else {
          setIsOpen(true);
        }
      }}
    >
      <Info size={17} aria-hidden="true" />
    </button>
    <span
      ref={menuRef}
      className="projection-question-help-menu"
      id="projection-question-help-menu"
      role="group"
      aria-label="Question help options"
      hidden={!isOpen}
      style={{
        left: `${menuPosition?.left ?? 0}px`,
        top: `${menuPosition?.top ?? 0}px`,
        visibility: menuPosition ? 'visible' : 'hidden',
      }}
    >
      <button type="button" onClick={() => {
        setIsOpen(false);
        setMenuPosition(null);
        window.getSelection()?.removeAllRanges();
        onExplainQuestion?.();
      }}>
        <BookOpenText size={17} aria-hidden="true" />
        <span>Explain question</span>
      </button>
    </span>
  </span>;
}

export default function ProjectionCard({
  question,
  currentIndex,
  totalQuestions,
  mode = 'interactive',
  revealed = false,
  selectedOption = null,
  onSelectOption,
  eliminatedOptions = new Set(),
  onToggleEliminateOption,
  explanationExpanded = true,
  onToggleExplanation,
  onToggleReveal,
  onExplainQuestion,
  instantFeedback = false,
  // Test & Review Props
  isReviewMode = false,
  isSkipped = false,
  onToggleSkip,
  onExitReview,
  // Timed Props
  timedSecondsLeft = null,
  timedDuration = 45,
  // Challenge AI Props
  challengeResult = null,
  onChallengeResult,
  challengeContext = null,
}) {
  if (!question) return null;

  const options = question.options || {};
  const optionEntries = Object.entries(options);
  const isSubjective = Array.isArray(question.sub_questions);

  const isTestTaking = mode === 'test' && !isReviewMode;
  const isTimed = mode === 'timed';
  const isFinalInteractiveQuestion = mode === 'interactive'
    && !isReviewMode
    && currentIndex === totalQuestions - 1;

  const answerBoxRef = useRef(null);

  // Automatically scroll explanation into focus upon reveal
  useEffect(() => {
    if (revealed && answerBoxRef.current) {
      const timer = setTimeout(() => {
        answerBoxRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest'
        });
        answerBoxRef.current?.focus?.({ preventScroll: true });
      }, 70);
      return () => clearTimeout(timer);
    }
  }, [revealed]);

  const handleRevealClick = () => {
    onToggleReveal();
    setTimeout(() => {
      answerBoxRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest'
      });
    }, 70);
  };

  return (
    <article className={`projection-interactive-card ${isReviewMode ? 'is-in-review' : ''}`} aria-live="polite">
      {/* Eyebrow: Current Index & Mode Status Indicator */}
      <div className="projection-card-eyebrow">
        <div className="projection-card-badge">
          <span>QUESTION</span>
          <strong>{String(currentIndex + 1).padStart(2, '0')}</strong>
          <span className="projection-badge-total">/ {String(totalQuestions).padStart(2, '0')}</span>
        </div>

        {/* Review Mode Banner */}
        {isReviewMode && (
          <div className="projection-review-walkthrough-pill" title="Reviewing answered test question">
            <Sparkles size={14} />
            <span>Review Walkthrough</span>
            {onExitReview && (
              <button
                type="button"
                className="projection-review-back-link"
                onClick={onExitReview}
                title="Return to score breakdown"
              >
                <ArrowLeft size={13} />
                <span>Summary</span>
              </button>
            )}
          </div>
        )}

        {/* Timed Challenge Countdown Pill */}
        {isTimed && timedSecondsLeft !== null && (
          <div
            className={`projection-timed-countdown-pill ${
              timedSecondsLeft <= 5 ? 'is-urgent' : timedSecondsLeft <= 10 ? 'is-warning' : ''
            }`}
            title="Question time limit"
          >
            <Zap size={14} className="projection-timed-icon" />
            <span>00:{String(timedSecondsLeft).padStart(2, '0')}</span>
          </div>
        )}

        {/* Interactive Mode Class Guess Pill */}
        {!isSubjective && !isReviewMode && !isTestTaking && selectedOption && !revealed && (
          <div className="projection-class-choice-pill" title="Class prediction staged">
            <Sparkles size={14} />
            <span>Class Guess: Option {selectedOption}</span>
          </div>
        )}

        {/* Test Mode Selected Answer Pill */}
        {isTestTaking && selectedOption && (
          <div className="projection-test-staged-pill" title="Saved test response">
            <span>Staged: Option {selectedOption}</span>
          </div>
        )}

        {/* Test Mode Skipped Pill */}
        {isTestTaking && isSkipped && (
          <div className="projection-test-skipped-pill" title="Question marked as skipped">
            <HelpCircle size={14} />
            <span>Skipped (Don't Know)</span>
          </div>
        )}
      </div>

      {/* Main Question Text */}
      <h2
        className="projection-card-question-text"
        id="projection-question-title"
        tabIndex={-1}
      >
        <span data-question-text-selection="true">
          {isSubjective ? `${question.strand || 'Mathematics'}` : <MathContent>{question.question_text}</MathContent>}
        </span>
        {mode === 'interactive' && !isReviewMode && !isSubjective && (
          <QuestionTextHelpAction onExplainQuestion={onExplainQuestion} />
        )}
      </h2>

      {!isSubjective && question.visual && (
        <div className="my-3">
          <QuestionVisual visual={question.visual} />
        </div>
      )}

      {isSubjective && (
        <ol className="projection-subjective-parts" type="a">
          {question.sub_questions.map((part, partIndex) => <SubjectivePromptPart key={`${part.label}-${partIndex}`} part={part} />)}
        </ol>
      )}

      {/* Review Mode Banner: If Question was Skipped */}
      {isReviewMode && isSkipped && (
        <div className="projection-skipped-review-banner" role="status">
          <HelpCircle size={16} />
          <span>This question was marked <strong>"I don't know the answer"</strong> during the test.</span>
        </div>
      )}

      {/* Multiple-Choice Options Grid */}
      {!isSubjective && <ul className={`projection-card-options-grid ${isSkipped && isTestTaking ? 'is-dimmed-by-skip' : ''}`} role="list">
        {optionEntries.map(([key, value]) => {
          const isSelected = selectedOption === key;
          const isEliminated = eliminatedOptions?.has?.(key);

          // Evaluation in interactive vs test vs review
          let isCorrect = false;
          let isIncorrectGuess = false;

          if (isReviewMode) {
            isCorrect = key === question.correct_answer;
            isIncorrectGuess = isSelected && !isCorrect;
          } else if (revealed) {
            isCorrect = key === question.correct_answer;
            isIncorrectGuess = isSelected && !isCorrect;
          }

          let stateClass = '';
          if (isCorrect) stateClass = 'is-correct';
          else if (isIncorrectGuess) stateClass = 'is-incorrect';
          else if (isSelected && !revealed && !isReviewMode) stateClass = 'is-selected';
          else if (isEliminated && !isTestTaking) stateClass = 'is-eliminated';

          return (
            <li
              key={key}
              className={`projection-card-option-item ${stateClass}`}
              onClick={() => {
                if (!revealed && !isReviewMode) {
                  onSelectOption(key);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                if (!revealed && !isTestTaking && !isReviewMode) {
                  onToggleEliminateOption?.(key);
                }
              }}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  if (!revealed && !isReviewMode) {
                    onSelectOption(key);
                  }
                }
              }}
            >
              {/* Option Key Badge */}
              <div className="projection-option-badge" aria-hidden="true">
                <span>{key}</span>
              </div>

              {/* Option Label / Value */}
              <div className="projection-option-text">
                <span className="projection-sr-only">Option {key}: </span>
                <MathContent>{value}</MathContent>
                {isCorrect && <span className="projection-sr-only">Correct answer. </span>}
                {isIncorrectGuess && <span className="projection-sr-only">Your selected answer is incorrect. </span>}
                {isEliminated && <span className="projection-sr-only">Eliminated. </span>}
              </div>

              {/* Interactive Distractor Elimination Button (Hidden in Test Mode) */}
              {!revealed && !isTestTaking && !isReviewMode && onToggleEliminateOption && (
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

              {/* Reveal / Review Status Badges */}
              {isCorrect && (
                <div className="projection-option-verdict-badge is-correct" aria-hidden="true" title="Correct Key">
                  <Check size={18} strokeWidth={2.5} />
                </div>
              )}

              {isIncorrectGuess && (
                <div className="projection-option-verdict-badge is-incorrect" aria-hidden="true" title="Selected incorrect answer">
                  <X size={18} strokeWidth={2.5} />
                </div>
              )}
            </li>
          );
        })}
      </ul>}

      {/* Test Mode: "I Don't Know the Answer" Checkbox Toggle */}
      {!isSubjective && isTestTaking && (
        <div className="projection-skip-question-card">
          <label className={`projection-skip-label ${isSkipped ? 'is-checked' : ''}`}>
            <input
              type="checkbox"
              className="projection-skip-native-input"
              checked={isSkipped}
              onChange={(e) => onToggleSkip?.(e.target.checked)}
              aria-label="I don't know the answer for this question"
            />
            <div className="projection-skip-custom-indicator" aria-hidden="true">
              {isSkipped && <Check size={14} strokeWidth={3} />}
            </div>
            <div className="projection-skip-label-content">
              <span className="projection-skip-primary-text">
                I do not know the answer to this question
              </span>
              <span className="projection-skip-sub-text">
                Mark as skipped. You must answer or skip every question before submitting the test.
              </span>
            </div>
          </label>
        </div>
      )}

      {/* Interactive Mode Reveal Action (Strictly Hidden during Test Taking) */}
      {!isTestTaking && !isReviewMode && (
        <div className="projection-card-reveal-area">
          <button
            type="button"
            className={`projection-card-reveal-btn ${revealed ? 'is-revealed' : ''} ${isFinalInteractiveQuestion && !revealed ? 'is-final-step' : ''}`}
            onClick={handleRevealClick}
            title={isFinalInteractiveQuestion && !revealed
              ? 'Reveal the final answer, then choose Finish'
              : isSubjective
                ? 'Reveal model answers and marking guide (Enter)'
                : 'Reveal Correct Answer & Explanation (Enter)'}
            aria-label={revealed
              ? 'Hide answer'
              : isFinalInteractiveQuestion
                ? isSubjective
                  ? 'Reveal model answers, then choose Finish'
                  : selectedOption
                    ? `Check and reveal Option ${selectedOption}, then choose Finish`
                    : 'Reveal answer, then choose Finish'
                : isSubjective
                  ? 'Reveal model answers and marking guide'
                  : 'Reveal answer'}
          >
            {revealed ? (
              <>
                <EyeOff size={18} />
                <span>Hide Answer</span>
              </>
            ) : (
              <>
                {selectedOption ? <Sparkles size={18} /> : <Eye size={18} />}
                <span>
                  {isSubjective ? 'Reveal model answers (Enter)' : selectedOption ? `Check & Reveal (Option ${selectedOption})` : 'Reveal Answer (Enter)'}
                  {isFinalInteractiveQuestion && (
                    <span className="projection-card-final-step-hint">Then choose Finish</span>
                  )}
                </span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Answer & Explanation Box (Shown in Interactive on reveal OR in Review Mode) */}
      {(revealed || isReviewMode) && (
        <section
          ref={answerBoxRef}
          tabIndex={-1}
          className="projection-card-answer-box"
          aria-label="Question Explanation"
        >
          {isSubjective ? (
            <div className="projection-subjective-answer-guide">
              <h3>Model answers and marking guide</h3>
              <ol type="a" className="projection-subjective-answer-parts">
                {question.sub_questions.map((part, partIndex) => <SubjectiveAnswerPart key={`${part.label}-${partIndex}`} part={part} />)}
              </ol>
            </div>
          ) : <div className="projection-answer-box-header">
            <div className="projection-answer-title-group">
              <span className="projection-answer-label">Correct Answer:</span>
              <span className="projection-answer-key-pill">{question.correct_answer}</span>
              {selectedOption && (
                <span className={`projection-verdict-text ${selectedOption === question.correct_answer ? 'is-match' : 'is-miss'}`}>
                  {selectedOption === question.correct_answer
                    ? '✨ Correct! Excellent job!'
                    : `Your choice: Option ${selectedOption} · Key: Option ${question.correct_answer}`}
                </span>
              )}
              {isSkipped && (
                <span className="projection-verdict-text is-skipped-text">
                  Question skipped (no answer submitted)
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
          </div>}

          {!isSubjective && explanationExpanded && question.explanation && (
            <div className="projection-explanation-content">
              <p><MathContent>{question.explanation}</MathContent></p>
            </div>
          )}

          {!isSubjective && !isTestTaking && (revealed || isReviewMode) && selectedOption && (
            <AnswerChallengePanel
              key={`${currentIndex}-${challengeContext?.generationId || 'local'}`}
              question={question}
              selectedOption={selectedOption}
              subject={challengeContext?.subject || ''}
              classLevel={challengeContext?.classLevel || ''}
              indicatorCode={challengeContext?.indicatorCode || question.indicator_code || ''}
              indicatorDescription={challengeContext?.indicatorDescription || ''}
              generationId={challengeContext?.generationId || null}
              initialResult={challengeResult}
              onResult={onChallengeResult}
            />
          )}
        </section>
      )}
    </article>
  );
}
