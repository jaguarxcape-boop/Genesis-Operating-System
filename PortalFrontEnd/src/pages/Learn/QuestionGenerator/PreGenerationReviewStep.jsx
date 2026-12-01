import React from 'react';
import { AlertCircle, ClipboardList } from 'lucide-react';
import { DIFFICULTY_LABELS, formatBloomSummary } from './constants';
import { SUBJECTIVE_PART_LAYOUT_LABELS } from './subjectiveQuestionUtils';

export default function PreGenerationReviewStep({
  headingRef,
  target,
  mode,
  selectedIndicators,
  selectedCoverage = [],
  quantity,
  questionFormat = 'multiple_choice',
  partLayout = 'nested',
  subquestionPattern = 'auto',
  resolvedSubquestionCount = null,
  estimatedDurationMinutes = null,
  bloom,
  difficulty,
  batch,
  moveTo,
  editOption,
}) {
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
        <div className="public-questions-context">
          <ClipboardList size={20} aria-hidden="true" />
          <div>
            <strong>{target.code} · {target.subject} · {target.level}</strong>
            <span>{target.description}</span>
          </div>
          <button type="button" aria-label="Change curriculum selection" onClick={() => moveTo(1)}>
            Change
          </button>
        </div>
      )}

      {mode === 'mock' && (
        <div className="public-questions-review-coverage">
          <div className="public-questions-review-impact">
            <span>Generation scope</span>
            <strong>{questionFormat === 'subjective' ? `Questions 1–${quantity}` : `${quantity} questions`} across {selectedIndicators.length} indicators</strong>
          </div>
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
            : 'Each selected indicator receives at least one question. Larger batches use more AI generation capacity; an exact cost estimate is not available here.'}</p>
        </div>
      )}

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
          <dd><span>{questionFormat === 'subjective' ? 'Written response' : 'Multiple choice'}</span></dd>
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
              onClick={() => editOption('question-bloom')}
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
              onClick={() => editOption('question-difficulty')}
            >
              Change
            </button>
          </dd>
        </div>
      </dl>

      <div className="public-questions-ai-notice" role="note">
        <AlertCircle size={16} aria-hidden="true" />
        <p>
          <strong>Before you generate:</strong> {questionFormat === 'subjective'
            ? 'Review the model answers and marking guidance before giving the paper to learners.'
            : 'Check that each question has only one correct answer before using it.'}
        </p>
      </div>
      {questionFormat === 'subjective' && <p className="public-questions-review-guidance" role="note">Marks are left blank. Add them to the downloaded Word document when you are ready. Suggested time is a planning guide for your class.</p>}
      {batch?.questions?.length > 0 && (
        <div className="public-questions-replacement-warning" role="alert">
          Generating a new set replaces your saved batch of {batch.questions.length} question{batch.questions.length === 1 ? '' : 's'} on this device.
        </div>
      )}
    </>
  );
}
