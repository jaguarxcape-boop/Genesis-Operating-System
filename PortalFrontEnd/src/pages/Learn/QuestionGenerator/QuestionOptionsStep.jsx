import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, BookOpenCheck, Check, ClipboardList, Lock, Minus, Plus } from 'lucide-react';
import {
  BLOOM_LABELS,
  BLOOM_HELP,
  DIFFICULTY_LABELS,
  DIFFICULTY_HELP,
  RESPONSE_TYPE_OPTIONS,
  formatBloomSummary,
  getOptionCompatibilityWarning,
  normalizeBloomLevels,
} from './constants';

function SubjectiveAdvancedFormatting({ partLayout, setPartLayout, subquestionPattern, setSubquestionPattern, customSubquestionCount, setCustomSubquestionCount, resolvedSubquestionCount, subquestionPatternValid, quantity, showQuantityError, customSubquestionCountRef, playSelect, formattingOptionsOpen, setFormattingOptionsOpen }) {
  return (
    <details className="public-questions-advanced-options public-questions-format-options" open={formattingOptionsOpen}
      onToggle={(event) => setFormattingOptionsOpen?.(event.currentTarget.open)}>
      <summary>Advanced formatting <span>Question numbering and answerable parts</span></summary>
      <p>Most teachers can keep these recommended defaults.</p>
      <fieldset id="subjective-part-layout" className="public-questions-part-layout" tabIndex={-1}>
        <legend>Question numbering style</legend>
        <p>Choose how parts are numbered inside each main question.</p>
        <div className="public-questions-layout-options" role="radiogroup" aria-label="Question numbering style">
          <label className={partLayout === 'lettered' ? 'is-selected' : ''}>
            <input type="radio" name="subjective-part-layout" value="lettered" checked={partLayout === 'lettered'}
              onChange={() => { setPartLayout('lettered'); playSelect?.(); }} />
            <span><strong>Letters</strong><small>1(a), 1(b), 1(c)</small></span>
          </label>
          <label className={partLayout === 'nested' ? 'is-selected' : ''}>
            <input type="radio" name="subjective-part-layout" value="nested" checked={partLayout === 'nested'}
              onChange={() => { setPartLayout('nested'); playSelect?.(); }} />
            <span><strong>Letters + Roman numerals</strong><small>1(a)(i), 1(a)(ii), 1(b)(i)</small></span>
          </label>
        </div>
        <div className="public-questions-layout-preview" aria-live="polite">
          <span>Preview</span>
          <p>1. {partLayout === 'nested' ? '(a)  (i)  (ii)  (b)  (i)  (ii)' : '(a)  (b)  (c)'}</p>
          <p>2. {partLayout === 'nested' ? '(a)  (i)  (ii)  (b)  (i)  (ii)' : '(a)  (b)  (c)'}</p>
        </div>
      </fieldset>
      <fieldset id="subjective-subquestion-pattern" className="public-questions-subquestion-pattern" tabIndex={-1}>
        <legend>Answerable parts in each main question</legend>
        <p>Choose how many answerable parts sit inside each numbered question.</p>
        <div className="public-questions-subquestion-options" role="radiogroup" aria-label="Answerable parts in each main question">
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
            <label htmlFor="custom-subquestion-count">Answerable parts in each main question</label>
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
    </details>
  );
}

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
  formattingOptionsOpen = false,
  setFormattingOptionsOpen,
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
  bloomValid = true,
  difficulty,
  setDifficulty,
  playSelect,
  isSampleActive = false,
  onResetTopic = null,
  onChangeTopic = null,
  onResetOptions = null,
}) {
  const questionCountRef = useRef(null);
  const customSubquestionCountRef = useRef(null);
  const [bloomTouched, setBloomTouched] = useState(false);

  useEffect(() => {
    if (quantityValidationAttempt <= 0 || !showQuantityError) return;
    if (questionFormat === 'subjective' && !subquestionPatternValid) customSubquestionCountRef.current?.focus();
    else if (!quantityValid) questionCountRef.current?.focus();
    else if (!bloomValid) document.getElementById('question-bloom')?.focus();
  }, [quantityValidationAttempt, showQuantityError, quantityValid, bloomValid, questionFormat, subquestionPatternValid]);

  const selectedBlooms = normalizeBloomLevels(bloom);
  const showBloomError = (showQuantityError || bloomTouched) && !bloomValid;
  const toggleBloom = (level) => {
    setBloomTouched(true);
    const isSelected = selectedBlooms.includes(level);
    const next = isSelected
      ? selectedBlooms.filter((item) => item !== level)
      : [...selectedBlooms, level].sort((a, b) => a - b);
    setBloom(next);
    playSelect?.();
  };

  const renderThinkingSkillField = () => (
    <div className="public-questions-bloom-field">
      <span className="public-questions-field-label" id="question-bloom-label">
        Thinking skills · choose at least one <span className={`public-questions-required-marker${bloomValid ? ' is-filled' : ''}`} aria-hidden="true">*</span>
      </span>
      <div
        id="question-bloom"
        className="public-questions-bloom-grid"
        role="group"
        aria-labelledby="question-bloom-label"
        aria-describedby={showBloomError ? 'question-bloom-hint' : undefined}
        tabIndex={-1}
      >
        {Object.entries(BLOOM_LABELS).map(([value, label]) => {
          const numericValue = Number(value);
          const isSelected = selectedBlooms.includes(numericValue);
          return (
            <button
              key={value}
              type="button"
              className={`public-questions-bloom-chip${isSelected ? ' is-selected' : ''}`}
              aria-pressed={isSelected}
              title={BLOOM_HELP[numericValue]}
              onClick={() => toggleBloom(numericValue)}
            >
              <span className="public-questions-bloom-chip-title">
                {isSelected && <Check size={14} strokeWidth={2.8} aria-hidden="true" />}
                <span>{label}</span>
              </span>
              <span className="public-questions-bloom-chip-cue">{BLOOM_HELP[numericValue]}</span>
            </button>
          );
        })}
      </div>
      {showBloomError && (
        <small id="question-bloom-hint" className="public-questions-field-error">
          Select one or more thinking skills to continue.
        </small>
      )}
    </div>
  );

  const renderDifficultyField = () => (
    <div className="public-questions-option-col">
      <span className="public-questions-field-label" id="question-difficulty-label">Difficulty</span>
      <div
        id="question-difficulty"
        className="public-questions-segmented"
        role="radiogroup"
        aria-labelledby="question-difficulty-label"
        aria-describedby="question-difficulty-hint"
        tabIndex={-1}
      >
        {Object.entries(DIFFICULTY_LABELS).map(([value, label]) => {
          const isSelected = difficulty === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              className={`public-questions-segment-btn${isSelected ? ' is-selected' : ''}`}
              onClick={() => { setDifficulty(value); playSelect?.(); }}
            >
              <span>{label}</span>
            </button>
          );
        })}
      </div>
      <small id="question-difficulty-hint">{DIFFICULTY_HELP[difficulty]}</small>
    </div>
  );

  const compatibilityWarning = getOptionCompatibilityWarning({
    questionFormat,
    bloomLevels: selectedBlooms,
  });
  const numericQuantity = Math.max(1, Number(quantity) || 1);
  const selectedFormatOption = RESPONSE_TYPE_OPTIONS.find((opt) => opt.value === questionFormat) || RESPONSE_TYPE_OPTIONS[0];

  return (
    <>
      <div className="public-questions-section-heading public-questions-options-heading">
        <div>
          <h2 ref={headingRef} tabIndex={-1}>{questionFormat === 'subjective' ? 'Choose your assessment shape' : 'Set your question options'}</h2>
          <p>{questionFormat === 'subjective'
            ? 'Choose a starting point; you can adjust formatting later.'
            : 'Choose response type, count, difficulty, and thinking skills.'}</p>
        </div>
        {onResetOptions && (
          <button type="button" className="public-questions-text-button" onClick={() => { setBloomTouched(false); onResetOptions(); }}>
            Reset options
          </button>
        )}
      </div>

      {target && (
        <div className="public-questions-context public-questions-context--compact">
          <ClipboardList size={17} aria-hidden="true" />
          <div className="public-questions-context-inline">
            <strong>{target.code} · {target.subject} · {target.level}</strong>
            <span className="public-questions-context-desc">{target.description}</span>
            {mode === 'mock' && (
              <span className="public-questions-context-count">({selectedIndicators.length} indicators)</span>
            )}
          </div>
          {(isSampleActive && onResetTopic ? onResetTopic : onChangeTopic) && (
            <button
              type="button"
              className="public-questions-text-button"
              onClick={isSampleActive && onResetTopic ? onResetTopic : onChangeTopic}
              title="Change selected topic"
            >
              Change
            </button>
          )}
        </div>
      )}

      <div className="public-questions-fields">
        <div className="public-questions-option-col">
          <span className="public-questions-field-label" id="question-format-label">Response type</span>
          <div
            id="question-format"
            className="public-questions-segmented"
            role="radiogroup"
            aria-labelledby="question-format-label"
            aria-describedby="question-format-hint"
            tabIndex={-1}
          >
            {RESPONSE_TYPE_OPTIONS.map((option) => {
              const available = option.isAvailable({ subjectiveAllowed });
              const isSelected = questionFormat === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={!available}
                  title={!available ? option.lockedReason : undefined}
                  className={`public-questions-segment-btn${isSelected ? ' is-selected' : ''}${!available ? ' is-locked' : ''}`}
                  onClick={() => {
                    if (!available) return;
                    setQuestionFormat(option.value);
                    playSelect?.();
                  }}
                >
                  {!available && <Lock size={13} aria-hidden="true" />}
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>
          <small id="question-format-hint">{selectedFormatOption.shortHint}</small>
        </div>

        {questionFormat === 'subjective' ? (
          <fieldset id="subjective-assessment-shape" className={`public-questions-subjective-range${showQuantityError && !quantityValid ? ' is-invalid' : ''}`} tabIndex={-1}>
            <legend>Choose a starting point</legend>
            <p>Each main question will be numbered from 1 to your chosen total.</p>
            <div className="public-questions-subjective-range-options" role="radiogroup" aria-label="Main question range">
              {subjectiveQuestionSuggestions.map((value) => {
                const preset = value === 5
                  ? { title: 'Quick check', duration: 'About 20 minutes' }
                  : value === 10
                    ? { title: 'Standard class test', duration: 'About 40 minutes' }
                    : { title: 'End-of-topic assessment', duration: 'About 60 minutes' };
                return (
                <label key={value} className={!customQuestionRange && Number(quantity) === value ? 'is-selected' : ''}>
                  <input type="radio" name="subjective-question-range" value={value}
                    checked={!customQuestionRange && Number(quantity) === value}
                    onChange={() => {
                      setQuantity(value);
                      setQuantityEdited(true);
                      setCustomQuestionRange(false);
                      playSelect?.();
                    }} />
                  <span><strong>{preset.title}</strong><small>{value} questions · {preset.duration}</small></span>
                </label>
                );
              })}
              <label className={customQuestionRange || !subjectiveQuestionSuggestions.includes(Number(quantity)) ? 'is-selected' : ''}>
                <input type="radio" name="subjective-question-range" value="custom"
                  checked={customQuestionRange || !subjectiveQuestionSuggestions.includes(Number(quantity))}
                  onChange={() => { setCustomQuestionRange(true); setQuantityEdited(true); playSelect?.(); }} />
                <span><strong>Custom</strong><small>Choose your question count</small></span>
              </label>
            </div>
            {(customQuestionRange || !subjectiveQuestionSuggestions.includes(Number(quantity))) && (
              <div className={`public-questions-required-field${showQuantityError && !quantityValid ? ' is-invalid' : ''}`}>
                <label htmlFor="question-count">Number of main questions</label>
                <div className="public-questions-custom-range-input">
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
              {!quantityInRange ? 'Choose between 1 and 40 main questions.' : `The paper will contain Questions 1–${quantity}.`}
            </small>
          </fieldset>
        ) : (
          <div className={`public-questions-option-col public-questions-required-field${showQuantityError && !quantityValid ? ' is-invalid' : ''}`}>
            <label htmlFor="question-count">
              Number of questions <span className={`public-questions-required-marker${quantityValid ? ' is-filled' : ''}`} aria-hidden="true">*</span>
            </label>
            <div className="public-questions-count-row">
              <div className="public-questions-stepper">
                <button
                  type="button"
                  className="public-questions-stepper-btn"
                  aria-label="Decrease question count"
                  disabled={numericQuantity <= 1}
                  onClick={() => {
                    setQuantity(Math.max(1, numericQuantity - 1));
                    setQuantityEdited(true);
                    playSelect?.();
                  }}
                >
                  <Minus size={14} aria-hidden="true" />
                </button>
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
                    let value = event.target.value;
                    if (value !== '' && Number(value) > 40) value = '40';
                    setQuantity(value);
                    setQuantityEdited(true);
                  }}
                />
                <button
                  type="button"
                  className="public-questions-stepper-btn"
                  aria-label="Increase question count"
                  disabled={numericQuantity >= 40}
                  onClick={() => {
                    setQuantity(Math.min(40, numericQuantity + 1));
                    setQuantityEdited(true);
                    playSelect?.();
                  }}
                >
                  <Plus size={14} aria-hidden="true" />
                </button>
              </div>
              <div className="public-questions-presets" role="group" aria-label="Quick question counts">
                {[5, 10, 20, 40].map((value) => (
                  <button
                    type="button"
                    key={value}
                    aria-label={`${value} questions`}
                    aria-pressed={Number(quantity) === value}
                    className={Number(quantity) === value ? 'selected' : ''}
                    onClick={() => { setQuantity(value); setQuantityEdited(true); playSelect?.(); }}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>
            {(showQuantityError && !quantityValid) || mode === 'mock' ? (
              <small id="question-count-hint" className={showQuantityError && !quantityValid ? 'public-questions-field-error' : ''}>
                {!quantityInRange ? 'Enter a whole number between 1 and 40.' : !quantityValid
                  ? `Choose at least ${selectedIndicators.length} questions, one for each selected indicator.`
                  : `Suggested: ${suggestedQuantity} for ${selectedIndicators.length} selected indicator${selectedIndicators.length === 1 ? '' : 's'}.`}
              </small>
            ) : (
              <small id="question-count-hint">1 to 40 questions.</small>
            )}
          </div>
        )}

        {questionFormat === 'subjective' && (
          <SubjectiveAdvancedFormatting
            partLayout={partLayout}
            setPartLayout={setPartLayout}
            subquestionPattern={subquestionPattern}
            setSubquestionPattern={setSubquestionPattern}
            customSubquestionCount={customSubquestionCount}
            setCustomSubquestionCount={setCustomSubquestionCount}
            resolvedSubquestionCount={resolvedSubquestionCount}
            subquestionPatternValid={subquestionPatternValid}
            quantity={quantity}
            showQuantityError={showQuantityError}
            customSubquestionCountRef={customSubquestionCountRef}
            playSelect={playSelect}
            formattingOptionsOpen={formattingOptionsOpen}
            setFormattingOptionsOpen={setFormattingOptionsOpen}
          />
        )}

        {questionFormat === 'subjective' ? (
          <details className="public-questions-advanced-options" open={advancedOptionsOpen}
            onToggle={(event) => setAdvancedOptionsOpen?.(event.currentTarget.open)}>
            <summary>More assessment options <span>Thinking skill and difficulty</span></summary>
            <p>Optional refinements for the overall thinking demand and challenge level.</p>
            <div className="public-questions-advanced-fields">
              {renderDifficultyField()}
              {renderThinkingSkillField()}
            </div>
          </details>
        ) : (
          <>
            {renderDifficultyField()}
            {renderThinkingSkillField()}
          </>
        )}
      </div>

      {compatibilityWarning && (
        <div className="public-questions-compat-warning" role="status">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{compatibilityWarning}</span>
          <button
            type="button"
            className="public-questions-compat-action"
            onClick={() => { setBloomTouched(true); setBloom([3, 4]); playSelect?.(); }}
          >
            Use Apply &amp; Analyze
          </button>
        </div>
      )}
    </>
  );
}
