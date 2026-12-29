import { useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { getScrollBehavior } from '../../../../utils/scrollUtils';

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
  isExemplarCoveragePlan,
  durationMinutes,
  classSize,
  teacherNotes,
  setTeacherNotes,
  indicatorSourceSummaries = [],
  studyNotesSourceChoice,
  setStudyNotesSourceChoice,
  renderStudyNotesSourceUpload,
  hasStudyNotesUploadedContent,
  goToStep,
  handleSubmit,
  isGenerating,
  rateLimitBlocked,
  generationProgress,
  activeReviewError = null,
  appliedFixBanner = null,
  onDismissAppliedFixBanner,
  onApplySuggestedFix,
  onRemediateReviewError,
}) {
  const containerRef = useRef(null);
  const lastScrolledErrorRef = useRef(null);

  const errorField = activeReviewError?.sourceField || null;
  const isFieldError = (field) => errorField === field;
  const isClassDetailsOrDurationError = isFieldError('class_details') || isFieldError('teaching_time');

  // Scroll the highlighted review card smoothly into view whenever a new field error appears
  useEffect(() => {
    if (!activeReviewError?.sourceField || !activeReviewError?.requestId) return;
    if (lastScrolledErrorRef.current === activeReviewError.requestId) return;
    lastScrolledErrorRef.current = activeReviewError.requestId;
    window.requestAnimationFrame(() => {
      const lookupField = activeReviewError.sourceField === 'teaching_time'
        ? 'class_details'
        : activeReviewError.sourceField;
      const targetEl = containerRef.current?.querySelector(
        `[data-review-error-field="${lookupField}"]`,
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

          {/* 6. Class Details & Duration */}
          {!isLearnerNotes && (
            <div
              data-review-error-field="class_details"
              className={isClassDetailsOrDurationError ? 'weekly-final-review-item--error' : undefined}
            >
              <dt>
                <span>Class details &amp; duration</span>
                {isClassDetailsOrDurationError && (
                  <span className="review-field-error-badge">
                    <AlertCircle size={12} aria-hidden="true" />
                    Action needed
                  </span>
                )}
              </dt>
              <dd>
                <span>{classSize} learners · {durationMinutes} minutes per lesson</span>
                {' · '}
                <span className="weekly-final-review-detail">
                  {docType === 'coverage_plan' && isExemplarCoveragePlan
                    ? `${coverageExemplars.length} lessons, one per official exemplar`
                    : 'AI chooses 1–5 lessons based on your performance indicators'}
                </span>
                {isClassDetailsOrDurationError ? (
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

          {/* 7. Materials & Sources (Unified per-indicator sources from Step 4) */}
          {!isLearnerNotes && (
            <div
              data-review-error-field="source_material"
              className={isFieldError('source_material') ? 'weekly-final-review-item--error' : undefined}
            >
              <dt>
                <span>Materials &amp; sources</span>
                {isFieldError('source_material') && (
                  <span className="review-field-error-badge">
                    <AlertCircle size={12} aria-hidden="true" />
                    Action needed
                  </span>
                )}
              </dt>
              <dd>
                {indicatorSourceSummaries.length > 0 ? (
                  <ul>
                    {indicatorSourceSummaries.map((item) => (
                      <li key={item.code}>
                        <strong>{item.code}:</strong> {item.summary}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span>None — standard NaCCA curriculum</span>
                )}
                {isFieldError('source_material') ? (
                  <ReviewFieldRemediation
                    error={activeReviewError}
                    onApplySuggestedFix={onApplySuggestedFix}
                    onRemediateReviewError={onRemediateReviewError}
                  />
                ) : (
                  <button
                    type="button"
                    className="weekly-final-review-edit"
                    onClick={() => goToStep(4)}
                  >
                    Edit indicator sources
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
      ) : null}

    </div>
  );
}
