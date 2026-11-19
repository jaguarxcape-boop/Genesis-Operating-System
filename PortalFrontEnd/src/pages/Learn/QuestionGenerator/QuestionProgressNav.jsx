import React from 'react';
import { Check } from 'lucide-react';
import { STEPS } from './constants';

export default function QuestionProgressNav({
  mode,
  step,
  visiblePath,
  goToSingleStage,
}) {
  return (
    <>
      {mode && step < 4 && (
        <nav aria-label="Question creation progress" className="public-questions-progress">
          {STEPS.map((label, index) => (
            <div
              key={label}
              className={`public-questions-progress-item${step === index + 1 ? ' active' : ''}${step > index + 1 ? ' complete' : ''}`}
              aria-current={step === index + 1 ? 'step' : undefined}
            >
              <span className="public-questions-progress-number">
                {step > index + 1 ? <Check size={16} aria-hidden="true" /> : index + 1}
              </span>
              <span>{label}</span>
            </div>
          ))}
        </nav>
      )}

      {mode === 'single' && step < 4 && visiblePath.length > 0 && (
        <nav className="public-questions-path" aria-label="Curriculum selection">
          <span className="public-questions-path-label">
            Your selection{visiblePath.length > 1 && <span className="public-questions-path-hint">Scroll to see all</span>}
          </span>
          <ol>
            {visiblePath.map((item) => (
              <li key={item.stage}>
                <button
                  type="button"
                  aria-label={`Change ${item.stage}: ${item.label}`}
                  onClick={() => goToSingleStage(item.stage)}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
    </>
  );
}
