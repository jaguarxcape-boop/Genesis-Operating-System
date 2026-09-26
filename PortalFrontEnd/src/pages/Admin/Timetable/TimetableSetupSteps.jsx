import React from 'react';
import { Check, ChevronRight } from 'lucide-react';

/**
 * The four steps a school follows to get a timetable on the wall:
 * periods & breaks -> subject allocations -> generate -> review.
 *
 * Each step reports a state derived from real data (configured periods, term
 * allocations, saved lessons), so the strip doubles as setup guidance rather
 * than decoration. A step with no `onAction` (the review step) renders as a
 * plain status chip.
 */
export default function TimetableSetupSteps({ steps = [] }) {
  if (!steps.length) return null;

  return (
    <ol className="tt-steps" aria-label="Timetable setup progress">
      {steps.map((step, index) => (
        <li key={step.id} className={`tt-step${step.done ? ' tt-step--done' : ''}`}>
          <button
            type="button"
            className="tt-step-btn"
            onClick={step.onAction || undefined}
            disabled={!step.onAction}
          >
            <span className="tt-step-index" aria-hidden="true">
              {step.done ? <Check size={13} /> : index + 1}
            </span>
            <span className="tt-step-body">
              <span className="tt-step-label">{step.label}</span>
              <span className="tt-step-hint">{step.hint}</span>
            </span>
            {step.onAction ? (
              <ChevronRight size={14} className="tt-step-arrow" aria-hidden="true" />
            ) : null}
          </button>
        </li>
      ))}
    </ol>
  );
}