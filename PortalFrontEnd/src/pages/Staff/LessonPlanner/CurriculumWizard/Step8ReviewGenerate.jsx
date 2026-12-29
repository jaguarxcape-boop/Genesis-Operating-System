import { useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { getSourceMaterialTypes } from './sourceMaterialTypes';
import NetlifyErrorBar from '../components/NetlifyErrorBar';
import { getScrollBehavior } from '../../../../utils/scrollUtils';

const MAX_TEACHER_SOURCE_CONTENT_LENGTH = 100_000;

function ReviewFieldRemediation({
  error,
  onApplySuggestedFix,
  onRemediateReviewError,
}) {
  if (!error) return null;
  const fix = error.suggestedFix;
  const hasWordingDiff = fix?.kind === 'replace_performance_indicator' && Boolean(fix.previewAfter);

  return (
    <div className="review-field-remediation" role="alert" aria-live="polite">
      <div className="review-field-error-header">
        <AlertCircle size={16} aria-hidden="true" />
        <span>{error.message}</span>
      </div>

      {fix && onApplySuggestedFix && (
        <div className="review-suggested-fix-box">
          <div className="review-suggested-fix-eyebrow">
            <Sparkles size={14} aria-hidden="true" />
            <span>Suggested one-tap fix</span>
          </div>

          {hasWordingDiff && (
            <div className="review-suggested-fix-diff">
              {fix.previewBefore && (
                <div className="review-suggested-fix-before">
                  <span className="review-diff-tag">Current</span>
                  <del>{fix.previewBefore}</del>
                </div>
              )}
              <div className="review-suggested-fix-after">
                <span className="review-diff-tag">Suggested</span>
                <strong>{fix.previewAfter}</strong>
              </div>
            </div>
          )}

          <div className="review-suggested-fix-actions">
            <button
              type="button"
              className="review-tap-fix-btn"
              onClick={() => onApplySuggestedFix(fix)}
            >
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>{fix.label || 'Approve & apply fix'}</span>
            </button>
          </div>
        </div>
      )}

      <div className="review-remediation-actions">
        <button
          type="button"
          className={fix ? 'review-manual-remediate-btn' : 'review-primary-remediate-btn'}
          onClick={() => onRemediateReviewError?.(error)}
        >
          <Wrench size={15} aria-hidden="true" />
          <span>{fix ? `${error.actionLabel} manually` : error.actionLabel}</span>
          <ArrowRight size={15} aria-hidden="true" />
        </button>

        {error.secondaryAction && (
          <button
            type="button"
            className="review-manual-remediate-btn"
            onClick={() => onRemediateReviewError?.({
              ...error,
              sourceField: error.secondaryAction.sourceField,
              step: error.secondaryAction.step,
              actionLabel: error.secondaryAction.actionLabel,
              requestId: `${Date.now()}-secondary`,
            })}
          >
            <span>{error.secondaryAction.actionLabel}</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export default function Step8ReviewGenerate({
  isLearnerNotes,
  selectedLevel,
  selectedSubject,
  selectedLanguageVariant = '',
  docType,
  term,
  weekNumber,
  dateRangeStart,
  dateRangeEnd,
  currentStrand,
  currentSubStrand,
  selectedIndicators,
  requiresPerformanceIndicators,
  targetPerformanceIndicator,
  performanceIndicatorEntries = null,
  coverageOutcomes,
  coverageExemplars,
  isIndicatorBasedLesson,
  isExemplarCoveragePlan,
  durationMinutes,
  lessonCountMode,
  teachingDays,
  requestedLessonCount,
  classSize,
  teacherNotes,
  setTeacherNotes,
  teacherSourceMaterial,
  updateTeacherSourceMaterial,
  studyNotesSourceChoice,
  setStudyNotesSourceChoice,
  renderStudyNotesSourceUpload,
  hasStudyNotesUploadedContent,
  poetrySourceContext,
  isSourceMaterialValid,
  goToStep,
  handleSubmit,
  isGenerating,
  rateLimitBlocked,
  performanceIndicatorRateLimited,
  generationProgress,
  activeReviewError = null,
  appliedFixBanner = null,
  onDismissAppliedFixBanner,
  onApplySuggestedFix,
  onRemediateReviewError,
}) {
  const containerRef = useRef(null);
  const lastScrolledErrorRef = useRef(null);

  const sourceMaterialTypes = getSourceMaterialTypes(selectedSubject, {
    poetryContext: poetrySourceContext,
  });
  const sourceMaterialValidationMessage =
    poetrySourceContext && teacherSourceMaterial.mode !== 'not_required' &&
    teacherSourceMaterial.type !== 'poem'
      ? 'Choose Poem for a poetry lesson, or leave source material as not required.'
      : 'Add the teacher-provided text or a description, or choose another source option.';

  const errorField = activeReviewError?.sourceField || null;
  const isFieldError = (field) => errorField === field;

  // Scroll the highlighted review card smoothly into view whenever a new field error appears
  useEffect(() => {
    if (!activeReviewError?.sourceField || !activeReviewError?.requestId) return;
    if (lastScrolledErrorRef.current === activeReviewError.requestId) return;
    lastScrolledErrorRef.current = activeReviewError.requestId;
    window.requestAnimationFrame(() => {
      const targetEl = containerRef.current?.querySelector(
        `[data-review-error-field="${activeReviewError.sourceField}"]`,
      );
      targetEl?.scrollIntoView({ behavior: getScrollBehavior(), block: 'center' });
    });
  }, [activeReviewError]);

  const piEntries = Array.isArray(performanceIndicatorEntries) && performanceIndicatorEntries.length > 0
    ? performanceIndicatorEntries
    : targetPerformanceIndicator
      .split('\n')
      .map((item, idx) => ({ code: selectedIndicators[0]?.code || '', itemIndex: idx + 1, text: item.trim() }))
      .filter((entry) => entry.text);

  const isOffendingPiEntry = (entry, flatIndex) => {
    if (!isFieldError('performance_indicators')) return false;
    const targetCode = activeReviewError?.indicatorCode;
    const targetIdx = Number(activeReviewError?.itemIndex || 0);
    if (targetCode && targetIdx > 0) {
      return entry.code === targetCode && entry.itemIndex === targetIdx;
    }
    if (targetIdx > 0) {
      return flatIndex + 1 === targetIdx;
    }
    return false;
  };

  return (
    <div className="wizard-step-container" ref={containerRef}>
      <div className="step-section-heading">
        <h2 className="step-section-title">{isLearnerNotes ? 'Upload materials & generate' : 'Review and generate'}</h2>
        <p className="step-section-desc">
          {isLearnerNotes
            ? 'Let us know if you have source materials to upload, add optional guidance, and generate your study notes.'
            : 'Check the setup below before creating your material.'}
        </p>
      </div>

      {isGenerating && generationProgress && (
        <p className="selector-pacing-note" role="status" aria-live="polite">
          {generationProgress.label}
          {generationProgress.total
            ? ` — ${generationProgress.completed} of ${generationProgress.total} lessons complete.`
            : '...'}
        </p>
      )}

      {appliedFixBanner && !activeReviewError && (
        <div className="review-fix-applied-banner" role="status" aria-live="polite">
          <div className="review-fix-applied-copy">
            <CheckCircle2 size={18} aria-hidden="true" />
            <div>
              <strong>Fix approved and applied</strong>
              <p>{appliedFixBanner}</p>
            </div>
          </div>
          <div className="review-fix-applied-actions">
            {handleSubmit && !isGenerating && !rateLimitBlocked && (
              <button
                type="button"
                className="review-fix-retry-btn"
                onClick={() => {
                  onDismissAppliedFixBanner?.();
                  handleSubmit();
                }}
              >
                <Sparkles size={15} aria-hidden="true" />
                <span>Generate now</span>
              </button>
            )}
          </div>
        </div>
      )}

      <div className="compact-field-card weekly-final-review-card">
        <dl className="weekly-final-review-list">
          {/* 1. Material */}
          <div
            data-review-error-field="material_type"
            className={isFieldError('material_type') ? 'weekly-final-review-item--error' : undefined}
          >
            <dt>
              <span>Material</span>
              {isFieldError('material_type') && (
                <span className="review-field-error-badge">
                  <AlertCircle size={12} aria-hidden="true" />
                  Action needed
                </span>
              )}
            </dt>
            <dd>
              {docType === 'learner_notes' ? 'Study notes' : docType === 'coverage_plan' ? (isExemplarCoveragePlan ? 'Full exemplar coverage' : 'Indicator-based lesson sequence') : 'Weekly lesson plan'}
              {isFieldError('material_type') ? (
                <ReviewFieldRemediation
                  error={activeReviewError}
                  onApplySuggestedFix={onApplySuggestedFix}
                  onRemediateReviewError={onRemediateReviewError}
                />
              ) : null}
            </dd>
          </div>

          {/* 2. Class & Subject */}
          <div
            data-review-error-field="class_subject"
            className={isFieldError('class_subject') ? 'weekly-final-review-item--error' : undefined}
          >
            <dt>
              <span>Class and subject</span>
              {isFieldError('class_subject') && (
                <span className="review-field-error-badge">
                  <AlertCircle size={12} aria-hidden="true" />
                  Action needed
                </span>
              )}
            </dt>
            <dd>
              {selectedLevel}, {selectedSubject}
              {selectedSubject === 'Ghanaian Language' && selectedLanguageVariant
                ? ` (${selectedLanguageVariant})`
                : ''}
              {isFieldError('class_subject') ? (
                <ReviewFieldRemediation
                  error={activeReviewError}
                  onApplySuggestedFix={onApplySuggestedFix}
                  onRemediateReviewError={onRemediateReviewError}
                />
              ) : (
                <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(2)}>
                  Edit class &amp; subject
                </button>
              )}
            </dd>
          </div>

          {/* 3. Curriculum Area */}
          <div
            data-review-error-field="curriculum_area"
            className={isFieldError('curriculum_area') ? 'weekly-final-review-item--error' : undefined}
          >
            <dt>
              <span>Curriculum area</span>
              {isFieldError('curriculum_area') && (
                <span className="review-field-error-badge">
                  <AlertCircle size={12} aria-hidden="true" />
                  Action needed
                </span>
              )}
            </dt>
            <dd>
              {currentStrand?.name || 'No strand selected'}{currentSubStrand ? `, ${currentSubStrand.name}` : ''}
              {isFieldError('curriculum_area') ? (
                <ReviewFieldRemediation
                  error={activeReviewError}
                  onApplySuggestedFix={onApplySuggestedFix}
                  onRemediateReviewError={onRemediateReviewError}
                />
              ) : (
                <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(isLearnerNotes ? 2 : 3)}>
                  Edit topic
                </button>
              )}
            </dd>
          </div>

          {/* 4. NaCCA Indicators */}
          <div
            data-review-error-field="nacca_indicators"
            className={`weekly-final-review-indicators${isFieldError('nacca_indicators') ? ' weekly-final-review-item--error' : ''}`}
          >
            <dt>
              <span>NaCCA indicators</span>
              {isFieldError('nacca_indicators') && (
                <span className="review-field-error-badge">
                  <AlertCircle size={12} aria-hidden="true" />
                  Action needed
                </span>
              )}
            </dt>
            <dd>
              {selectedIndicators.length ? (
                <details className="weekly-review-disclosure" open={isFieldError('nacca_indicators') || undefined}>
                  <summary>{selectedIndicators.length} selected · View descriptions</summary>
                  <ul>
                    {selectedIndicators.map((indicator) => {
                      const isOffendingCode = isFieldError('nacca_indicators') && activeReviewError?.indicatorCode === indicator.code;
                      return (
                        <li
                          key={indicator.code}
                          className={isOffendingCode ? 'weekly-final-review-offending-item' : undefined}
                        >
                          <strong>{indicator.code}:</strong> {indicator.description}
                        </li>
                      );
                    })}
                  </ul>
                </details>
              ) : 'No indicators selected'}
              {isFieldError('nacca_indicators') ? (
                <ReviewFieldRemediation
                  error={activeReviewError}
                  onApplySuggestedFix={onApplySuggestedFix}
                  onRemediateReviewError={onRemediateReviewError}
                />
              ) : (
                <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(4)}>
                  Edit indicators
                </button>
              )}
            </dd>
          </div>

          {/* 5. Performance Indicators */}
          {(requiresPerformanceIndicators || Boolean(targetPerformanceIndicator.trim()) || isFieldError('performance_indicators')) && (
            <div
              data-review-error-field="performance_indicators"
              className={`weekly-final-review-indicators${isFieldError('performance_indicators') ? ' weekly-final-review-item--error' : ''}`}
            >
              <dt>
                <span>Performance indicators</span>
                {isFieldError('performance_indicators') && (
                  <span className="review-field-error-badge">
                    <AlertCircle size={12} aria-hidden="true" />
                    Action needed
                  </span>
                )}
              </dt>
              <dd>
                {coverageOutcomes ? (
                  <>
                    <p>Shared outcome: {targetPerformanceIndicator}</p>
                    <details className="weekly-review-disclosure" open={isFieldError('performance_indicators') || undefined}>
                      <summary>View outcomes for each lesson</summary>
                      <ul>{coverageOutcomes.map((item, index) => (
                        <li key={index}><strong>Lesson {index + 1}: {coverageExemplars[index]}</strong> — {item}</li>
                      ))}</ul>
                    </details>
                  </>
                ) : piEntries.length > 0 ? (
                  <ul>
                    {piEntries.map((entry, index) => {
                      const offending = isOffendingPiEntry(entry, index);
                      return (
                        <li
                          key={`${entry.code}-${entry.itemIndex}-${index}`}
                          className={offending ? 'weekly-final-review-offending-item' : undefined}
                        >
                          <span>{entry.text}</span>
                          {offending && (
                            <span className="weekly-final-review-offending-tag">Needs fix</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="weekly-final-review-detail">No performance indicators added yet.</p>
                )}
                {isFieldError('performance_indicators') ? (
                  <ReviewFieldRemediation
                    error={activeReviewError}
                    onApplySuggestedFix={onApplySuggestedFix}
                    onRemediateReviewError={onRemediateReviewError}
                  />
                ) : (
                  <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(4)}>
                    Edit performance indicators
                  </button>
                )}
              </dd>
            </div>
          )}

          {/* 6. Teaching Time */}
          {!isLearnerNotes && (
            <div
              data-review-error-field="teaching_time"
              className={isFieldError('teaching_time') ? 'weekly-final-review-item--error' : undefined}
            >
              <dt>
                <span>Teaching time</span>
                {isFieldError('teaching_time') && (
                  <span className="review-field-error-badge">
                    <AlertCircle size={12} aria-hidden="true" />
                    Action needed
                  </span>
                )}
              </dt>
              <dd>
                <span>{durationMinutes} minutes per lesson</span>
                {' · '}
                <span className="weekly-final-review-detail">
                  {docType === 'coverage_plan'
                    ? isIndicatorBasedLesson
                      ? 'AI chooses 1-5 lessons based on performance-indicator workload'
                      : `${coverageExemplars.length} lessons, one per official exemplar`
                    : lessonCountMode === 'ai_decide'
                      ? (teachingDays.length ? `${teachingDays.length} ${teachingDays.length === 1 ? 'lesson' : 'lessons'}` : 'AI chooses 1-5 lessons')
                      : `${requestedLessonCount} ${Number(requestedLessonCount) === 1 ? 'lesson' : 'lessons'}`}
                  {docType !== 'coverage_plan' && teachingDays.length ? `, ${teachingDays.join(', ')}` : ''}
                </span>
                {isFieldError('teaching_time') ? (
                  <ReviewFieldRemediation
                    error={activeReviewError}
                    onApplySuggestedFix={onApplySuggestedFix}
                    onRemediateReviewError={onRemediateReviewError}
                  />
                ) : (
                  <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(5)}>
                    Edit teaching time
                  </button>
                )}
              </dd>
            </div>
          )}

          {/* 7. Number of Learners & Guidance */}
          {!isLearnerNotes && (
            <div
              data-review-error-field="class_details"
              className={isFieldError('class_details') ? 'weekly-final-review-item--error' : undefined}
            >
              <dt>
                <span>{activeReviewError?.focusSubfield === 'teacher_notes' && isFieldError('class_details') ? 'Class details & guidance' : 'Number of learners'}</span>
                {isFieldError('class_details') && (
                  <span className="review-field-error-badge">
                    <AlertCircle size={12} aria-hidden="true" />
                    Action needed
                  </span>
                )}
              </dt>
              <dd>
                {classSize}
                {isFieldError('class_details') ? (
                  <ReviewFieldRemediation
                    error={activeReviewError}
                    onApplySuggestedFix={onApplySuggestedFix}
                    onRemediateReviewError={onRemediateReviewError}
                  />
                ) : (
                  <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(6)}>
                    Edit class details
                  </button>
                )}
              </dd>
            </div>
          )}

          {/* 8. Schedule (shown when a schedule/week/term/date-range error occurs) */}
          {isFieldError('schedule') && (
            <div
              data-review-error-field="schedule"
              className="weekly-final-review-indicators weekly-final-review-item--error"
            >
              <dt>
                <span>Schedule &amp; week</span>
                <span className="review-field-error-badge">
                  <AlertCircle size={12} aria-hidden="true" />
                  Action needed
                </span>
              </dt>
              <dd>
                <span>
                  {[
                    weekNumber ? `Week ${weekNumber}` : null,
                    term || null,
                    dateRangeStart && dateRangeEnd ? `${dateRangeStart} to ${dateRangeEnd}` : null,
                  ].filter(Boolean).join(' · ') || 'Schedule settings'}
                </span>
                <ReviewFieldRemediation
                  error={activeReviewError}
                  onApplySuggestedFix={onApplySuggestedFix}
                  onRemediateReviewError={onRemediateReviewError}
                />
              </dd>
            </div>
          )}
        </dl>
      </div>

      {isLearnerNotes ? (
        <>
          <section
            data-review-error-field="source_material"
            className={`compact-field-card teacher-source-material-card${isFieldError('source_material') ? ' weekly-final-review-item--error' : ''}`}
            aria-labelledby="study-notes-upload-title"
          >
            <div className="field-card-label-row">
              <h3 id="study-notes-upload-title" className="field-card-title">
                Upload Materials
              </h3>
              {isFieldError('source_material') ? (
                <span className="review-field-error-badge">
                  <AlertCircle size={12} aria-hidden="true" />
                  Action needed
                </span>
              ) : (
                <span className="source-material-optional">Required choice</span>
              )}
            </div>
            <p className="selector-hint">
              Choose whether you have source material (PDFs, Word documents, or images) to include in these study notes before generating.
            </p>
            <div className="source-material-mode-list" role="group" aria-label="Study notes material choice">
              <label className={`source-material-mode${studyNotesSourceChoice === 'has_material' ? ' is-selected' : ''}`}>
                <input
                  type="checkbox"
                  checked={studyNotesSourceChoice === 'has_material'}
                  onChange={(event) => setStudyNotesSourceChoice?.(event.target.checked ? 'has_material' : null)}
                />
                <span>
                  <strong>I have material to upload</strong>
                  <small>Upload notes, textbook pages, or diagrams so the study notes explain them in detail.</small>
                </span>
              </label>
              <label className={`source-material-mode${studyNotesSourceChoice === 'no_material' ? ' is-selected' : ''}`}>
                <input
                  type="checkbox"
                  checked={studyNotesSourceChoice === 'no_material'}
                  onChange={(event) => setStudyNotesSourceChoice?.(event.target.checked ? 'no_material' : null)}
                />
                <span>
                  <strong>I have no material</strong>
                  <small>Generate detailed study notes directly from the selected NaCCA indicator.</small>
                </span>
              </label>
            </div>

            {studyNotesSourceChoice === 'has_material' && (
              <div className="source-material-fields">
                {renderStudyNotesSourceUpload?.()}
                {!hasStudyNotesUploadedContent && (
                  <p className="selector-hint" role="status">
                    Upload at least one file above before generating, or check &ldquo;I have no material&rdquo;.
                  </p>
                )}
              </div>
            )}

            {isFieldError('source_material') && (
              <ReviewFieldRemediation
                error={activeReviewError}
                onApplySuggestedFix={onApplySuggestedFix}
                onRemediateReviewError={onRemediateReviewError}
              />
            )}
          </section>

          <div
            data-review-error-field="class_details"
            className={`compact-field-card weekly-class-guidance-card${isFieldError('class_details') ? ' weekly-final-review-item--error' : ''}`}
          >
            <div className="field-card-label-row">
              <span className="field-card-title">Optional guidance</span>
              {isFieldError('class_details') ? (
                <span className="review-field-error-badge">
                  <AlertCircle size={12} aria-hidden="true" />
                  Action needed
                </span>
              ) : (
                <span className="source-material-optional">Optional</span>
              )}
            </div>
            <p className="selector-hint">
              Add an optional local example, emphasis, or specific points you want the study notes to highlight.
            </p>
            <textarea
              className="logistics-input learner-notes-focus-input"
              value={teacherNotes}
              onChange={(event) => setTeacherNotes(event.target.value)}
              rows={3}
              maxLength={1200}
              placeholder="For example, include worked examples relevant to Ghanaian everyday life."
              aria-label="Optional guidance for study notes"
            />
            {isFieldError('class_details') && (
              <ReviewFieldRemediation
                error={activeReviewError}
                onApplySuggestedFix={onApplySuggestedFix}
                onRemediateReviewError={onRemediateReviewError}
              />
            )}
          </div>
        </>
      ) : (
        <section
          data-review-error-field="source_material"
          className={`compact-field-card teacher-source-material-card${isFieldError('source_material') ? ' weekly-final-review-item--error' : ''}`}
          aria-labelledby="teacher-source-material-title"
        >
        <div className="field-card-label-row">
          <h3 id="teacher-source-material-title" className="field-card-title">
            Source material
          </h3>
          {isFieldError('source_material') ? (
            <span className="review-field-error-badge">
              <AlertCircle size={12} aria-hidden="true" />
              Action needed
            </span>
          ) : (
            <span className="source-material-optional">Optional</span>
          )}
        </div>
        <p className="selector-hint">
          {poetrySourceContext
            ? 'Optional, even for poetry. If you skip a source, activities will stay adaptable; GenesisOS will not suggest or invent a poem.'
            : 'Provide a source only if you want the lesson to use a specific material. GenesisOS will not invent poems or source texts.'}
        </p>
        <div
          className="source-material-mode-list"
          role="radiogroup"
          aria-label="Source material choice"
        >
          <label className={`source-material-mode${teacherSourceMaterial.mode === 'teacher_provided' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="teacher-source-mode"
              value="teacher_provided"
              checked={teacherSourceMaterial.mode === 'teacher_provided'}
              onChange={() => updateTeacherSourceMaterial({
                mode: 'teacher_provided',
                ...(poetrySourceContext ? { type: 'poem' } : {}),
              })}
            />
            <span>
              <strong>I have material to use</strong>
              <small>Paste its text or describe the material below.</small>
            </span>
          </label>
          <label className={`source-material-mode${teacherSourceMaterial.mode === 'teacher_will_select' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="teacher-source-mode"
              value="teacher_will_select"
              checked={teacherSourceMaterial.mode === 'teacher_will_select'}
              onChange={() => updateTeacherSourceMaterial({
                mode: 'teacher_will_select',
                ...(poetrySourceContext ? { type: 'poem' } : {}),
              })}
            />
            <span>
              <strong>I will choose the source myself</strong>
              <small>The lesson will use adaptable, source-neutral activities.</small>
            </span>
          </label>
          <label className={`source-material-mode${teacherSourceMaterial.mode === 'not_required' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="teacher-source-mode"
              value="not_required"
              checked={teacherSourceMaterial.mode === 'not_required'}
              onChange={() => updateTeacherSourceMaterial({ mode: 'not_required' })}
            />
            <span>
              <strong>Skip source for now</strong>
              <small>Continue without supplying a source. The AI will not invent or recommend one.</small>
            </span>
          </label>
        </div>
        {teacherSourceMaterial.mode === 'teacher_provided' && (
          <div className="source-material-fields">
            <label htmlFor="teacher-source-type">Material type</label>
            <select
              id="teacher-source-type"
              className="logistics-input"
              value={teacherSourceMaterial.type}
              aria-invalid={poetrySourceContext && teacherSourceMaterial.type !== 'poem'}
              onChange={(event) => updateTeacherSourceMaterial({ type: event.target.value })}
            >
              <optgroup label={`${selectedSubject || 'General'} materials`}>
                {sourceMaterialTypes.map((materialType) => (
                  <option key={materialType.value} value={materialType.value}>
                    {materialType.label}
                  </option>
                ))}
              </optgroup>
            </select>
            <label htmlFor="teacher-source-title">Title or short description <span>(optional)</span></label>
            <input
              id="teacher-source-title"
              className="logistics-input"
              type="text"
              maxLength={200}
              value={teacherSourceMaterial.title}
              onChange={(event) => updateTeacherSourceMaterial({ title: event.target.value })}
              placeholder="For example, the title of your poem or a description of a picture"
            />
            <label htmlFor="teacher-source-content">
              Text or description <span>{teacherSourceMaterial.type === 'poem' ? '(required: paste the poem)' : '(required)'}</span>
            </label>
            <textarea
              id="teacher-source-content"
              className="logistics-input"
              rows={5}
              maxLength={MAX_TEACHER_SOURCE_CONTENT_LENGTH}
              value={teacherSourceMaterial.content}
              onChange={(event) => updateTeacherSourceMaterial({ content: event.target.value })}
              placeholder={teacherSourceMaterial.type === 'poem'
                ? 'Paste the poem you want learners to use.'
                : 'Paste the source text or describe the material and how learners will access it.'}
              aria-required={teacherSourceMaterial.mode === 'teacher_provided'}
              aria-invalid={teacherSourceMaterial.mode === 'teacher_provided' && !teacherSourceMaterial.content.trim()}
            />
          </div>
        )}
        {isFieldError('source_material') ? (
          <ReviewFieldRemediation
            error={activeReviewError}
            onApplySuggestedFix={onApplySuggestedFix}
            onRemediateReviewError={onRemediateReviewError}
          />
        ) : !isSourceMaterialValid && (
          <NetlifyErrorBar
            inline
            error={sourceMaterialValidationMessage}
            primaryAction={{
              label: 'Review source material',
              onClick: () => {
                const card = document.querySelector('.teacher-source-material-card');
                card?.scrollIntoView({ behavior: getScrollBehavior(), block: 'center' });
                card?.querySelector('input, textarea, button')?.focus({ preventScroll: true });
              },
            }}
          />
        )}
      </section>
      )}

    </div>
  );
}
