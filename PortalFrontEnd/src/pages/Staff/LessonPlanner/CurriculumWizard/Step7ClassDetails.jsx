import { AlertCircle, ArrowLeft, ArrowRight, Check, Sparkles, Users } from 'lucide-react';

export default function Step7ClassDetails({
  classSize,
  setClassSize,
  classSizeInputRef,
  teacherNotes,
  setTeacherNotes,
  isStep7Valid,
  goToStep,
}) {
  const addSuggestion = (suggestion) => {
    if (!teacherNotes.includes(suggestion)) {
      setTeacherNotes((current) => current ? `${current}, ${suggestion}` : suggestion);
    }
  };

  return (
    <div className="wizard-step-container">
      <div className="step-section-heading">
        <h2 className="step-section-title">Tell us about your class</h2>
        <p className="step-section-desc">Set the class size and add any teaching support the plan should account for.</p>
      </div>

      <div className="compact-field-card weekly-class-guidance-card">
        <div className="field-card-label-row">
          <div className="field-card-icon field-card-icon--blue"><Users size={18} /></div>
          <span className="field-card-title">Class details</span>
          {isStep7Valid ? (
            <span className="field-card-pill field-card-pill--success"><Check size={12} strokeWidth={2.8} /> {classSize} learners</span>
          ) : (
            <span className="field-card-pill field-card-pill--red"><AlertCircle size={12} strokeWidth={2.4} /> * Required</span>
          )}
        </div>

        <div className="selector-grid mb-3">
          <div className="selector-field">
            <label className="selector-label" htmlFor="planner-class-size">Number of learners</label>
            <div className="touch-stepper-wrap">
              <button type="button" className="touch-stepper-btn" onClick={() => setClassSize((current) => Math.max(5, Number(current) - 1))} aria-label="Decrease class size">&minus;</button>
              <input ref={classSizeInputRef} id="planner-class-size" type="number" min="5" max="100" value={classSize} onChange={(event) => setClassSize(event.target.value)} className="logistics-input touch-stepper-input" />
              <button type="button" className="touch-stepper-btn" onClick={() => setClassSize((current) => Math.min(100, Number(current) + 1))} aria-label="Increase class size">+</button>
            </div>
            <p className="selector-hint">Enter a number from 5 to 100.</p>
          </div>
        </div>

        <label className="selector-label" htmlFor="planner-teacher-notes">Optional teaching guidance</label>
        <textarea
          id="planner-teacher-notes"
          rows={3}
          placeholder="Add a focus, learner support need, or practical approach..."
          value={teacherNotes}
          onChange={(event) => setTeacherNotes(event.target.value)}
          className="logistics-input"
          style={{ width: '100%', resize: 'vertical' }}
        />

        <details className="weekly-review-guidance">
          <summary>Quick suggestions</summary>
          <div className="exemplar-chips-row mt-2">
            <div className="chips-list">
              {['Focus on slow learners', 'Hands-on group activities', 'Outdoor discovery & real specimens', 'Use improvised local materials', 'STEM inquiry method'].map((suggestion) => (
                <button key={suggestion} type="button" className="exemplar-chip" onClick={() => addSuggestion(suggestion)}>
                  <Sparkles size={11} /><span>{suggestion}</span>
                </button>
              ))}
            </div>
          </div>
        </details>
      </div>

      <div className="wizard-step-footer step-footer-split mt-4">
        <button type="button" className="btn-wizard-back" onClick={() => goToStep(6)}><ArrowLeft size={16} /><span>Back to Teaching Time</span></button>
        <button type="button" className="btn-wizard-next" disabled={!isStep7Valid} onClick={() => goToStep(8)}><span>Review plan</span><ArrowRight size={17} /></button>
      </div>
    </div>
  );
}
