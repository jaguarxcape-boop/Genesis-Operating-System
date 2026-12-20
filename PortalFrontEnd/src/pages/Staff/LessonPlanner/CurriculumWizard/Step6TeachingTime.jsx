import { ArrowLeft, ArrowRight } from 'lucide-react';
import NetlifyErrorBar from '../components/NetlifyErrorBar';

export default function Step6TeachingTime({
  docType,
  isIndicatorBasedLesson = false,
  lessonCountMode,
  setLessonCountMode,
  requestedLessonCount,
  setRequestedLessonCount,
  teachingDays,
  setTeachingDays,
  durationMinutes,
  setDurationMinutes,
  hasOfficialExemplars,
  exemplarScope,
  setExemplarScope,
  isStep6Valid,
  goToStep,
  SelectionList,
}) {
  return (
    <div className="wizard-step-container">
      <div className="step-section-heading">
        <h2 className="step-section-title">
          {docType === 'coverage_plan' ? (isIndicatorBasedLesson ? 'Performance-indicator lesson sequence' : 'Lesson scope and duration') : 'How many lessons, and when?'}
        </h2>
        <p className="step-section-desc">
          {docType === 'coverage_plan'
            ? isIndicatorBasedLesson
              ? 'The AI will weigh your approved performance indicators and recommend the fewest lessons that can teach and assess them well. Official exemplars are supporting references only.'
              : hasOfficialExemplars
                ? 'Use your performance indicators for a lesson sequence, or explicitly plan one lesson per exemplar.'
                : 'Plan lessons from your approved performance indicators.'
            : 'Choose a lesson count and duration. Teaching days are optional.'}
        </p>
      </div>

      <div className="compact-field-card weekly-pacing-card mt-3">
        <div className="selector-grid weekly-pacing-grid">
          {docType === 'coverage_plan' ? (
            <div className="weekly-planning-options weekly-pacing-panel">
              {hasOfficialExemplars && !isIndicatorBasedLesson ? (
                <>
                  <span className="selector-label">Lesson planning basis</span>
                  <SelectionList
                    id="planner-exemplar-scope"
                    ariaLabel="How to use official curriculum exemplars"
                    value={exemplarScope === 'all' ? 'all' : 'single'}
                    onChange={setExemplarScope}
                    options={[
                      { value: 'single', label: 'One lesson based on my performance indicators' },
                      { value: 'all', label: 'One lesson per official exemplar' },
                    ]}
                    className="wizard-choice-list--compact"
                  />
                  <p className="selector-hint">
                    {exemplarScope === 'all'
                      ? 'The plan will contain one lesson for each official exemplar.'
                      : 'Your performance indicators set the lesson scope. Exemplars are supporting references only.'}
                  </p>
                </>
              ) : (
                <p className="weekly-plan-pacing-hint">
                  {isIndicatorBasedLesson
                    ? 'The planner chooses 1 to 5 lessons from the performance-indicator workload.'
                    : 'Lessons are based on your approved performance indicators.'}
                </p>
              )}
            </div>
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
              <NetlifyErrorBar
                inline
                error={`Choose exactly ${requestedLessonCount} teaching days or clear the day selection.`}
                primaryAction={{
                  label: 'Edit teaching days',
                  onClick: () => document.querySelector('.teaching-days-fieldset input')?.focus(),
                }}
              />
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
        <button type="button" className="btn-wizard-back" onClick={() => goToStep(6)}>
          <ArrowLeft size={16} /><span>Back to Indicators</span>
        </button>
        <button type="button" className="btn-wizard-next" disabled={!isStep6Valid} onClick={() => goToStep(8)}>
          <span>Next: Class details</span><ArrowRight size={17} />
        </button>
      </div>
    </div>
  );
}
