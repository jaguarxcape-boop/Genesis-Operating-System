import { ArrowLeft, ArrowRight, CalendarDays, AlertCircle } from 'lucide-react';
import { formatDateLabel } from './utils';

export default function Step3AcademicWeek({
  weekNumber,
  dateRangeStart,
  dateRangeEnd,
  term,
  classStream,
  handleUseCurrentWeek,
  setDateRangeStart,
  setDateRangeEnd,
  handleWeekStartChange,
  setWeekNumber,
  setTerm,
  setClassStream,
  isStep3Valid,
  loadingTree,
  goToStep,
}) {
  return (
    <div className="wizard-step-container">
      <div className="step-section-heading">
        <h2 className="step-section-title">Which week are you planning for?</h2>
        <p className="step-section-desc">We’ve suggested this calendar week. Change the dates or week number to match your school timetable.</p>
      </div>
      <div className="compact-field-card">
        <div className="academic-week-summary" aria-live="polite">
          <div>
            <span className="academic-week-summary-icon" aria-hidden="true"><CalendarDays size={18} /></span>
            <span className="academic-week-summary-copy">
              <small>Planning for</small>
              <strong>Week {weekNumber}</strong>
              {dateRangeStart && dateRangeEnd && (
                <span>{formatDateLabel(dateRangeStart)} - {formatDateLabel(dateRangeEnd)}</span>
              )}
            </span>
          </div>
          <div className="week-quick-actions">
            <button type="button" className="week-current-button" onClick={handleUseCurrentWeek}>Use this week</button>
            {(dateRangeStart || dateRangeEnd) && <button type="button" className="week-clear-button" onClick={() => { setDateRangeStart(''); setDateRangeEnd(''); }}>Clear dates</button>}
          </div>
        </div>
        <div className="academic-week-fields">
          <div className="selector-field">
            <label className="selector-label" htmlFor="planner-date-start">Dates for this plan (optional)</label>
            <div className="date-range-inputs">
              <div className={`date-range-field${dateRangeStart && dateRangeEnd && dateRangeEnd < dateRangeStart ? ' date-range-field--invalid' : ''}`}>
                <label htmlFor="planner-date-start">Start date</label>
                <input
                  id="planner-date-start"
                  type="date"
                  value={dateRangeStart}
                  onChange={(event) => handleWeekStartChange(event.target.value)}
                  className={`logistics-input${dateRangeStart && dateRangeEnd && dateRangeEnd < dateRangeStart ? ' logistics-input--invalid' : ''}`}
                  aria-invalid={dateRangeStart && dateRangeEnd && dateRangeEnd < dateRangeStart ? 'true' : 'false'}
                />
              </div>
              <span className="date-range-arrow" aria-hidden="true"><ArrowRight size={16} /></span>
              <div className={`date-range-field${dateRangeStart && dateRangeEnd && dateRangeEnd < dateRangeStart ? ' date-range-field--invalid' : ''}`}>
                <label htmlFor="planner-date-end">End date</label>
                <input
                  id="planner-date-end"
                  type="date"
                  min={dateRangeStart || undefined}
                  value={dateRangeEnd}
                  onChange={(event) => setDateRangeEnd(event.target.value)}
                  className={`logistics-input${dateRangeStart && dateRangeEnd && dateRangeEnd < dateRangeStart ? ' logistics-input--invalid' : ''}`}
                  aria-invalid={dateRangeStart && dateRangeEnd && dateRangeEnd < dateRangeStart ? 'true' : 'false'}
                  aria-errormessage={dateRangeStart && dateRangeEnd && dateRangeEnd < dateRangeStart ? 'date-range-error' : undefined}
                />
              </div>
            </div>
            {Boolean(dateRangeStart) !== Boolean(dateRangeEnd) && (
              <p className="weekly-indicator-warning" role="alert">
                <AlertCircle size={14} aria-hidden="true" /> Enter both dates, or clear both dates.
              </p>
            )}
            {dateRangeStart && dateRangeEnd && dateRangeEnd < dateRangeStart && (
              <p className="weekly-indicator-warning weekly-indicator-warning--invalid" id="date-range-error" role="alert">
                <AlertCircle size={14} aria-hidden="true" /> The end date must not be before the start date.
              </p>
            )}
          </div>
          <div className="selector-field academic-week-number-field">
            <label className="selector-label" htmlFor="planner-week">Week number</label>
            <input id="planner-week" type="number" min="1" max="53" value={weekNumber} onChange={(event) => setWeekNumber(event.target.value)} className="logistics-input" />
            <span className="selector-hint">Suggested from the start date; change it if your school counts weeks differently.</span>
          </div>
        </div>
        <details className="academic-week-details">
          <summary>
            <span>Term and class stream</span>
            {(term || classStream) && <small>{[term, classStream].filter(Boolean).join(' · ')}</small>}
            <span className="disclosure-chevron" aria-hidden="true">▾</span>
          </summary>
          <div className="academic-week-details-fields">
            <div className="selector-field"><label className="selector-label" htmlFor="planner-term">Academic term (optional)</label><input id="planner-term" maxLength={80} value={term} onChange={(event) => setTerm(event.target.value)} className="logistics-input" placeholder="e.g. Term 1" /></div>
            <div className="selector-field"><label className="selector-label" htmlFor="planner-stream">Class / stream (optional)</label><input id="planner-stream" maxLength={80} value={classStream} onChange={(event) => setClassStream(event.target.value)} className="logistics-input" placeholder="e.g. Basic 5 Blue" /></div>
          </div>
        </details>
      </div>
      <div className="wizard-step-footer step-footer-split mt-4">
        <button type="button" className="btn-wizard-back" onClick={() => goToStep(2)}><ArrowLeft size={16} /><span>Back to class &amp; subject</span></button>
        <button type="button" className="btn-wizard-next" disabled={!isStep3Valid || loadingTree} onClick={() => goToStep(4)}><span>Continue to topic</span><ArrowRight size={17} /></button>
      </div>
    </div>
  );
}
