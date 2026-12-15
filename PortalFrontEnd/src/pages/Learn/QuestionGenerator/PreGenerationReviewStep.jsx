import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ClipboardList } from 'lucide-react';
import {
  BLOOM_HELP, BLOOM_LABELS, DIFFICULTY_HELP, DIFFICULTY_LABELS,
  RESPONSE_TYPE_OPTIONS, formatBloomSummary, normalizeBloomLevels,
} from './constants';
import { SUBJECTIVE_PART_LAYOUT_LABELS } from './subjectiveQuestionUtils';

export default function PreGenerationReviewStep({
  headingRef,
  target,
  mode,
  subject,
  level,
  selectedIndicators,
  selectedCoverage = [],
  quantity,
  questionFormat = 'multiple_choice',
  setQuestionFormat,
  subjectiveAllowed,
  partLayout = 'nested',
  subquestionPattern = 'auto',
  resolvedSubquestionCount = null,
  estimatedDurationMinutes = null,
  bloom,
  setBloom,
  difficulty,
  setDifficulty,
  quantityValid,
  subquestionPatternValid,
  generationOptionsValid,
  moveTo,
  editOption,
  playSelect,
}) {
  const editorRef = useRef(null);
  const [editor, setEditor] = useState(null);
  const [draftFormat, setDraftFormat] = useState(questionFormat);
  const [draftBloom, setDraftBloom] = useState(() => normalizeBloomLevels(bloom));
  const [draftDifficulty, setDraftDifficulty] = useState(difficulty);

  useEffect(() => {
    const dialog = editorRef.current;
    if (editor) dialog?.showModal();
    else dialog?.close();
    return () => dialog?.close();
  }, [editor]);

  function openEditor(field, event) {
    event.currentTarget.focus();
    setDraftFormat(questionFormat);
    setDraftBloom(normalizeBloomLevels(bloom));
    setDraftDifficulty(difficulty);
    setEditor(field);
  }

  function saveEditor() {
    if (editor === 'format' && draftFormat !== questionFormat) setQuestionFormat(draftFormat);
    if (editor === 'bloom') setBloom(draftBloom);
    if (editor === 'difficulty') setDifficulty(draftDifficulty);
    playSelect?.();
    setEditor(null);
  }

  return (
    <>
      <div className="public-questions-section-heading">
        <div>
          <p className="public-questions-kicker">{questionFormat === 'subjective' ? 'STEP 3 OF 4' : 'STEP 3 OF 3'}</p>
          <h2 ref={headingRef} tabIndex={-1}>{questionFormat === 'subjective' ? 'Review your assessment plan' : 'Review before generating'}</h2>
          <p>Check that these settings are right for your class. Nothing is generated until you confirm.</p>
        </div>
      </div>

      {target && (
        <section className="public-questions-review-section" aria-labelledby="review-topic-heading">
          <h3 id="review-topic-heading">{mode === 'mock' ? 'Topics and class' : 'Topic and class'}</h3>
          <div className="public-questions-context public-questions-review-topic">
            <ClipboardList size={20} aria-hidden="true" />
            <div>
              <strong>{[target.subject || subject, target.level || level].filter(Boolean).join(' · ')}</strong>
              {mode !== 'mock' && <span><strong>{target.code}</strong> · {target.description}</span>}
              {mode === 'mock' && <span>{selectedIndicators.length} selected indicator{selectedIndicators.length === 1 ? '' : 's'}</span>}
            </div>
            <button type="button" aria-label="Change curriculum selection" onClick={() => moveTo(1)}>
              Edit
            </button>
          </div>
        </section>
      )}

      {mode === 'mock' && (
        <div className="public-questions-review-coverage">
          <ul className="public-questions-review-strands">
            {selectedCoverage.map((group) => (
              <li key={group.strand}>
                <strong>{group.strand}</strong>
                <span>{group.subStrands.map((sub) => `${sub.name} (${sub.count})`).join(' · ')}</span>
              </li>
            ))}
          </ul>
          <details>
            <summary>Review selected indicators ({selectedIndicators.length})</summary>
            <ul>
              {selectedIndicators.map((item) => (
                <li key={item.id}>
                  <strong>{item.code}</strong> {item.description}
                </li>
              ))}
            </ul>
          </details>
          <p>{questionFormat === 'subjective'
            ? 'Questions may address more than one selected indicator so your chosen main-question count stays independent of the number of topics.'
            : 'The generator aims to cover every selected indicator. Check the coverage summary after generation.'}</p>
        </div>
      )}

      <section className="public-questions-review-section public-questions-review-settings" aria-labelledby="review-settings-heading">
        <h3 id="review-settings-heading">Question settings</h3>
        <dl className="public-questions-review">
        <div>
          <dt>{questionFormat === 'subjective' ? 'Main questions' : 'Questions'}</dt>
          <dd>
            <span>{questionFormat === 'subjective' ? `1–${quantity}` : quantity}</span>
            <button
              type="button"
              className="public-questions-text-button"
              aria-label={questionFormat === 'subjective' ? 'Change assessment size' : 'Change number of questions'}
              onClick={() => editOption(questionFormat === 'subjective' ? 'subjective-assessment-shape' : 'question-count')}
            >
              Change
            </button>
          </dd>
        </div>
        <div>
          <dt>Response type</dt>
          <dd>
            <span>{questionFormat === 'subjective' ? 'Written response' : 'Multiple choice'}</span>
            <button type="button" className="public-questions-text-button" aria-label="Change response type"
              onClick={(event) => openEditor('format', event)}>Change</button>
          </dd>
        </div>
        {questionFormat === 'subjective' && (
          <>
            <div>
              <dt>Suggested duration</dt>
              <dd><span>About {estimatedDurationMinutes} minutes</span></dd>
            </div>
            <div>
              <dt>Answerable parts</dt>
              <dd><span>{resolvedSubquestionCount
                ? `${quantity} main questions × ${resolvedSubquestionCount} parts = ${quantity * resolvedSubquestionCount} parts`
                : 'Generator varies the parts'}</span></dd>
            </div>
          </>
        )}
        {questionFormat === 'subjective' && (
          <div>
            <dt>Question layout</dt>
            <dd>
              <span>{SUBJECTIVE_PART_LAYOUT_LABELS[partLayout]}</span>
              <button type="button" className="public-questions-text-button" aria-label="Change question layout"
                onClick={() => editOption('subjective-part-layout')}>Change</button>
            </dd>
          </div>
        )}
        {questionFormat === 'subjective' && (
          <div>
            <dt>Parts per question</dt>
            <dd>
              <span>{subquestionPattern !== 'auto' && resolvedSubquestionCount ? `${resolvedSubquestionCount} per main question` : 'Generator chooses'}</span>
              <button type="button" className="public-questions-text-button" aria-label="Change question part count"
                onClick={() => editOption('subjective-subquestion-pattern')}>Change</button>
            </dd>
          </div>
        )}
        <div>
          <dt>Thinking skill</dt>
          <dd>
            <span>{formatBloomSummary(bloom)}</span>
            <button
              type="button"
              className="public-questions-text-button"
              aria-label="Change thinking skill"
              onClick={(event) => openEditor('bloom', event)}
            >
              Change
            </button>
          </dd>
        </div>
        <div>
          <dt>Difficulty</dt>
          <dd>
            <span>{DIFFICULTY_LABELS[difficulty]}</span>
            <button
              type="button"
              className="public-questions-text-button"
              aria-label="Change difficulty"
              onClick={(event) => openEditor('difficulty', event)}
            >
              Change
            </button>
          </dd>
        </div>
        </dl>
      </section>

      {!generationOptionsValid && (
        <div id="review-options-error" className="public-questions-notice public-questions-notice--error" role="alert">
          {!quantityValid && (
            <span>
              Choose between 1 and 40 questions, including at least one for each of the {selectedIndicators.length} selected indicators.{' '}
              <button type="button" className="public-questions-text-button" onClick={() => editOption('question-count')}>Change question count</button>
            </span>
          )}
          {questionFormat === 'subjective' && !subquestionPatternValid && (
            <span>
              Choose a valid number of answerable parts.{' '}
              <button type="button" className="public-questions-text-button" onClick={() => editOption('subjective-subquestion-pattern')}>Change parts per question</button>
            </span>
          )}
          {normalizeBloomLevels(bloom).length === 0 && (
            <span>
              Select at least one thinking skill.{' '}
              <button type="button" className="public-questions-text-button" onClick={(event) => openEditor('bloom', event)}>Change thinking skills</button>
            </span>
          )}
        </div>
      )}

      {Math.max(Number(quantity), questionFormat === 'subjective' ? 0 : selectedIndicators.length) >= 20 && (
        <p className="public-questions-review-capacity" role="note">
          Larger requests use more AI generation capacity. An exact cost estimate is not available here.
        </p>
      )}
      <div className="public-questions-ai-notice public-questions-review-reminder" role="note">
        <AlertCircle size={16} aria-hidden="true" />
        <p>
          <strong>After generation:</strong> {questionFormat === 'subjective'
            ? 'Review the model answers and marking guidance before giving the paper to learners.'
            : 'Review AI-generated questions and answers before using them.'}
        </p>
      </div>
      {questionFormat === 'subjective' && <p className="public-questions-review-guidance" role="note">Marks are left blank. Add them to the downloaded Word document when you are ready. Suggested time is a planning guide for your class.</p>}

      <dialog
        ref={editorRef}
        className="public-questions-bulk-dialog public-questions-generation-confirm public-questions-review-editor"
        aria-labelledby="review-editor-title"
        onCancel={(event) => { event.preventDefault(); setEditor(null); }}
      >
        {editor && (
          <>
            <h2 id="review-editor-title">
              {editor === 'format' ? 'Response type' : editor === 'bloom' ? 'Thinking skills' : 'Difficulty'}
            </h2>
            <p className="public-questions-review-editor-intro">
              {editor === 'bloom' ? 'Choose at least one thinking skill.' : 'Choose one option for this question set.'}
            </p>
            <fieldset className="public-questions-review-editor-options">
              <legend className="public-questions-sr-only">
                {editor === 'format' ? 'Response type' : editor === 'bloom' ? 'Thinking skills' : 'Difficulty'}
              </legend>
              {editor === 'format' && RESPONSE_TYPE_OPTIONS.map((option) => {
                const available = option.isAvailable({ subjectiveAllowed });
                return (
                  <label key={option.value} className={draftFormat === option.value ? 'is-selected' : ''}>
                    <input type="radio" name="review-format" value={option.value} checked={draftFormat === option.value}
                      disabled={!available} onChange={() => setDraftFormat(option.value)} />
                    <span><strong>{option.label}</strong><small>{available ? option.shortHint : option.lockedReason}</small></span>
                  </label>
                );
              })}
              {editor === 'difficulty' && Object.entries(DIFFICULTY_LABELS).map(([value, label]) => (
                <label key={value} className={draftDifficulty === value ? 'is-selected' : ''}>
                  <input type="radio" name="review-difficulty" value={value} checked={draftDifficulty === value}
                    onChange={() => setDraftDifficulty(value)} />
                  <span><strong>{label}</strong><small>{DIFFICULTY_HELP[value]}</small></span>
                </label>
              ))}
              {editor === 'bloom' && Object.entries(BLOOM_LABELS).map(([value, label]) => {
                const skill = Number(value);
                const selected = draftBloom.includes(skill);
                return (
                  <label key={value} className={selected ? 'is-selected' : ''}>
                    <input type="checkbox" checked={selected} onChange={() => setDraftBloom((current) => selected
                      ? current.filter((item) => item !== skill)
                      : [...current, skill].sort((a, b) => a - b))} />
                    <span><strong>{label}</strong><small>{BLOOM_HELP[skill]}</small></span>
                  </label>
                );
              })}
            </fieldset>
            {editor === 'bloom' && draftBloom.length === 0 && (
              <p className="public-questions-field-error" role="alert">Select at least one thinking skill.</p>
            )}
            <div className="public-questions-bulk-actions">
              <button type="button" onClick={() => setEditor(null)}>Cancel</button>
              <button type="button" className="primary" disabled={editor === 'bloom' && draftBloom.length === 0}
                onClick={saveEditor}>Save changes</button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
