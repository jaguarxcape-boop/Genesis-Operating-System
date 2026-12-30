import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import CurriculumCodeTooltip from '../CurriculumCodeTooltip';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Download,
  Pencil,
  Play,
  Presentation,
  RotateCcw,
  Square,
} from 'lucide-react';
import {
  cloneSubjectiveParts,
  isValidSubjectiveQuestion,
  updateSubjectivePart,
} from './subjectiveQuestionUtils';
import { getGhanaianDialectLabel, isGhanaianLanguageSubject } from './constants';
import MathContent from '../MathContent';
import QuestionVisual from '../QuestionVisual';
import AIGeneratedNotice from '../AnswerChallenge/AIGeneratedNotice';
import OrientationNextTaskBar from '../TeacherOrientation/OrientationNextTaskBar';
import { readOrientationFromSearchParams } from '../TeacherOrientation/orientationTracker';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Card, CardContent } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../../components/ui/DropdownMenu';
import { fadeSlideUp, playfulStaggerContainer } from '../../../motion/presets';
import { SPRING } from '../../../motion/tokens';
import { cn } from '../../../lib/utils';

function SubjectiveQuestionEditor({ index, draft, setDraft }) {
  const updatePart = (path, updater) =>
    setDraft((current) => {
      const subQuestions = updateSubjectivePart(current.sub_questions, path, updater);
      return { ...current, sub_questions: subQuestions };
    });

  const renderPart = (part, path, depth) => {
    const id = `${index}-${path.join('-')}`;
    const children = Array.isArray(part.sub_questions) ? part.sub_questions : [];
    return (
      <fieldset
        key={id}
        className={cn(
          'space-y-3 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken/50 p-3.5',
          depth > 0 && 'ml-3'
        )}
      >
        <legend className="px-1 font-mono text-xs font-bold text-accent">({part.label})</legend>
        <div className="space-y-1.5">
          <label
            htmlFor={`subjective-prompt-${id}`}
            className="block text-xs font-semibold text-fg-secondary"
          >
            {children.length ? 'Part instructions' : 'Question prompt'}
          </label>
          <Textarea
            id={`subjective-prompt-${id}`}
            value={part.prompt_text}
            onChange={(event) =>
              updatePart(path, (item) => ({ ...item, prompt_text: event.target.value }))
            }
          />
        </div>
        {children.length ? (
          <div className="space-y-3">
            {children.map((child, childIndex) =>
              renderPart(child, [...path, childIndex], depth + 1)
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor={`subjective-answer-${id}`}
                className="block text-xs font-semibold text-fg-secondary"
              >
                Model answer
              </label>
              <Textarea
                id={`subjective-answer-${id}`}
                value={part.model_answer}
                onChange={(event) =>
                  updatePart(path, (item) => ({ ...item, model_answer: event.target.value }))
                }
              />
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-fg-secondary">
              <input
                type="checkbox"
                checked={Boolean(part.requires_diagram)}
                onChange={(event) =>
                  updatePart(path, (item) => ({ ...item, requires_diagram: event.target.checked }))
                }
                className="accent-[var(--accent-primary)]"
              />
              <span>Requires a diagram</span>
            </label>

            {part.requires_diagram && (
              <div className="space-y-1.5">
                <label
                  htmlFor={`subjective-diagram-${id}`}
                  className="block text-xs font-semibold text-fg-secondary"
                >
                  Diagram description
                </label>
                <Textarea
                  id={`subjective-diagram-${id}`}
                  value={part.diagram_spec || ''}
                  onChange={(event) =>
                    updatePart(path, (item) => ({ ...item, diagram_spec: event.target.value }))
                  }
                />
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-fg-muted">
                Marking guidance
              </h4>
              {(part.marking_guidance?.steps || []).map((mark, markIndex) => (
                <div key={markIndex} className="space-y-1">
                  <label
                    htmlFor={`subjective-step-${id}-${markIndex}`}
                    className="block text-xs font-medium text-fg-muted"
                  >
                    Step {markIndex + 1}
                  </label>
                  <Textarea
                    id={`subjective-step-${id}-${markIndex}`}
                    value={mark.description}
                    onChange={(event) =>
                      updatePart(path, (item) => ({
                        ...item,
                        marking_guidance: {
                          ...item.marking_guidance,
                          steps: item.marking_guidance.steps.map((s, j) =>
                            j === markIndex ? { ...s, description: event.target.value } : s
                          ),
                        },
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </fieldset>
    );
  };

  const valid = isValidSubjectiveQuestion(draft, draft.part_layout || 'lettered');
  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-fg-primary">{draft.strand}</p>
      <p className="text-xs text-fg-muted">
        Marks are left blank so you can assign them after downloading the paper.
      </p>
      {draft.sub_questions.map((part, partIndex) => renderPart(part, [partIndex], 0))}
      {!valid && (
        <p className="text-xs font-medium text-danger" role="status">
          Check that every question part has an answer and descriptive marking guidance.
        </p>
      )}
    </div>
  );
}

function SubjectivePartDisplay({ part, depth = 0 }) {
  const children = Array.isArray(part.sub_questions) ? part.sub_questions : [];
  return (
    <li className="space-y-1.5">
      <p className="text-sm text-fg-primary">{part.prompt_text}</p>
      {part.requires_diagram && part.diagram_spec && (
        <p className="text-xs italic text-fg-muted">Diagram: {part.diagram_spec}</p>
      )}
      {children.length > 0 ? (
        <ol type="i" className="ml-5 list-[lower-roman] space-y-2">
          {children.map((child, index) => (
            <SubjectivePartDisplay key={`${child.label}-${index}`} part={child} depth={depth + 1} />
          ))}
        </ol>
      ) : (
        <details className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken/60 p-3 text-xs text-fg-secondary">
          <summary className="cursor-pointer font-semibold text-accent">
            Model answer and marking guidance
          </summary>
          <p className="mt-2">
            <strong className="text-fg-primary">Model answer:</strong> {part.model_answer}
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            {(part.marking_guidance?.steps || []).map((mark, markIndex) => (
              <li key={markIndex}>{mark.description}</li>
            ))}
          </ul>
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
  streamState = 'idle',
  streamThinkingLabel = '',
  streamRequestedCount = 0,
  streamError = '',
  hasStreamed = false,
  frontierRef = null,
  onStopStreaming = null,
  onContinueStreaming = null,
  onRetryStreaming = null,
}) {
  const [searchParams] = useSearchParams();
  const { isFromOrientation, orientationStep } = readOrientationFromSearchParams(
    searchParams,
    'assessment',
  );
  const arrivedCount = batch.questions.length;
  const isStreaming = streamState === 'thinking' || streamState === 'streaming';
  const requestedCount = Math.max(
    streamRequestedCount || 0,
    batch.requested_count ?? batch.quantity ?? arrivedCount,
  );
  const remainingCount = Math.max(0, requestedCount - arrivedCount);
  const showRecoveryBar = !isStreaming && (streamState === 'stopped' || streamState === 'error') && (
    arrivedCount === 0 || remainingCount > 0 || Boolean(streamError)
  );
  const frontierStatusLabel = streamThinkingLabel
    || `Generating & verifying question ${Math.min(arrivedCount + 1, requestedCount || arrivedCount + 1)} of ${requestedCount || arrivedCount + 1}…`;
  const progressPct = requestedCount > 0
    ? Math.min(100, Math.round((arrivedCount / requestedCount) * 100))
    : 0;
  const needsLanguageReview = Boolean(
    batch.language_review_required
      || isGhanaianLanguageSubject(batch.subject || batch.indicator?.subject)
  );
  const dialectLabel = getGhanaianDialectLabel(batch.language_dialect);

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="space-y-6"
    >
      {/* Toolbar */}
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="question-review-toolbar">
            <div className="space-y-1">
              {batch.question_format === 'subjective' && (
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-accent">
                  STEP 4 OF 4
                </p>
              )}
              <h2
                id="public-questions-review-title"
                ref={headingRef}
                tabIndex={-1}
                className="font-display text-xl font-bold tracking-tight text-fg-primary focus:outline-none sm:text-2xl"
              >
                {batch.question_format === 'subjective'
                  ? 'Check your test paper'
                  : 'Check your questions'}
              </h2>
              <p className="text-sm text-fg-muted">
                {isStreaming
                  ? `Generating ${arrivedCount} of ${requestedCount} questions`
                  : batch.question_format === 'subjective'
                  ? `Questions 1–${arrivedCount}`
                  : arrivedCount === requestedCount
                  ? `${arrivedCount} questions`
                  : `${arrivedCount} of ${requestedCount} questions`}
                {batch.indicator?.subject ? ` · ${batch.indicator.subject}` : batch.subject ? ` · ${batch.subject}` : ''}
                {batch.indicator?.code && (
                  <>
                    {' · Code '}
                    <CurriculumCodeTooltip code={batch.indicator.code} />
                  </>
                )}
              </p>
            </div>

            <div className="question-review-actions">
              {isStreaming && onStopStreaming && (
                <button
                  type="button"
                  onClick={onStopStreaming}
                  className="question-stream-stop-btn"
                  aria-label="Stop generating questions"
                >
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Stop</span>
                  <span className="question-stream-count-pill">
                    {arrivedCount} / {requestedCount}
                  </span>
                </button>
              )}

              <Button
                variant="secondary"
                size="sm"
                disabled={editingIndex !== null || isStreaming}
                onClick={onReturnToGenerator}
                className="question-review-action"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Question generator</span>
              </Button>

              <span className="question-review-radiant-control">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!batch.questions.length || editingIndex !== null}
                  onClick={handleOpenProjection}
                  className="question-review-action"
                >
                  <Presentation className="h-4 w-4" aria-hidden="true" />
                  <span>Show questions</span>
                </Button>
              </span>

              <span className="question-review-radiant-control">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="question-review-action">
                      <span>More</span>
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      disabled={!batch.questions.length || editingIndex !== null || exporting}
                      onSelect={() => exportQuestions()}
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>{exporting ? 'Making your Word file...' : 'Download Word file'}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => onOpenHistory()}>
                      <Archive className="h-4 w-4" aria-hidden="true" />
                      <span>Past questions</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </span>
            </div>
          </div>

          <AIGeneratedNotice variant="teacher" banner />
          {needsLanguageReview && (
            <p
              role="note"
              className="flex items-start gap-2 rounded-[var(--radius-md)] border border-warning/35 bg-warning-soft px-3.5 py-2.5 text-xs text-fg-secondary"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
              <span>
                <strong className="font-semibold text-fg-primary">
                  Ghanaian language review required
                  {dialectLabel ? ` (${dialectLabel})` : ''}:
                </strong>{' '}
                Check dialect consistency, natural wording, and Bureau of Ghana Languages (BGL)
                Unicode letters (ɛ, ɔ, ɖ, ƒ, ɣ, ŋ, ʋ) before sharing these questions with learners.
              </span>
            </p>
          )}
          <p
            role="note"
            className="flex items-start gap-2 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken/70 px-3.5 py-2.5 text-xs text-fg-secondary"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <span>
              {batch.question_format === 'subjective'
                ? 'Read each question and sample answer. Check how marks are given. Then download or show the paper to your class.'
                : 'Read each question. Check the choices and the correct answer. Then download or show them to your class.'}
            </span>
          </p>
        </CardContent>
      </Card>

      {!isStreaming && !showRecoveryBar && (batch.warnings?.length > 0 || batch.generation_status === 'partial' || remainingCount > 0) && (
        <section
          aria-label="Generation summary"
          role="status"
          className="space-y-3 rounded-[var(--radius-lg)] border border-warning/30 bg-warning-soft p-4 text-sm"
        >
          <div>
            <strong className="font-semibold text-fg-primary">
              {batch.generation_status === 'partial'
                ? 'Some questions are ready'
                : 'Generation complete'}
            </strong>
            <p className="text-xs text-fg-secondary">
              {batch.delivered_count ?? batch.questions.length} of{' '}
              {batch.requested_count ?? batch.quantity} requested questions are included.
              {batch.omitted_count > 0 &&
                ` ${batch.omitted_count} extra question${
                  batch.omitted_count === 1 ? ' was' : 's were'
                } left out.`}
            </p>
          </div>
          {batch.coverage?.uncovered_indicators?.length > 0 && (
            <div className="space-y-2">
              <strong className="text-xs font-semibold text-fg-primary">
                Indicators still needing coverage
              </strong>
              <ul className="list-disc space-y-1 pl-4 text-xs text-fg-secondary">
                {batch.coverage.uncovered_indicators.map((item) => (
                  <li key={item.id}>
                    {item.code}
                    {item.description ? ` — ${item.description}` : ''}
                  </li>
                ))}
              </ul>
              {onGenerateMissing && (
                <Button
                  size="sm"
                  disabled={generatingMissing}
                  onClick={onGenerateMissing}
                >
                  {generatingMissing
                    ? 'Generating missing questions…'
                    : 'Generate questions for uncovered indicators'}
                </Button>
              )}
            </div>
          )}
          {remainingCount > 0 && onGenerateRemainder && (
            <Button
              size="sm"
              disabled={generatingMissing}
              onClick={onGenerateRemainder}
            >
              {generatingMissing
                ? 'Generating remaining questions…'
                : `Generate ${remainingCount} more question${remainingCount === 1 ? '' : 's'}`}
            </Button>
          )}
        </section>
      )}

      {editingIndex !== null && (
        <p role="status" className="text-xs font-medium text-warning">
          Save or cancel your edit before exporting or projecting.
        </p>
      )}

      {exportError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-[var(--radius-md)] border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{exportError}</span>
        </div>
      )}

      {/* Question List */}
      <motion.ol
        className="space-y-4"
        variants={isStreaming || hasStreamed ? undefined : playfulStaggerContainer}
        initial={isStreaming || hasStreamed ? false : 'initial'}
        animate={isStreaming || hasStreamed ? undefined : 'animate'}
      >
        {batch.questions.map((question, index) => (
          <motion.li
            key={index}
            {...(isStreaming || hasStreamed
              ? {
                initial: { opacity: 0, y: 14, scale: 0.985 },
                animate: { opacity: 1, y: 0, scale: 1 },
                transition: { ...SPRING.bouncy, duration: 0.28 },
              }
              : index < 2
              ? {
                initial: { opacity: 0, y: 22, scale: 0.97 },
                animate: { opacity: 1, y: 0, scale: 1 },
                transition: { ...SPRING.bouncy, delay: index * 0.06 },
              }
              : {
                initial: { opacity: 0, y: 22, scale: 0.97 },
                whileInView: { opacity: 1, y: 0, scale: 1 },
                viewport: { once: true, amount: 0.12 },
                transition: { ...SPRING.bouncy, delay: 0.03 },
              })}
          >
            <Card>
              <CardContent className="p-5">
                {editingIndex === index ? (
                  <div className="space-y-4">
                    <h3 className="font-display text-base font-semibold text-fg-primary">
                      Editing question {index + 1}
                    </h3>
                    {batch.question_format === 'subjective' ? (
                      <SubjectiveQuestionEditor
                        index={index}
                        draft={draft}
                        setDraft={setDraft}
                      />
                    ) : (
                      <div className="space-y-3">
                        <div className="space-y-1.5">
                          <label
                            htmlFor={`question-text-${index}`}
                            className="block text-xs font-semibold text-fg-secondary"
                          >
                            Question
                          </label>
                          <p className="text-xs text-fg-muted">
                            Use $...$ for equations in the question, options, or explanation, for
                            example: {'$3x^{2} + 4x - c = 0$'}.
                          </p>
                          <Textarea
                            ref={editTextRef}
                            id={`question-text-${index}`}
                            value={draft.question_text}
                            onChange={(event) =>
                              setDraft({ ...draft, question_text: event.target.value })
                            }
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {Object.keys(question.options).map((key) => (
                            <div key={key} className="space-y-1">
                              <label
                                htmlFor={`question-option-${index}-${key}`}
                                className="block text-xs font-semibold text-fg-secondary"
                              >
                                Option {key}
                              </label>
                              <Input
                                id={`question-option-${index}-${key}`}
                                value={draft.options[key]}
                                onChange={(event) =>
                                  setDraft({
                                    ...draft,
                                    options: { ...draft.options, [key]: event.target.value },
                                  })
                                }
                              />
                            </div>
                          ))}
                        </div>

                        <div className="max-w-xs space-y-1.5">
                          <label
                            htmlFor={`question-answer-${index}`}
                            className="block text-xs font-semibold text-fg-secondary"
                          >
                            Correct answer
                          </label>
                          <select
                            id={`question-answer-${index}`}
                            value={draft.correct_answer}
                            onChange={(event) =>
                              setDraft({ ...draft, correct_answer: event.target.value })
                            }
                            className="flex min-h-10 w-full rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 py-2 text-sm text-fg-primary focus-visible:border-accent focus-visible:outline-none"
                          >
                            {Object.keys(question.options).map((key) => (
                              <option key={key} value={key}>
                                {key}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor={`question-explanation-${index}`}
                            className="block text-xs font-semibold text-fg-secondary"
                          >
                            Explanation
                          </label>
                          <Textarea
                            id={`question-explanation-${index}`}
                            value={draft.explanation}
                            onChange={(event) =>
                              setDraft({ ...draft, explanation: event.target.value })
                            }
                          />
                        </div>

                        {(!draft.question_text.trim() ||
                          Object.values(draft.options).some((value) => !value.trim())) && (
                          <p className="text-xs font-medium text-danger" role="status">
                            A question and all four options are required.
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap justify-end gap-2 pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (restoreEditFocusRef) restoreEditFocusRef.current = index;
                          setEditingIndex(null);
                          setDraft(null);
                          playClick?.();
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={
                          batch.question_format === 'subjective'
                            ? !isValidSubjectiveQuestion(draft, batch.part_layout || 'lettered')
                            : !draft.question_text.trim() ||
                              Object.values(draft.options).some((value) => !value.trim())
                        }
                        onClick={async () => {
                          const questions = batch.questions.map((item, i) =>
                            i === index ? { ...draft, edited: true } : item
                          );
                          await saveBatch({ ...batch, questions });
                          if (restoreEditFocusRef) restoreEditFocusRef.current = index;
                          setEditingIndex(null);
                          setDraft(null);
                          playSuccess?.();
                        }}
                      >
                        Save changes
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="accent">QUESTION {index + 1}</Badge>
                      <Button
                        ref={(element) => {
                          if (editButtonRefs?.current) editButtonRefs.current[index] = element;
                        }}
                        variant="ghost"
                        size="sm"
                        disabled={editingIndex !== null}
                        onClick={() => {
                          setEditingIndex(index);
                          setDraft(
                            batch.question_format === 'subjective'
                              ? {
                                  ...question,
                                  part_layout: batch.part_layout || 'lettered',
                                  sub_questions: cloneSubjectiveParts(question.sub_questions),
                                }
                              : { ...question, options: { ...question.options } }
                          );
                          playClick?.();
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit</span>
                        <span className="sr-only"> question {index + 1}</span>
                      </Button>
                    </div>

                    {batch.scope !== 'indicator' &&
                      (question.indicator_codes?.length || question.indicator_code) && (
                        <p className="font-mono text-xs text-fg-muted">
                          {question.indicator_codes?.length > 1 ? 'Indicators' : 'Indicator'}{' '}
                          {(question.indicator_codes?.length
                            ? question.indicator_codes
                            : [question.indicator_code]
                          ).join(', ')}
                        </p>
                      )}

                    {batch.scope === 'uploaded_material' && question.source_reference && (
                      <p className="font-mono text-xs text-fg-muted">
                        Source: {question.source_reference}
                      </p>
                    )}

                    {Array.isArray(question.language_warnings) && question.language_warnings.length > 0 && (
                      <div
                        role="note"
                        className="flex items-start gap-2 rounded-[var(--radius-md)] border border-warning/35 bg-warning-soft px-3 py-2 text-xs text-fg-secondary"
                      >
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
                        <ul className="space-y-0.5">
                          {question.language_warnings.map((warningText, warningIndex) => (
                            <li key={warningIndex}>{warningText}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {batch.question_format === 'subjective' ? (
                      <div className="space-y-2">
                        <strong className="block text-base font-semibold text-fg-primary">
                          Question {index + 1}: {question.strand}
                        </strong>
                        {question.indicator_codes?.length > 1 && (
                          <p className="font-mono text-xs text-fg-muted">
                            Indicators {question.indicator_codes.join(', ')}
                          </p>
                        )}
                        <ol className="ml-5 list-[lower-alpha] space-y-2" type="a">
                          {question.sub_questions.map((part, partIndex) => (
                            <SubjectivePartDisplay key={`${part.label}-${partIndex}`} part={part} />
                          ))}
                        </ol>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="text-base font-medium leading-relaxed text-fg-primary">
                          <MathContent>{question.question_text}</MathContent>
                        </div>
                        {question.visual && <QuestionVisual visual={question.visual} />}

                        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {Object.entries(question.options).map(([key, value]) => {
                            const isCorrect = key === question.correct_answer;
                            return (
                              <li
                                key={key}
                                className={cn(
                                  'flex items-start gap-2.5 rounded-[var(--radius-md)] border px-3 py-2 text-sm',
                                  isCorrect
                                    ? 'border-success/35 bg-success-soft text-fg-primary'
                                    : 'border-border-subtle bg-surface-sunken/50 text-fg-secondary'
                                )}
                              >
                                <span
                                  className={cn(
                                    'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                                    isCorrect
                                      ? 'bg-success text-white'
                                      : 'bg-surface-raised text-fg-muted'
                                  )}
                                >
                                  {key}
                                </span>
                                <MathContent className="min-w-0 flex-1">{value}</MathContent>
                              </li>
                            );
                          })}
                        </ul>

                        <div className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken/60 p-3 text-xs leading-relaxed text-fg-secondary">
                          <strong className="font-semibold text-success">
                            Answer: {question.correct_answer}
                          </strong>
                          {question.explanation && (
                            <p className="mt-1">
                              <MathContent>{question.explanation}</MathContent>
                            </p>
                          )}
                          {question.answer_visual && (
                            <div className="mt-2.5">
                              <QuestionVisual visual={question.answer_visual} />
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {question.edited && (
                      <p className="text-xs italic text-fg-muted">
                        Edited in this browser. Review the answer and wording before use.
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.li>
        ))}
      </motion.ol>

      {isStreaming && (
        <section
          ref={frontierRef}
          className="question-stream-frontier"
          aria-live="polite"
          aria-busy="true"
          aria-label="Live question generation status"
        >
          <div className="question-stream-frontier__header">
            <div className="question-stream-frontier__status">
              <span className="question-stream-live-dot" aria-hidden="true" />
              <div className="min-w-0">
                <p className="question-stream-frontier__label">{frontierStatusLabel}</p>
                <p className="question-stream-frontier__sub">
                  Verified questions appear here automatically as they are checked.
                </p>
              </div>
            </div>

            <div className="question-stream-frontier__actions">
              <span className="question-stream-count-pill" aria-label={`${arrivedCount} of ${requestedCount} questions ready`}>
                {arrivedCount} / {requestedCount}
              </span>
              {onStopStreaming && (
                <button
                  type="button"
                  onClick={onStopStreaming}
                  className="question-stream-stop-btn"
                  aria-label="Stop generating remaining questions"
                >
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Stop</span>
                </button>
              )}
            </div>
          </div>

          <div
            className="question-stream-progress-track"
            role="progressbar"
            aria-valuenow={arrivedCount}
            aria-valuemin={0}
            aria-valuemax={requestedCount || 1}
            aria-label="Question generation progress"
          >
            <div
              className="question-stream-progress-fill"
              style={{ width: `${Math.max(progressPct, 8)}%` }}
            />
          </div>

          <div className="question-stream-skeleton" aria-hidden="true">
            <div className="question-stream-skeleton-line is-short" />
            <div className="question-stream-skeleton-line is-wide" />
            <div className="question-stream-skeleton-line is-medium" />
            <div className="question-stream-skeleton-grid">
              <div className="question-stream-skeleton-opt" />
              <div className="question-stream-skeleton-opt" />
              <div className="question-stream-skeleton-opt" />
              <div className="question-stream-skeleton-opt" />
            </div>
          </div>
        </section>
      )}

      {showRecoveryBar && (
        <section
          className={cn(
            'question-stream-recovery',
            streamState === 'error' && 'is-error',
          )}
          role={streamState === 'error' ? 'alert' : 'status'}
        >
          <div className="question-stream-recovery__copy">
            <AlertCircle
              className={cn(
                'mt-0.5 h-5 w-5 shrink-0',
                streamState === 'error' ? 'text-danger' : 'text-accent',
              )}
              aria-hidden="true"
            />
            <div className="min-w-0 space-y-0.5">
              <strong className="block text-sm font-semibold text-fg-primary">
                {arrivedCount > 0 && remainingCount > 0
                  ? `Stopped at ${arrivedCount} of ${requestedCount} questions`
                  : streamState === 'error'
                  ? 'Could not finish generating questions'
                  : 'Generation stopped before any questions arrived'}
              </strong>
              <p className="text-xs text-fg-secondary">
                {streamError
                  || (arrivedCount > 0 && remainingCount > 0
                    ? `Your ${arrivedCount} verified question${arrivedCount === 1 ? ' is' : 's are'} saved and ready to edit, project, or download.`
                    : 'Try again to stream fresh curriculum-aligned questions.')}
              </p>
            </div>
          </div>

          <div className="question-stream-recovery__actions">
            {arrivedCount > 0 && remainingCount > 0 && onContinueStreaming && (
              <Button
                variant="primary"
                size="sm"
                className="min-h-[44px]"
                onClick={onContinueStreaming}
                disabled={generatingMissing}
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>Continue remaining ({remainingCount})</span>
              </Button>
            )}
            {(arrivedCount === 0 || (streamState === 'error' && remainingCount === 0)) && onRetryStreaming && (
              <Button
                variant="primary"
                size="sm"
                className="min-h-[44px]"
                onClick={onRetryStreaming}
                disabled={generatingMissing}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Retry</span>
              </Button>
            )}
          </div>
        </section>
      )}

      {isFromOrientation ? (
        <OrientationNextTaskBar
          stepId={orientationStep || 'assessment'}
          artifactRef={batch?.generation_id ? String(batch.generation_id) : ''}
          isGenerating={isStreaming}
          isReady={!isStreaming && arrivedCount > 0}
        />
      ) : (
        nextIndicator && editingIndex === null && !isStreaming && (
          <Card className="border-[var(--accent-primary-border)] bg-accent-soft/40">
            <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-accent">
                  NEXT IN SYLLABUS
                </span>
                <h3 className="font-display text-base font-bold text-fg-primary">
                  {nextIndicator.code}
                </h3>
                <p className="text-sm text-fg-secondary">{nextIndicator.description}</p>
              </div>
              <Button onClick={() => prepareNextIndicator(nextIndicator)} className="shrink-0">
                <span>Prepare questions for next indicator</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </CardContent>
          </Card>
        )
      )}

      {editingIndex !== null && (
        <p role="status" className="text-xs font-medium text-warning">
          Save or cancel your edit before starting another batch.
        </p>
      )}

      <div className="flex justify-start">
        <Button
          variant={isFromOrientation || Boolean(nextIndicator) ? 'secondary' : 'primary'}
          disabled={editingIndex !== null}
          onClick={() => moveTo(1)}
        >
          Create another batch
        </Button>
      </div>
    </motion.div>
  );
}
