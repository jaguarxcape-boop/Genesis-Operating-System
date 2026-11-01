import { ArrowLeft, ArrowRight } from 'lucide-react';

export default function Step6TeachingTime({
  docType,
  lessonCountMode,
  setLessonCountMode,
  requestedLessonCount,
  setRequestedLessonCount,
  teachingDays,
  setTeachingDays,
  durationMinutes,
  setDurationMinutes,
  isStep6Valid,
  goToStep,
  SelectionList,
}) {
  return (
    <div className="wizard-step-container">
      <div className="step-section-heading">
        <h2 className="step-section-title">How many lessons, and when?</h2>
        <p className="step-section-desc">Choose a lesson count and duration. Teaching days are optional.</p>
      </div>

      <div className="compact-field-card weekly-pacing-card mt-3">
        <div className="selector-grid weekly-pacing-grid">
          {docType === 'coverage_plan' ? (
            <p className="weekly-plan-pacing-hint weekly-pacing-panel">
              One lesson per official exemplar.
            </p>
          ) : (
          <div className="weekly-planning-options weekly-pacing-panel">
            <span className="selector-label">Number of lessons this week</span>
            <SelectionList
              id="planner-lesson-count-mode"
              ariaLabel="How to choose the number of lessons"
              value={lessonCountMode}
              onChange={setLessonCountMode}
              options={[
                { value: 'ai_decide', label: 'Let the planner decide' },
                { value: 'teacher_selected', label: 'Choose lesson count' },
              ]}
              className="wizard-choice-list--compact"
            />
            {lessonCountMode === 'teacher_selected' && (
              <div className="selector-field">
                <span className="selector-label">Lesson count</span>
                <SelectionList
                  id="planner-requested-lessons"
                  ariaLabel="Lesson count"
                  value={requestedLessonCount}
                  onChange={setRequestedLessonCount}
                  options={[1, 2, 3, 4, 5].map((count) => ({
                    value: count,
                    label: `${count} ${count === 1 ? 'lesson' : 'lessons'}`,
                  }))}
                  className="wizard-choice-list--inline"
                />
              </div>
            )}
            <fieldset className="teaching-days-fieldset">
              <legend>Teaching days (optional)</legend>
              <div className="teaching-days-options">
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((day) => (
                  <label key={day}>
                    <input
                      type="checkbox"
                      checked={teachingDays.includes(day)}
                      onChange={() => setTeachingDays((current) => (
                        current.includes(day)
                          ? current.filter((selected) => selected !== day)
                          : [...current, day]
                      ))}
                    />
                    {day}
                  </label>
                ))}
              </div>
            </fieldset>
            {teachingDays.length > 0 && lessonCountMode === 'teacher_selected' && teachingDays.length !== Number(requestedLessonCount) && (
              <p className="weekly-indicator-warning" role="alert">
                Choose exactly {requestedLessonCount} teaching days or clear the day selection.
              </p>
            )}
            {teachingDays.length > 0 && lessonCountMode === 'ai_decide' && (
              <p className="selector-hint">Using {teachingDays.length} lessons from the selected days.</p>
            )}
          </div>
          )}

          <div className="selector-field weekly-pacing-panel weekly-pacing-duration">
            <label className="selector-label" htmlFor="planner-duration">Available minutes per lesson</label>
            <input
              id="planner-duration"
              type="number"
              step="5"
              min="30"
              max="120"
              value={durationMinutes}
              onChange={(event) => setDurationMinutes(event.target.value)}
              className="logistics-input"
            />
          </div>
        </div>
      </div>

      <div className="wizard-step-footer step-footer-split mt-4">
        <button type="button" className="btn-wizard-back" onClick={() => goToStep(5)}>
          <ArrowLeft size={16} /><span>Back to Indicators</span>
        </button>
        <button type="button" className="btn-wizard-next" disabled={!isStep6Valid} onClick={() => goToStep(7)}>
          <span>Next: Class details</span><ArrowRight size={17} />
        </button>
      </div>
    </div>
  );
}
