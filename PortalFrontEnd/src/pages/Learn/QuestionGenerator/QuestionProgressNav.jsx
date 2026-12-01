import React from 'react';
import { Check } from 'lucide-react';
import { STEPS } from './constants';

export default function QuestionProgressNav({
  mode,
  step,
  questionFormat = 'multiple_choice',
  visiblePath,
  goToSingleStage,
}) {
  const steps = questionFormat === 'subjective'
    ? ['Choose topics', 'Assessment shape', 'Review plan', 'Review paper']
    : STEPS;
  const showProgress = questionFormat === 'subjective' ? step <= steps.length : step < 4;
  return (
    <>
      {mode && showProgress && (
        <nav aria-label="Question creation progress" className={`public-questions-progress${questionFormat === 'subjective' ? ' is-subjective' : ''}`}>
          <ol className="public-questions-progress-list">
            {steps.map((label, index) => (
              <li
                key={label}
                className={`public-questions-progress-item${step === index + 1 ? ' active' : ''}${step > index + 1 ? ' complete' : ''}`}
                aria-label={`Step ${index + 1}: ${label}`}
                aria-current={step === index + 1 ? 'step' : undefined}
              >
                <span className="public-questions-progress-number">
                  {step > index + 1 ? <Check size={16} aria-hidden="true" /> : index + 1}
                </span>
                <span className="public-questions-progress-label">{label}</span>
                <span className="public-questions-progress-label-compact">
                  {(questionFormat === 'subjective'
                    ? ['Topics', 'Shape', 'Plan', 'Paper']
                    : ['Choose', 'Options', 'Review'])[index]}
                </span>
              </li>
            ))}
          </ol>
        </nav>
      )}

      {mode === 'single' && step === 1 && visiblePath.length > 0 && (
        <nav className="public-questions-path" aria-label="Curriculum selection">
          <span className="public-questions-path-label">
            Your selection:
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
