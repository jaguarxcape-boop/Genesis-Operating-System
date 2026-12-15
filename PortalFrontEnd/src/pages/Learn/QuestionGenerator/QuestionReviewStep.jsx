import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle, Archive, ArrowLeft, ChevronDown, ChevronRight, Download, Pencil, Presentation,
} from 'lucide-react';
import {
  cloneSubjectiveParts, isValidSubjectiveQuestion, updateSubjectivePart,
} from './subjectiveQuestionUtils';
import MathContent from '../MathContent';

function SubjectiveQuestionEditor({ question, index, draft, setDraft }) {
  const updatePart = (path, updater) => setDraft((current) => {
    const subQuestions = updateSubjectivePart(current.sub_questions, path, updater);
    return { ...current, sub_questions: subQuestions };
  });

  const renderPart = (part, path, depth) => {
    const id = `${index}-${path.join('-')}`;
    const children = Array.isArray(part.sub_questions) ? part.sub_questions : [];
    return (
      <fieldset key={id} className={`public-questions-subjective-edit-part depth-${depth}`}>
        <legend>({part.label})</legend>
        <label htmlFor={`subjective-prompt-${id}`}>{children.length ? 'Part instructions' : 'Question prompt'}</label>
        <textarea id={`subjective-prompt-${id}`} value={part.prompt_text}
          onChange={(event) => updatePart(path, (item) => ({ ...item, prompt_text: event.target.value }))} />
        {children.length ? (
          <>
            <div className="public-questions-subjective-edit-children">
              {children.map((child, childIndex) => renderPart(child, [...path, childIndex], depth + 1))}
            </div>
          </>
        ) : (
          <>
            <label htmlFor={`subjective-answer-${id}`}>Model answer</label>
            <textarea id={`subjective-answer-${id}`} value={part.model_answer}
              onChange={(event) => updatePart(path, (item) => ({ ...item, model_answer: event.target.value }))} />
            <label>
              <input type="checkbox" checked={Boolean(part.requires_diagram)}
                onChange={(event) => updatePart(path, (item) => ({ ...item, requires_diagram: event.target.checked }))} />
              Requires a diagram
            </label>
            {part.requires_diagram && (
              <>
                <label htmlFor={`subjective-diagram-${id}`}>Diagram description</label>
                <textarea id={`subjective-diagram-${id}`} value={part.diagram_spec || ''}
                  onChange={(event) => updatePart(path, (item) => ({ ...item, diagram_spec: event.target.value }))} />
              </>
            )}
            <h4>Marking guidance</h4>
            {(part.marking_guidance?.steps || []).map((mark, markIndex) => (
              <div key={markIndex} className="public-questions-marking-step-edit">
                <label htmlFor={`subjective-step-${id}-${markIndex}`}>Step {markIndex + 1}</label>
                <textarea id={`subjective-step-${id}-${markIndex}`} value={mark.description}
                  onChange={(event) => updatePart(path, (item) => ({
                    ...item,
                    marking_guidance: { ...item.marking_guidance, steps: item.marking_guidance.steps.map((step, j) => j === markIndex ? { ...step, description: event.target.value } : step) },
                  }))} />
              </div>
            ))}
          </>
        )}
      </fieldset>
    );
  };

  const valid = isValidSubjectiveQuestion(draft, draft.part_layout || 'lettered');
  return (
    <>
      <p><strong>{draft.strand}</strong></p>
      <p className="public-questions-subjective-edit-summary">Marks are left blank so you can assign them after downloading the paper.</p>
      {draft.sub_questions.map((part, partIndex) => renderPart(part, [partIndex], 0))}
      {!valid && (
        <p className="public-questions-field-error" role="status">Check that every question part has an answer and descriptive marking guidance.</p>
      )}
    </>
  );
}

function SubjectivePartDisplay({ part, depth = 0 }) {
  const children = Array.isArray(part.sub_questions) ? part.sub_questions : [];
  return (
    <li>
      <p>{part.prompt_text}</p>
      {part.requires_diagram && part.diagram_spec && <p><em>Diagram: {part.diagram_spec}</em></p>}
      {children.length > 0 ? (
        <ol type="i" className="public-questions-subjective-parts">
          {children.map((child, index) => <SubjectivePartDisplay key={`${child.label}-${index}`} part={child} depth={depth + 1} />)}
        </ol>
      ) : (
        <details>
          <summary>Model answer and marking guidance</summary>
          <p><strong>Model answer:</strong> {part.model_answer}</p>
          <ul>{(part.marking_guidance?.steps || []).map((mark, markIndex) => (
            <li key={markIndex}>{mark.description}</li>
          ))}</ul>
        </details>
      )}
    </li>
  );
}

