import React, { useEffect, useRef } from 'react';
import { BookOpenCheck, ClipboardList } from 'lucide-react';
import { BLOOM_LABELS, BLOOM_HELP, DIFFICULTY_LABELS, DIFFICULTY_HELP } from './constants';

export default function QuestionOptionsStep({
  headingRef,
  target,
  mode,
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

  useEffect(() => {
    if (quantityValidationAttempt > 0 && showQuantityError && !quantityValid) questionCountRef.current?.focus();
  }, [quantityValidationAttempt, showQuantityError, quantityValid]);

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
        <div className={`public-questions-required-field${showQuantityError && !quantityValid ? ' is-invalid' : ''}`}>
          <label htmlFor="question-count">
            Number of questions <span className="public-questions-required-marker" aria-hidden="true">*</span>
            <span className="public-questions-required-label">(Required)</span>
          </label>
          <div className="public-questions-count-field">
            <input
              ref={questionCountRef}
              id="question-count"
              type="number"
              min="1"
              max="40"
              step="1"
              required
              value={quantity}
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
            <div className="public-questions-presets" role="group" aria-label="Quick question counts">
              {[5, 10, 20, 40].map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-label={`${value} questions`}
                  aria-pressed={Number(quantity) === value}
                  className={Number(quantity) === value ? 'selected' : ''}
                  onClick={() => {
                    setQuantity(value);
                    setQuantityEdited(true);
                    playSelect?.();
                  }}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
          <small id="question-count-hint" className={showQuantityError && !quantityValid ? 'public-questions-field-error' : ''}>
            {!quantityInRange
              ? 'Enter a whole number between 1 and 40.'
              : !quantityValid
              ? `Choose at least ${selectedIndicators.length} questions, one for each selected indicator.`
              : mode === 'mock'
              ? `Suggested: ${suggestedQuantity} questions for ${selectedIndicators.length} selected indicator${selectedIndicators.length === 1 ? '' : 's'}. You can change this.`
              : 'Choose between 1 and 40.'}
          </small>
        </div>

        <div>
          <label htmlFor="question-bloom">Thinking skill</label>
          <select
            id="question-bloom"
            value={bloom}
            aria-describedby="question-bloom-hint"
            onChange={(event) => {
              setBloom(Number(event.target.value));
              playSelect?.();
            }}
          >
            {Object.entries(BLOOM_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <small id="question-bloom-hint">{BLOOM_HELP[bloom]}</small>
        </div>

        <div>
          <label htmlFor="question-difficulty">Difficulty</label>
          <select
            id="question-difficulty"
            value={difficulty}
            aria-describedby="question-difficulty-hint"
            onChange={(event) => {
              setDifficulty(event.target.value);
              playSelect?.();
            }}
          >
            {Object.entries(DIFFICULTY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <small id="question-difficulty-hint">{DIFFICULTY_HELP[difficulty]}</small>
        </div>
      </div>

      <div className="public-questions-tip">
        <BookOpenCheck size={20} aria-hidden="true" />
        <p>Each question has four answer options. You can review and edit the results before using them.</p>
      </div>
    </>
  );
}
