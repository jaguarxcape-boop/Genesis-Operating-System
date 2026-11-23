import React from 'react';
import {
  AlertCircle, ChevronRight, Download, Pencil, Presentation,
} from 'lucide-react';

export default function QuestionReviewStep({
  headingRef,
  batch,
  editingIndex,
  setEditingIndex,
  draft,
  setDraft,
  editTextRef,
  editButtonRefs,
  restoreEditFocus,
  exportQuestions,
  exporting,
  exportError,
  handleOpenProjection,
  saveBatch,
  nextIndicator,
  prepareNextIndicator,
  moveTo,
  playClick,
  playSuccess,
}) {
  return (
    <>
      <div className="public-questions-section-heading">
        <div>
          <p className="public-questions-kicker">READY TO REVIEW</p>
          <h2 ref={headingRef} tabIndex={-1}>Your questions</h2>
          <p>{batch.questions.length} of {batch.quantity} requested · {batch.indicator.code} · {batch.indicator.subject}</p>
        </div>
      </div>

      <div className="public-questions-share">
        <div>
          <strong>Ready to use your questions?</strong>
          <p>Download a Word document with a separate answer key, or present one question at a time.</p>
        </div>
        <div className="public-questions-share-actions">
          <button
            type="button"
            disabled={!batch.questions.length || editingIndex !== null || exporting}
            onClick={exportQuestions}
          >
            <Download size={18} aria-hidden="true" />
            {exporting ? 'Exporting…' : 'Export to Word'}
          </button>
          <button
            type="button"
            className="primary"
            disabled={!batch.questions.length || editingIndex !== null}
            onClick={handleOpenProjection}
          >
            <Presentation size={18} aria-hidden="true" /> Project questions
          </button>
        </div>
      </div>

      {editingIndex !== null && (
        <p role="status">Save or cancel your edit before exporting or projecting.</p>
      )}

      {exportError && (
        <div className="public-questions-notice public-questions-notice--error" role="alert">
          <AlertCircle size={19} aria-hidden="true" />
          <span>{exportError}</span>
        </div>
      )}

      <div className="public-questions-ai-notice" role="note">
        <AlertCircle size={16} aria-hidden="true" />
        <p><strong>Review notice:</strong> Check the wording, options, and answer for every question before exporting or presenting.</p>
      </div>

      {batch.questions.length < batch.quantity && (
        <div className="public-questions-notice public-questions-notice--warning" role="status">
          Fewer questions were returned than requested. Review these or generate another batch.
        </div>
      )}

      <ol className="public-questions-results">
        {batch.questions.map((question, index) => (
          <li key={index}>
            {editingIndex === index ? (
              <div className="public-questions-edit">
                <h3>Editing question {index + 1}</h3>
                <label htmlFor={`question-text-${index}`}>Question</label>
                <textarea
                  ref={editTextRef}
                  id={`question-text-${index}`}
                  value={draft.question_text}
                  onChange={(event) => setDraft({ ...draft, question_text: event.target.value })}
                />
                {Object.keys(question.options).map((key) => (
                  <div key={key}>
                    <label htmlFor={`question-option-${index}-${key}`}>Option {key}</label>
                    <input
                      id={`question-option-${index}-${key}`}
                      value={draft.options[key]}
                      onChange={(event) => setDraft({ ...draft, options: { ...draft.options, [key]: event.target.value } })}
                    />
                  </div>
                ))}
                <label htmlFor={`question-answer-${index}`}>Correct answer</label>
                <select
                  id={`question-answer-${index}`}
                  value={draft.correct_answer}
                  onChange={(event) => setDraft({ ...draft, correct_answer: event.target.value })}
                >
                  {Object.keys(question.options).map((key) => (
                    <option key={key} value={key}>{key}</option>
                  ))}
                </select>
                <label htmlFor={`question-explanation-${index}`}>Explanation</label>
                <textarea
                  id={`question-explanation-${index}`}
                  value={draft.explanation}
                  onChange={(event) => setDraft({ ...draft, explanation: event.target.value })}
                />
                {(!draft.question_text.trim() || Object.values(draft.options).some((value) => !value.trim())) && (
                  <p className="public-questions-field-error" role="status">
                    A question and all four options are required.
                  </p>
                )}
                <div className="public-questions-actions">
                  <button
                    type="button"
                    onClick={() => {
                      if (restoreEditFocus) restoreEditFocus.current = index;
                      setEditingIndex(null);
                      setDraft(null);
                      playClick?.();
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    className="primary"
                    type="button"
                    disabled={!draft.question_text.trim() || Object.values(draft.options).some((value) => !value.trim())}
                    onClick={() => {
                      const questions = batch.questions.map((item, i) => (i === index ? { ...draft, edited: true } : item));
                      saveBatch({ ...batch, questions });
                      if (restoreEditFocus) restoreEditFocus.current = index;
                      setEditingIndex(null);
                      setDraft(null);
                      playSuccess?.();
                    }}
                  >
                    Save changes
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="public-questions-question-head">
                  <span>QUESTION {index + 1}</span>
                  <button
                    ref={(element) => { if (editButtonRefs?.current) editButtonRefs.current[index] = element; }}
                    type="button"
                    disabled={editingIndex !== null}
                    onClick={() => {
                      setEditingIndex(index);
                      setDraft({ ...question, options: { ...question.options } });
                      playClick?.();
                    }}
                  >
                    <Pencil size={16} aria-hidden="true" /> Edit
                    <span className="public-questions-sr-only"> question {index + 1}</span>
                  </button>
                </div>
                {batch.scope !== 'indicator' && question.indicator_code && (
                  <p className="public-questions-question-indicator">Indicator {question.indicator_code}</p>
                )}
                <strong className="public-questions-question-text">{question.question_text}</strong>
                <ul className="public-questions-options">
                  {Object.entries(question.options).map(([key, value]) => (
                    <li key={key}><span>{key}</span>{value}</li>
                  ))}
                </ul>
                <div className="public-questions-answer">
                  <strong>Answer: {question.correct_answer}</strong>
                  {question.explanation && <p>{question.explanation}</p>}
                </div>
                {question.edited && <p>Edited in this browser. Review the answer and wording before use.</p>}
                {(question.validation_issues?.length > 0 || question.validation_warnings?.length > 0) && (
                  <details>
                    <summary>{question.edited ? 'Review notes from original question' : 'Review notes'}</summary>
                    <ul>
                      {[...(question.validation_issues || []), ...(question.validation_warnings || [])].map((note, i) => (
                        <li key={i}>{note}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
          </li>
        ))}
      </ol>

      {nextIndicator && editingIndex === null && (
        <div className="public-questions-next-indicator-card">
          <span className="public-questions-next-kicker">NEXT IN SYLLABUS</span>
          <h3 className="public-questions-next-title">{nextIndicator.code}</h3>
          <p className="public-questions-next-desc">{nextIndicator.description}</p>
          <button type="button" className="primary" onClick={() => prepareNextIndicator(nextIndicator)}>
            Prepare questions for next indicator <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      {editingIndex !== null && (
        <p role="status">Save or cancel your edit before starting another batch.</p>
      )}

      <button
        type="button"
        className="primary"
        disabled={editingIndex !== null}
        onClick={() => moveTo(1)}
      >
        Create another batch
      </button>
    </>
  );
}
