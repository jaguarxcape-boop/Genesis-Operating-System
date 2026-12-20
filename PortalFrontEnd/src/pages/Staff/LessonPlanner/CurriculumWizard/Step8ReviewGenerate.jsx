import { getSourceMaterialTypes } from './sourceMaterialTypes';
import NetlifyErrorBar from '../components/NetlifyErrorBar';

const MAX_TEACHER_SOURCE_CONTENT_LENGTH = 100_000;

export default function Step8ReviewGenerate({
  isLearnerNotes,
  selectedLevel,
  selectedSubject,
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
  isGenerating,
  rateLimitBlocked,
  performanceIndicatorRateLimited,
  generationProgress,
}) {
  const sourceMaterialTypes = getSourceMaterialTypes(selectedSubject, {
    poetryContext: poetrySourceContext,
  });
  const sourceMaterialValidationMessage =
    poetrySourceContext && teacherSourceMaterial.mode !== 'not_required' &&
    teacherSourceMaterial.type !== 'poem'
      ? 'Choose Poem for a poetry lesson, or leave source material as not required.'
      : 'Add the teacher-provided text or a description, or choose another source option.';

  return (
    <div className="wizard-step-container">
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

      <div className="compact-field-card weekly-final-review-card">
        <dl className="weekly-final-review-list">
          <div><dt>Material</dt><dd>{docType === 'learner_notes' ? 'Study notes' : docType === 'coverage_plan' ? (isExemplarCoveragePlan ? 'Full exemplar coverage' : 'Indicator-based lesson sequence') : 'Weekly lesson plan'}</dd></div>
          <div><dt>Class and subject</dt><dd>{selectedLevel}, {selectedSubject}<button type="button" className="weekly-final-review-edit" onClick={() => goToStep(2)}>Edit class &amp; subject</button></dd></div>
          {!isLearnerNotes && <div><dt>Week</dt><dd>Week {weekNumber}{dateRangeStart && dateRangeEnd ? ` (${dateRangeStart} to ${dateRangeEnd})` : ''}<button type="button" className="weekly-final-review-edit" onClick={() => goToStep(3)}>Edit academic week</button></dd></div>}
          {!isLearnerNotes && <div><dt>Academic term</dt><dd>{term || 'Not specified'}<button type="button" className="weekly-final-review-edit" onClick={() => goToStep(4)}>Edit term</button></dd></div>}
          <div><dt>Curriculum area</dt><dd>{currentStrand?.name || 'No strand selected'}{currentSubStrand ? `, ${currentSubStrand.name}` : ''}<button type="button" className="weekly-final-review-edit" onClick={() => goToStep(5)}>Edit topic</button></dd></div>
          <div className="weekly-final-review-indicators">
            <dt>NaCCA indicators</dt>
            <dd>
              {selectedIndicators.length ? (
                <details className="weekly-review-disclosure">
                  <summary>{selectedIndicators.length} selected · View descriptions</summary>
                  <ul>{selectedIndicators.map((indicator) => <li key={indicator.code}><strong>{indicator.code}:</strong> {indicator.description}</li>)}</ul>
                </details>
              ) : 'No indicators selected'}
              <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(6)}>Edit indicators</button>
            </dd>
          </div>
          {(requiresPerformanceIndicators || Boolean(targetPerformanceIndicator.trim())) && (
            <div className="weekly-final-review-indicators">
              <dt>Performance indicators</dt>
              <dd>
                {coverageOutcomes ? (
                  <>
                    <p>Shared outcome: {targetPerformanceIndicator}</p>
                    <details className="weekly-review-disclosure">
                      <summary>View outcomes for each lesson</summary>
                      <ul>{coverageOutcomes.map((item, index) => (
                        <li key={index}><strong>Lesson {index + 1}: {coverageExemplars[index]}</strong> — {item}</li>
                      ))}</ul>
                    </details>
                  </>
                ) : <ul>{targetPerformanceIndicator.split('\n').map((item) => item.trim()).filter(Boolean).map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>}
                <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(6)}>Edit performance indicators</button>
              </dd>
            </div>
          )}
          {!isLearnerNotes && (
            <div>
              <dt>Teaching time</dt>
              <dd>
                <span>{durationMinutes} minutes per lesson</span>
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
                <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(7)}>Edit teaching time</button>
              </dd>
            </div>
          )}
          {!isLearnerNotes && <div><dt>Number of learners</dt><dd>{classSize}<button type="button" className="weekly-final-review-edit" onClick={() => goToStep(8)}>Edit class details</button></dd></div>}
        </dl>
      </div>

      {isLearnerNotes ? (
        <>
          <section
            className="compact-field-card teacher-source-material-card"
            aria-labelledby="study-notes-upload-title"
          >
            <div className="field-card-label-row">
              <h3 id="study-notes-upload-title" className="field-card-title">
                Upload Materials
              </h3>
              <span className="source-material-optional">Required choice</span>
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
          </section>

          <div className="compact-field-card weekly-class-guidance-card">
            <div className="field-card-label-row">
              <span className="field-card-title">Optional guidance</span>
              <span className="source-material-optional">Optional</span>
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
          </div>
        </>
      ) : (
        <section
          className="compact-field-card teacher-source-material-card"
          aria-labelledby="teacher-source-material-title"
        >
        <div className="field-card-label-row">
          <h3 id="teacher-source-material-title" className="field-card-title">
            Source material
          </h3>
          <span className="source-material-optional">Optional</span>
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
        {!isSourceMaterialValid && (
          <NetlifyErrorBar
            inline
            error={sourceMaterialValidationMessage}
            primaryAction={{
              label: 'Review source material',
              onClick: () => {
                const card = document.querySelector('.teacher-source-material-card');
                card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
