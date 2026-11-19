import React from 'react';
import { AlertCircle, ClipboardList } from 'lucide-react';
import { BLOOM_LABELS, DIFFICULTY_LABELS } from './constants';

export default function PreGenerationReviewStep({
  headingRef,
  target,
  mode,
  selectedIndicators,
  quantity,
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
          <p className="public-questions-kicker">STEP 3 OF 3</p>
          <h2 ref={headingRef} tabIndex={-1}>Review before generating</h2>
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
          <strong>Indicators to cover</strong>
          <ul>
            {selectedIndicators.map((item) => (
              <li key={item.id}>
                <strong>{item.code}</strong> {item.description}
              </li>
            ))}
          </ul>
          <p>At least one question will be assigned to each indicator. Check its alignment during review.</p>
        </div>
      )}

      <dl className="public-questions-review">
        <div>
          <dt>Questions</dt>
          <dd>
            <span>{quantity}</span>
            <button
              type="button"
              className="public-questions-text-button"
              aria-label="Change number of questions"
              onClick={() => editOption('question-count')}
            >
              Change
            </button>
          </dd>
        </div>
        <div>
          <dt>Thinking skill</dt>
          <dd>
            <span>{BLOOM_LABELS[bloom]}</span>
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
          <strong>AI Notice:</strong> Check that each question has only one correct answer before using it.
          {batch && ' A successful new generation replaces your previous saved batch on this device.'}
        </p>
      </div>
    </>
  );
}