export default function QuestionReviewStep({
  headingRef,
  batch,
  editingIndex,
  setEditingIndex,
  draft,
  setDraft,
  editTextRef,
  editButtonRefs,
  restoreEditFocusRef,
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
  onGenerateMissing,
  onGenerateRemainder,
  generatingMissing,
  onOpenHistory,
  onReturnToGenerator,
}) {
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsRef = useRef(null);
  const actionsButtonRef = useRef(null);

  useEffect(() => {
    if (!actionsOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!actionsRef.current?.contains(event.target)) setActionsOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setActionsOpen(false);
        actionsButtonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [actionsOpen]);

  const requestedCount = batch.requested_count ?? batch.quantity;
  const remainingCount = Math.max(0, requestedCount - batch.questions.length);
  return (
    <>
      <section className="public-questions-review-toolbar" aria-labelledby="public-questions-review-title">
        <div className="public-questions-review-heading">
          {batch.question_format === 'subjective' && <p className="public-questions-kicker">STEP 4 OF 4</p>}
          <h2 id="public-questions-review-title" ref={headingRef} tabIndex={-1}>{batch.question_format === 'subjective' ? 'Check your test paper' : 'Check your questions'}</h2>
          <p>
            {batch.question_format === 'subjective'
              ? `Questions 1–${batch.questions.length}`
              : batch.questions.length === batch.quantity
              ? `${batch.questions.length} questions`
              : `${batch.questions.length} of ${batch.quantity} questions`}
            {' · '}{batch.indicator.subject}{' · Code '}{batch.indicator.code}
          </p>
        </div>
        <div className="public-questions-review-actions">
          <button type="button" disabled={editingIndex !== null} onClick={onReturnToGenerator}>
            <ArrowLeft size={18} aria-hidden="true" /> Question generator
          </button>
          <div className="public-questions-review-secondary-actions">
            <button
              type="button"
              className="primary"
              disabled={!batch.questions.length || editingIndex !== null}
              onClick={handleOpenProjection}
            >
              <Presentation size={18} aria-hidden="true" /> Show questions
            </button>
            <div className="public-questions-review-menu" ref={actionsRef}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setActionsOpen(false);
              }}>
              <button
                ref={actionsButtonRef}
                type="button"
                aria-expanded={actionsOpen}
                aria-controls="public-questions-review-menu"
                onClick={() => setActionsOpen((open) => !open)}
              >
                More <ChevronDown size={18} aria-hidden="true" />
              </button>
              {actionsOpen && (
                <div id="public-questions-review-menu" className="public-questions-share-actions" aria-label="Question actions">
                  <button
                    type="button"
                    disabled={!batch.questions.length || editingIndex !== null || exporting}
                    onClick={() => { actionsButtonRef.current?.focus(); setActionsOpen(false); exportQuestions(); }}
                  >
                    <Download size={18} aria-hidden="true" />
                    {exporting ? 'Making your Word file...' : 'Download Word file'}
                  </button>
                  <button type="button" onClick={() => { setActionsOpen(false); onOpenHistory(); }}>
                    <Archive size={18} aria-hidden="true" /> Past questions
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        <p className="public-questions-review-guidance" role="note">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{batch.question_format === 'subjective'
            ? 'Read each question and sample answer. Check how marks are given. Then download or show the paper to your class.'
            : 'Read each question. Check the choices and the correct answer. Then download or show them to your class.'}</span>
        </p>
      </section>

      {(batch.warnings?.length > 0 || batch.generation_status === 'partial' || remainingCount > 0) && (
        <section className="public-questions-generation-feedback" aria-label="Generation summary" role="status">
          <div>
            <strong>{batch.generation_status === 'partial' ? 'Some questions are ready' : 'Generation complete'}</strong>
            <p>
              {batch.delivered_count ?? batch.questions.length} of {batch.requested_count ?? batch.quantity} requested questions are included.
              {batch.omitted_count > 0 && ` ${batch.omitted_count} extra question${batch.omitted_count === 1 ? ' was' : 's were'} left out.`}
            </p>
          </div>
          {batch.coverage?.uncovered_indicators?.length > 0 && (
            <div className="public-questions-generation-uncovered">
              <strong>Indicators still needing coverage</strong>
              <ul>
                {batch.coverage.uncovered_indicators.map((item) => (
                  <li key={item.id}>{item.code}{item.description ? ` — ${item.description}` : ''}</li>
                ))}
              </ul>
              {onGenerateMissing && (
                <button type="button" className="primary" disabled={generatingMissing} onClick={onGenerateMissing}>
                  {generatingMissing ? 'Generating missing questions…' : 'Generate questions for uncovered indicators'}
                </button>
              )}
            </div>
          )}
          {remainingCount > 0 && onGenerateRemainder && (
            <button type="button" className="primary" disabled={generatingMissing} onClick={onGenerateRemainder}>
              {generatingMissing ? 'Generating remaining questions…' : `Generate ${remainingCount} more question${remainingCount === 1 ? '' : 's'}`}
            </button>
          )}
        </section>
      )}

      {editingIndex !== null && (
        <p role="status">Save or cancel your edit before exporting or projecting.</p>
      )}

      {exportError && (
        <div className="public-questions-notice public-questions-notice--error" role="alert">
          <AlertCircle size={19} aria-hidden="true" />
          <span>{exportError}</span>
        </div>
      )}

      <ol className="public-questions-results">
        {batch.questions.map((question, index) => (
          <li key={index}>
            {editingIndex === index ? (
              <div className="public-questions-edit">
                <h3>Editing question {index + 1}</h3>
                {batch.question_format === 'subjective' ? (
                  <SubjectiveQuestionEditor question={question} index={index} draft={draft} setDraft={setDraft} />
                ) : (
                <>
                <label htmlFor={`question-text-${index}`}>Question</label>
                <p className="public-questions-math-help">
                  Use $...$ for equations in the question, options, or explanation, for example: {'$3x^{2} + 4x - c = 0$'}.
                </p>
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
                </>
                )}
                <div className="public-questions-actions">
                  <button
                    type="button"
                    onClick={() => {
                      if (restoreEditFocusRef) restoreEditFocusRef.current = index;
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
                    disabled={batch.question_format === 'subjective'
                      ? !isValidSubjectiveQuestion(draft, batch.part_layout || 'lettered')
                      : !draft.question_text.trim() || Object.values(draft.options).some((value) => !value.trim())}
                    onClick={async () => {
                      const questions = batch.questions.map((item, i) => (i === index ? { ...draft, edited: true } : item));
                      await saveBatch({
                        ...batch,
                        questions,
                      });
                      if (restoreEditFocusRef) restoreEditFocusRef.current = index;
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
                      setDraft(batch.question_format === 'subjective'
                        ? { ...question, part_layout: batch.part_layout || 'lettered', sub_questions: cloneSubjectiveParts(question.sub_questions) }
                        : { ...question, options: { ...question.options } });
                      playClick?.();
                    }}
                  >
                    <Pencil size={16} aria-hidden="true" /> Edit
                    <span className="public-questions-sr-only"> question {index + 1}</span>
                  </button>
                </div>
                {batch.scope !== 'indicator' && (question.indicator_codes?.length || question.indicator_code) && (
                  <p className="public-questions-question-indicator">
                    {question.indicator_codes?.length > 1 ? 'Indicators' : 'Indicator'}{' '}
                    {(question.indicator_codes?.length ? question.indicator_codes : [question.indicator_code]).join(', ')}
                  </p>
                )}
                {batch.question_format === 'subjective' ? (
                  <>
                    <strong className="public-questions-question-text">Question {index + 1}: {question.strand}</strong>
                    {question.indicator_codes?.length > 1 && <p className="public-questions-question-indicator">Indicators {question.indicator_codes.join(', ')}</p>}
                    <ol className="public-questions-subjective-parts" type="a">
                      {question.sub_questions.map((part, partIndex) => <SubjectivePartDisplay key={`${part.label}-${partIndex}`} part={part} />)}
                    </ol>
                  </>
                ) : (
                  <>
                    <strong className="public-questions-question-text">
                      <MathContent>{question.question_text}</MathContent>
                    </strong>
                    <ul className="public-questions-options">
                      {Object.entries(question.options).map(([key, value]) => (
                        <li key={key}>
                          <span className="public-questions-option-key">{key}</span>
                          <MathContent className="public-questions-option-value">{value}</MathContent>
                        </li>
                      ))}
                    </ul>
                    <div className="public-questions-answer">
                      <strong>Answer: {question.correct_answer}</strong>
                      {question.explanation && <p><MathContent>{question.explanation}</MathContent></p>}
                    </div>
                  </>
                )}
                {question.edited && <p>Edited in this browser. Review the answer and wording before use.</p>}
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
