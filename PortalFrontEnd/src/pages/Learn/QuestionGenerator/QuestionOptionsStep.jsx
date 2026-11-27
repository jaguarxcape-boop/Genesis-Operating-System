import React, { useEffect, useRef } from 'react';
import { BookOpenCheck, ClipboardList } from 'lucide-react';
import { BLOOM_LABELS, BLOOM_HELP, DIFFICULTY_LABELS, DIFFICULTY_HELP } from './constants';

export default function QuestionOptionsStep({
  headingRef,
  target,
  mode,
  questionFormat,
  setQuestionFormat,
  subjectiveAllowed = false,
  totalMarks,
  setTotalMarks,
  totalMarksValid = true,
  partLayout = 'nested',
  setPartLayout,
  subjectiveQuestionSuggestions = [4, 5, 6],
  averageMarksPerQuestion = 0,
  advancedOptionsOpen = false,
  setAdvancedOptionsOpen,
  selectedIndicators,
  quantity,
  setQuantity,
  setQuantityEdited,
  quantityInRange,
  quantityValid,
  showQuantityError,
  quantityValidationAttempt = 0,
  suggestedQuantity,
  bloom,
  setBloom,
  difficulty,
  setDifficulty,
  playSelect,
  isSampleActive = false,
  onResetTopic = null,
}) {
  const questionCountRef = useRef(null);
  const totalMarksRef = useRef(null);

  useEffect(() => {
    if (quantityValidationAttempt <= 0 || !showQuantityError) return;
    if (questionFormat === 'subjective' && !totalMarksValid) totalMarksRef.current?.focus();
    else if (!quantityValid) questionCountRef.current?.focus();
  }, [quantityValidationAttempt, showQuantityError, quantityValid, questionFormat, totalMarksValid]);

  return (
    <>
      <div className="public-questions-section-heading">
        <div>
          <p className="public-questions-kicker">STEP 2 OF 3</p>
          <h2 ref={headingRef} tabIndex={-1}>Set your question options</h2>
          <p>Thinking skill sets the kind of reasoning; difficulty sets how challenging the task is. They work together.</p>
        </div>
      </div>

      {target && (
        <div className="public-questions-context">
          <ClipboardList size={20} aria-hidden="true" />
          <div style={{ width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <strong>{target.code} · {target.subject} · {target.level}</strong>
              {isSampleActive && onResetTopic && (
                <button
                  type="button"
                  className="quick-start-change-topic-btn"
                  onClick={onResetTopic}
                  title="Switch to your own class or subject"
                >
                  Change topic
                </button>
              )}
            </div>
            <span>{target.description}</span>
            {mode === 'mock' && (
              <span>{selectedIndicators.length} indicator{selectedIndicators.length === 1 ? '' : 's'} selected</span>
            )}
          </div>
        </div>
      )}

      <div className="public-questions-fields">
        <div className="public-questions-required-field">
          <label htmlFor="question-format">Response type</label>
          <select
            id="question-format"
            value={questionFormat}
            onChange={(event) => {
              setQuestionFormat(event.target.value);
              playSelect?.();
            }}
          >
            <option value="multiple_choice">Multiple choice</option>
            <option value="subjective" disabled={!subjectiveAllowed}>Written response — Primary Mathematics</option>
          </select>
          <small>{subjectiveAllowed
            ? 'Written response questions include model answers and step-by-step marking guidance.'
            : 'Written response generation is currently available for Basic 1 to Basic 6 Mathematics.'}</small>
        </div>

        {questionFormat === 'subjective' && (
          <div className={`public-questions-required-field${showQuantityError && !totalMarksValid ? ' is-invalid' : ''}`}>
            <label htmlFor="subjective-total-marks">Total marks</label>
            <input
              ref={totalMarksRef}
              id="subjective-total-marks"
              type="number"
              min="1"
              max="500"
              step="1"
              value={totalMarks}
              aria-invalid={showQuantityError && !totalMarksValid}
              aria-describedby="subjective-total-marks-hint"
              onChange={(event) => setTotalMarks(event.target.value)}
            />
            <small id="subjective-total-marks-hint" className={showQuantityError && !totalMarksValid ? 'public-questions-field-error' : ''}>
              {!totalMarksValid ? `Enter a whole number from ${quantity} to 500 so each question can receive at least one mark.` : 'Default: 60 marks. Change this to fit your assessment.'}
            </small>
          </div>
        )}

        <div className={`public-questions-required-field${showQuantityError && !quantityValid ? ' is-invalid' : ''}`}>
          <label htmlFor="question-count">
            {questionFormat === 'subjective' ? 'Main question numbering' : 'Number of questions'} <span className="public-questions-required-marker" aria-hidden="true">*</span>
            <span className="public-questions-required-label">(Required)</span>
          </label>
          <div className="public-questions-count-field">
            {questionFormat === 'subjective' && <span className="public-questions-range-prefix">Questions 1 to</span>}
            <input
              ref={questionCountRef}
              id="question-count"
              type="number"
              min="1"
              max="40"
              step="1"
              required
              value={quantity}
              aria-label={questionFormat === 'subjective' ? 'Last main question number, starting from question 1' : 'Number of questions'}
              aria-invalid={showQuantityError && !quantityValid}
              aria-describedby="question-count-hint"
              onChange={(event) => {
                let val = event.target.value;
                if (val !== '') {
                  const num = parseInt(val, 10);
                  if (!isNaN(num) && num > 40) val = 40;
                }
                setQuantity(val);
                setQuantityEdited(true);
              }}
            />
            <div className="public-questions-presets" role="group" aria-label={questionFormat === 'subjective' ? 'Suggested question-number ranges' : 'Quick question counts'}>
              {(questionFormat === 'subjective' ? subjectiveQuestionSuggestions : [5, 10, 20, 40]).map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-label={questionFormat === 'subjective' ? `Number questions 1 through ${value}` : `${value} questions`}
                  aria-pressed={Number(quantity) === value}
                  className={Number(quantity) === value ? 'selected' : ''}
                  onClick={() => {
                    setQuantity(value);
                    setQuantityEdited(true);
                    playSelect?.();
                  }}
                >
                  {questionFormat === 'subjective' ? `1–${value}` : value}
                </button>
              ))}
            </div>
          </div>
          <small id="question-count-hint" className={showQuantityError && !quantityValid ? 'public-questions-field-error' : ''}>
            {!quantityInRange
              ? 'Enter a whole number between 1 and 40.'
              : !quantityValid
              ? `Choose at least ${selectedIndicators.length} questions, one for each selected indicator.`
              : questionFormat === 'subjective'
              ? `Your paper will contain Questions 1–${quantity}. Suggested ranges for ${totalMarks || 60} marks: ${subjectiveQuestionSuggestions.map((value) => `1–${value}`).join(', ')}. Each main question averages ${averageMarksPerQuestion.toFixed(1)} marks.${averageMarksPerQuestion < 5 ? ' This may make each question quite short; consider choosing a shorter range.' : ''} The selected part layout is used inside each numbered question.`
              : mode === 'mock'
              ? `Suggested: ${suggestedQuantity} questions for ${selectedIndicators.length} selected indicator${selectedIndicators.length === 1 ? '' : 's'}. You can change this.`
              : 'Choose between 1 and 40.'}
          </small>
        </div>

        {questionFormat === 'subjective' && (
          <fieldset id="subjective-part-layout" className="public-questions-part-layout" tabIndex={-1}>
            <legend>Question layout</legend>
            <p>Choose how parts are numbered inside each main question.</p>
            <div className="public-questions-layout-options" role="radiogroup" aria-label="Question part layout">
              <label className={partLayout === 'lettered' ? 'is-selected' : ''}>
                <input type="radio" name="subjective-part-layout" value="lettered" checked={partLayout === 'lettered'}
                  onChange={() => { setPartLayout('lettered'); playSelect?.(); }} />
                <span><strong>Lettered parts</strong><small>1(a), 1(b), 1(c)</small></span>
              </label>
              <label className={partLayout === 'nested' ? 'is-selected' : ''}>
                <input type="radio" name="subjective-part-layout" value="nested" checked={partLayout === 'nested'}
                  onChange={() => { setPartLayout('nested'); playSelect?.(); }} />
                <span><strong>Letters + Roman sub-parts</strong><small>1(a)(i), 1(a)(ii), 1(b)(i)</small></span>
              </label>
            </div>
            <div className="public-questions-layout-preview" aria-live="polite">
              <span>Preview</span>
              <p>1. {partLayout === 'nested' ? '(a)  (i)  (ii)  (b)  (i)  (ii)' : '(a)  (b)  (c)'}</p>
              <p>2. {partLayout === 'nested' ? '(a)  (i)  (ii)  (b)  (i)  (ii)' : '(a)  (b)  (c)'}</p>
            </div>
          </fieldset>
        )}

        {questionFormat === 'subjective' ? (
          <details className="public-questions-advanced-options" open={advancedOptionsOpen}
            onToggle={(event) => setAdvancedOptionsOpen?.(event.currentTarget.open)}>
            <summary>More options <span>Thinking skill and difficulty</span></summary>
            <p>Optional refinements for the overall thinking demand and challenge level.</p>
            <div className="public-questions-advanced-fields">
              <div>
                <label htmlFor="question-bloom">Thinking skill</label>
                <select id="question-bloom" value={bloom} aria-describedby="question-bloom-hint"
                  onChange={(event) => { setBloom(Number(event.target.value)); playSelect?.(); }}>
                  {Object.entries(BLOOM_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <small id="question-bloom-hint">{BLOOM_HELP[bloom]}</small>
              </div>
              <div>
                <label htmlFor="question-difficulty">Difficulty</label>
                <select id="question-difficulty" value={difficulty} aria-describedby="question-difficulty-hint"
                  onChange={(event) => { setDifficulty(event.target.value); playSelect?.(); }}>
                  {Object.entries(DIFFICULTY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <small id="question-difficulty-hint">{DIFFICULTY_HELP[difficulty]}</small>
              </div>
            </div>
          </details>
        ) : (
          <>
            <div>
              <label htmlFor="question-bloom">Thinking skill</label>
              <select id="question-bloom" value={bloom} aria-describedby="question-bloom-hint"
                onChange={(event) => { setBloom(Number(event.target.value)); playSelect?.(); }}>
                {Object.entries(BLOOM_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <small id="question-bloom-hint">{BLOOM_HELP[bloom]}</small>
            </div>
            <div>
              <label htmlFor="question-difficulty">Difficulty</label>
              <select id="question-difficulty" value={difficulty} aria-describedby="question-difficulty-hint"
                onChange={(event) => { setDifficulty(event.target.value); playSelect?.(); }}>
                {Object.entries(DIFFICULTY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <small id="question-difficulty-hint">{DIFFICULTY_HELP[difficulty]}</small>
            </div>
          </>
        )}
      </div>

      <div className="public-questions-tip">
        <BookOpenCheck size={20} aria-hidden="true" />
        <p>{questionFormat === 'subjective'
          ? 'Each written question includes model answers and a marking scheme. Review and edit the paper before exporting or presenting it.'
          : 'Each question has four answer options. You can review and edit the results before using them.'}</p>
      </div>
    </>
  );
}
