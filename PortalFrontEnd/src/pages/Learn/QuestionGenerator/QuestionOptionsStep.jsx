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
  partLayout = 'nested',
  setPartLayout,
  subjectiveQuestionSuggestions = [4, 5, 6],
  customQuestionRange = false,
  setCustomQuestionRange,
  subquestionPattern = 'auto',
  setSubquestionPattern,
  customSubquestionCount = '5',
  setCustomSubquestionCount,
  resolvedSubquestionCount = null,
  subquestionPatternValid = true,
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
  const customSubquestionCountRef = useRef(null);

  useEffect(() => {
    if (quantityValidationAttempt <= 0 || !showQuantityError) return;
    if (questionFormat === 'subjective' && !subquestionPatternValid) customSubquestionCountRef.current?.focus();
    else if (!quantityValid) questionCountRef.current?.focus();
  }, [quantityValidationAttempt, showQuantityError, quantityValid, questionFormat, subquestionPatternValid]);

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

        {questionFormat === 'subjective' ? (
          <fieldset id="subjective-question-range" className={`public-questions-subjective-range${showQuantityError && !quantityValid ? ' is-invalid' : ''}`} tabIndex={-1}>
            <legend>Choose the numbered questions</legend>
            <p>Choose the range printed on the paper. Each number is one main question.</p>
            <div className="public-questions-subjective-range-options" role="radiogroup" aria-label="Main question range">
              {subjectiveQuestionSuggestions.map((value) => (
                <label key={value} className={!customQuestionRange && Number(quantity) === value ? 'is-selected' : ''}>
                  <input type="radio" name="subjective-question-range" value={value}
                    checked={!customQuestionRange && Number(quantity) === value}
                    onChange={() => {
                      setQuantity(value);
                      setQuantityEdited(true);
                      setCustomQuestionRange(false);
                      playSelect?.();
                    }} />
                  <span><strong>Questions 1–{value}</strong><small>{value} numbered main questions</small></span>
                </label>
              ))}
              <label className={customQuestionRange || !subjectiveQuestionSuggestions.includes(Number(quantity)) ? 'is-selected' : ''}>
                <input type="radio" name="subjective-question-range" value="custom"
                  checked={customQuestionRange || !subjectiveQuestionSuggestions.includes(Number(quantity))}
                  onChange={() => { setCustomQuestionRange(true); setQuantityEdited(true); playSelect?.(); }} />
                <span><strong>Custom range</strong><small>Choose the last question number</small></span>
              </label>
            </div>
            {(customQuestionRange || !subjectiveQuestionSuggestions.includes(Number(quantity))) && (
              <div className={`public-questions-required-field${showQuantityError && !quantityValid ? ' is-invalid' : ''}`}>
                <label htmlFor="question-count">Last question number</label>
                <div className="public-questions-custom-range-input">
                  <span>Questions 1 to</span>
                  <input ref={questionCountRef} id="question-count" type="number" min="1" max="40" step="1" value={quantity}
                    aria-invalid={showQuantityError && !quantityValid} aria-describedby="question-count-hint"
                    onChange={(event) => {
                      let value = event.target.value;
                      if (value !== '' && Number(value) > 40) value = '40';
                      setQuantity(value);
                      setCustomQuestionRange(true);
                      setQuantityEdited(true);
                    }} />
                </div>
              </div>
            )}
            <small id="question-count-hint" className={showQuantityError && !quantityValid ? 'public-questions-field-error' : ''}>
              {!quantityInRange ? 'Choose a range ending between questions 1 and 40.' : `The paper will contain Questions 1–${quantity}.`}
            </small>
          </fieldset>
        ) : (
          <div className={`public-questions-required-field${showQuantityError && !quantityValid ? ' is-invalid' : ''}`}>
            <label htmlFor="question-count">Number of questions <span className="public-questions-required-marker" aria-hidden="true">*</span>
              <span className="public-questions-required-label">(Required)</span></label>
            <div className="public-questions-count-field">
              <input ref={questionCountRef} id="question-count" type="number" min="1" max="40" step="1" required value={quantity}
                aria-invalid={showQuantityError && !quantityValid} aria-describedby="question-count-hint"
                onChange={(event) => {
                  let value = event.target.value;
                  if (value !== '' && Number(value) > 40) value = '40';
                  setQuantity(value);
                  setQuantityEdited(true);
                }} />
              <div className="public-questions-presets" role="group" aria-label="Quick question counts">
                {[5, 10, 20, 40].map((value) => (
                  <button type="button" key={value} aria-label={`${value} questions`} aria-pressed={Number(quantity) === value}
                    className={Number(quantity) === value ? 'selected' : ''}
                    onClick={() => { setQuantity(value); setQuantityEdited(true); playSelect?.(); }}>{value}</button>
                ))}
              </div>
            </div>
            <small id="question-count-hint" className={showQuantityError && !quantityValid ? 'public-questions-field-error' : ''}>
              {!quantityInRange ? 'Enter a whole number between 1 and 40.' : !quantityValid
                ? `Choose at least ${selectedIndicators.length} questions, one for each selected indicator.`
                : mode === 'mock' ? `Suggested: ${suggestedQuantity} questions for ${selectedIndicators.length} selected indicator${selectedIndicators.length === 1 ? '' : 's'}. You can change this.` : 'Choose between 1 and 40.'}
            </small>
          </div>
        )}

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

        {questionFormat === 'subjective' && (
          <fieldset id="subjective-subquestion-pattern" className="public-questions-subquestion-pattern" tabIndex={-1}>
            <legend>Sub-questions per main question</legend>
            <p>Choose how many answerable parts sit inside each numbered question.</p>
            <div className="public-questions-subquestion-options" role="radiogroup" aria-label="Sub-questions per main question">
              {[
                { value: 'auto', title: 'Let the generator decide', detail: 'Varies the parts to suit the topic' },
                { value: '2', title: '2 per question', detail: 'A shorter structure' },
                { value: '3', title: '3 per question', detail: 'A balanced structure' },
                { value: '4', title: '4 per question', detail: 'More practice within each question' },
                { value: 'custom', title: 'Custom', detail: 'Choose 2 to 12 per question' },
              ].map((option) => (
                <label key={option.value} className={subquestionPattern === option.value ? 'is-selected' : ''}>
                  <input type="radio" name="subjective-subquestion-pattern" value={option.value}
                    checked={subquestionPattern === option.value}
                    onChange={() => { setSubquestionPattern(option.value); playSelect?.(); }} />
                  <span><strong>{option.title}</strong><small>{option.detail}</small></span>
                </label>
              ))}
            </div>
            {subquestionPattern === 'custom' && (
              <div className={`public-questions-required-field${showQuantityError && !subquestionPatternValid ? ' is-invalid' : ''}`}>
                <label htmlFor="custom-subquestion-count">Sub-questions in each main question</label>
                <input ref={customSubquestionCountRef} id="custom-subquestion-count" type="number" min="2" max="12" step="1"
                  value={customSubquestionCount} aria-invalid={showQuantityError && !subquestionPatternValid}
                  aria-describedby="custom-subquestion-count-hint"
                  onChange={(event) => setCustomSubquestionCount(event.target.value)} />
                <small id="custom-subquestion-count-hint" className={showQuantityError && !subquestionPatternValid ? 'public-questions-field-error' : ''}>
                  {subquestionPatternValid ? 'Choose a whole number from 2 to 12.' : 'Enter a whole number from 2 to 12.'}
                </small>
              </div>
            )}
            {resolvedSubquestionCount && (
              <small>Each of the {quantity} main questions will contain {resolvedSubquestionCount} answerable parts.</small>
            )}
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
