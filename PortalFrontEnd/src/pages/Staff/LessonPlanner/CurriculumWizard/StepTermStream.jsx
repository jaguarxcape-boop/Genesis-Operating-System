import { ArrowLeft, ArrowRight } from 'lucide-react';

export default function StepTermStream({
  term,
  classStream,
  setTerm,
  setClassStream,
  goToStep,
}) {
  return (
    <div className="wizard-step-container">
      <div className="step-section-heading">
        <h2 className="step-section-title">Term and class stream</h2>
        <p className="step-section-desc">
          Optionally add the academic term and class stream so they appear on your lesson plan.
        </p>
      </div>
      <div className="compact-field-card">
        <div className="academic-week-details-fields">
          <div className="selector-field">
            <label className="selector-label" htmlFor="planner-term">Academic term (optional)</label>
            <input
              id="planner-term"
              maxLength={80}
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              className="logistics-input"
              placeholder="e.g. Term 1"
            />
          </div>
          <div className="selector-field">
            <label className="selector-label" htmlFor="planner-stream">Class / stream (optional)</label>
            <input
              id="planner-stream"
              maxLength={80}
              value={classStream}
              onChange={(event) => setClassStream(event.target.value)}
              className="logistics-input"
              placeholder="e.g. Basic 5 Blue"
            />
          </div>
        </div>
      </div>
      <div className="wizard-step-footer step-footer-split mt-4">
        <button type="button" className="btn-wizard-back" onClick={() => goToStep(3)}>
          <ArrowLeft size={16} />
          <span>Back to academic week</span>
        </button>
        <button type="button" className="btn-wizard-next" onClick={() => goToStep(5)}>
          <span>Continue to topic</span>
          <ArrowRight size={17} />
        </button>
      </div>
    </div>
  );
}
