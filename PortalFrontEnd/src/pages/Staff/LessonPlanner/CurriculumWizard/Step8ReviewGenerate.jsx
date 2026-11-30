export default function Step8ReviewGenerate({
  isLearnerNotes,
  selectedLevel,
  selectedSubject,
  docType,
  term,
  weekNumber,
  classStream,
  dateRangeStart,
  dateRangeEnd,
  currentStrand,
  currentSubStrand,
  selectedIndicators,
  requiresPerformanceIndicators,
  targetPerformanceIndicator,
  durationMinutes,
  lessonCountMode,
  teachingDays,
  requestedLessonCount,
  classSize,
  teacherNotes,
  setTeacherNotes,
  goToStep,
  generateError,
  isGenerating,
  rateLimitBlocked,
  performanceIndicatorRateLimited,
  generationProgress,
}) {
  const generationFix = (() => {
    const error = String(generateError || '').toLowerCase();
    if (/performance indicator|observable|action verb|learners can/.test(error)) {
      return { step: 6, label: 'Fix performance indicators', selector: '[aria-label^="Performance indicator"], [aria-label^="Add performance indicator"]' };
    }
    if (/class size|number of learners/.test(error)) {
      return { step: 8, label: 'Fix class details', selector: 'input[name="classSize"], [aria-label*="class size" i]' };
    }
    if (/duration|teaching time|lesson count/.test(error)) {
      return { step: 7, label: 'Fix teaching time', selector: 'input[name="durationMinutes"], [aria-label*="duration" i]' };
    }
    if (/term|stream/.test(error)) {
      return { step: 4, label: 'Fix term & stream', selector: '#planner-term, #planner-stream' };
    }
    if (/week|date/.test(error)) {
      return { step: 3, label: 'Fix academic week', selector: 'input[type="number"], input[type="date"]' };
    }
    if (/indicator|strand|topic|curriculum/.test(error)) {
      return { step: 5, label: 'Fix topic and indicators', selector: 'button, input' };
    }
    if (/class|subject|level/.test(error)) {
      return { step: 2, label: 'Fix class and subject', selector: 'button, select, input' };
    }
    return { step: 9, label: 'Review setup', selector: '.weekly-final-review-card' };
  })();

  const handleFixGenerationSetup = () => {
    goToStep(generationFix.step);
    window.setTimeout(() => {
      let target = document.querySelector(generationFix.selector);
      if (generationFix.step === 6) {
        const quotedWords = String(generateError || '').match(/["']([^"']+)["']/g)?.map((value) => value.slice(1, -1).toLowerCase()) || [];
        const matchingInput = Array.from(document.querySelectorAll('.pi-item-input')).find((input) =>
          quotedWords.some((word) => input.value.toLowerCase().includes(word)),
        );
        target = matchingInput || target;
      }
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target?.focus({ preventScroll: true });
    }, 120);
  };

  return (
    <div className="wizard-step-container">
      <div className="step-section-heading">
        <h2 className="step-section-title">Review and generate</h2>
        <p className="step-section-desc">Check the setup below before creating your material.</p>
      </div>

      {generateError && (
        <div className="wizard-retry-banner" role="alert">
          <div className="retry-banner-text">
            <strong>Generation paused</strong>
            <p>{generateError}</p>
          </div>
          <button
            type="button"
            className="btn-retry-now"
            onClick={handleFixGenerationSetup}
            disabled={isGenerating || rateLimitBlocked || performanceIndicatorRateLimited}
          >
            {isGenerating ? 'Checking...' : generationFix.label}
          </button>
        </div>
      )}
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
          <div><dt>Material</dt><dd>{docType === 'learner_notes' ? 'Learner notes' : docType === 'coverage_plan' ? 'Coverage plan' : 'Weekly lesson plan'}</dd></div>
          <div><dt>Class and subject</dt><dd>{selectedLevel}, {selectedSubject}<button type="button" className="weekly-final-review-edit" onClick={() => goToStep(2)}>Edit class &amp; subject</button></dd></div>
          {!isLearnerNotes && <div><dt>Week</dt><dd>Week {weekNumber}{dateRangeStart && dateRangeEnd ? ` (${dateRangeStart} to ${dateRangeEnd})` : ''}<button type="button" className="weekly-final-review-edit" onClick={() => goToStep(3)}>Edit academic week</button></dd></div>}
          {!isLearnerNotes && <div><dt>Term &amp; stream</dt><dd>{[term, classStream].filter(Boolean).join(', ') || 'Not specified'}<button type="button" className="weekly-final-review-edit" onClick={() => goToStep(4)}>Edit term &amp; stream</button></dd></div>}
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
              <dd><ul>{targetPerformanceIndicator.split('\n').map((item) => item.trim()).filter(Boolean).map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul><button type="button" className="weekly-final-review-edit" onClick={() => goToStep(6)}>Edit performance indicators</button></dd>
            </div>
          )}
          {!isLearnerNotes && (
            <div>
              <dt>Teaching time</dt>
              <dd><span>{durationMinutes} minutes per lesson</span><span className="weekly-final-review-detail">{lessonCountMode === 'ai_decide' ? (teachingDays.length ? `${teachingDays.length} ${teachingDays.length === 1 ? 'lesson' : 'lessons'}` : 'AI chooses 1-5 lessons') : `${requestedLessonCount} ${Number(requestedLessonCount) === 1 ? 'lesson' : 'lessons'}`}{teachingDays.length ? `, ${teachingDays.join(', ')}` : ''}</span><button type="button" className="weekly-final-review-edit" onClick={() => goToStep(7)}>Edit teaching time</button></dd>
            </div>
          )}
          {!isLearnerNotes && <div><dt>Number of learners</dt><dd>{classSize}<button type="button" className="weekly-final-review-edit" onClick={() => goToStep(8)}>Edit class details</button></dd></div>}
        </dl>
      </div>

      {isLearnerNotes && (
        <div className="compact-field-card weekly-class-guidance-card">
          <div className="field-card-label-row">
            <span className="field-card-title">Optional focus for the notes</span>
          </div>
          <p className="selector-hint">
            Add an optional local example, emphasis, or vocabulary preference. The indicator and
            complete curriculum scope will still determine the notes.
          </p>
          <textarea
            className="logistics-input learner-notes-focus-input"
            value={teacherNotes}
            onChange={(event) => setTeacherNotes(event.target.value)}
            rows={3}
            maxLength={1200}
            placeholder="For example, use familiar examples from our community."
            aria-label="Optional focus for learner notes"
          />
        </div>
      )}

    </div>
  );
}
