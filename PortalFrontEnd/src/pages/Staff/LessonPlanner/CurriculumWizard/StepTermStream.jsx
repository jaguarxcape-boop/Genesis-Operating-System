import { ArrowLeft, ArrowRight } from 'lucide-react';

export default function StepTermStream({
  term,
  setTerm,
  goToStep,
}) {
  const terms = ['First Term', 'Second Term', 'Third Term'];

  return (
    <div className="wizard-step-container">
      <div className="step-section-heading">
        <h2 className="step-section-title">Term</h2>
        <p className="step-section-desc">
          Optionally add the academic term so it appears on your lesson plan.
        </p>
      </div>
      <div className="compact-field-card">
        <div className="academic-week-details-fields">
          <div className="selector-field">
            <span className="selector-label" id="planner-term-label">Academic term (optional)</span>
            <div className="academic-term-options" id="planner-term" role="group" aria-labelledby="planner-term-label" tabIndex={-1}>
              {terms.map((option) => {
                const value = option.toUpperCase();
                const selected = (term || '').toUpperCase() === value;
                return (
                  <button
                    key={value}
                    type="button"
                    className={`academic-term-option${selected ? ' is-selected' : ''}`}
                    aria-pressed={selected}
                    onClick={() => setTerm(selected ? '' : value)}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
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
