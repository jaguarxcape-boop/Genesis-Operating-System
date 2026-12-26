import React from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { STEPS } from './constants';
import { checkmarkPop } from '../../../motion/presets';
import { SPRING } from '../../../motion/tokens';

export default function QuestionProgressNav({
  mode,
  step,
  questionFormat = 'multiple_choice',
  visiblePath,
  goToSingleStage,
}) {
  const steps = questionFormat === 'subjective'
    ? ['Choose topics', 'Assessment shape', 'Review plan', 'Review paper']
    : mode === 'upload'
      ? ['Upload materials', 'Set options', 'Review']
      : STEPS;
  const showProgress = questionFormat === 'subjective' ? step <= steps.length : step < 4;
  return (
    <>
      {mode && showProgress && (
        <nav aria-label="Question creation progress" className={`flex flex-col gap-2 mb-4 ${questionFormat === 'subjective' ? 'md:flex-row' : ''}`}>
          <ol className="grid grid-cols-3 sm:flex sm:flex-row gap-1.5 sm:gap-2 list-none p-0 m-0">
            {steps.map((label, index) => (
              <li
                key={label}
                className={`relative isolate overflow-hidden flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 min-w-0 px-2 py-1.5 sm:px-3 sm:py-2 rounded-full text-xs sm:text-sm font-medium border transition-colors duration-200 ${step === index + 1 ? 'text-fg-inverse border-accent font-semibold' : step > index + 1 ? 'bg-accent-soft text-accent border-accent/25' : 'bg-surface-raised text-fg-muted border-border-subtle'}`}
                aria-label={`Step ${index + 1}: ${label}`}
                aria-current={step === index + 1 ? 'step' : undefined}
              >
                {step === index + 1 && (
                  <motion.span
                    layoutId="qgen-active-step-pill"
                    transition={SPRING.pill}
                    className="absolute inset-0 -z-10 rounded-full bg-accent"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`inline-flex h-5 w-5 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-full text-[11px] sm:text-xs font-bold ${
                    step === index + 1
                      ? 'bg-fg-inverse text-accent'
                      : step > index + 1
                      ? 'border border-accent bg-accent-soft text-accent'
                      : 'border border-border-subtle bg-surface-sunken text-fg-muted'
                  }`}
                >
                  {step > index + 1 ? (
                    <motion.span
                      variants={checkmarkPop}
                      initial="initial"
                      animate="animate"
                      className="inline-flex"
                    >
                      <Check size={13} aria-hidden="true" />
                    </motion.span>
                  ) : index + 1}
                </span>
                <span className="public-questions-progress-label truncate">{label}</span>
                <span
                  className={`public-questions-progress-label-compact hidden sm:inline text-[10px] font-bold uppercase tracking-wider truncate ${
                    step === index + 1
                      ? 'text-fg-inverse'
                      : step > index + 1
                      ? 'text-accent'
                      : 'text-fg-muted'
                  }`}
                >
                  {(questionFormat === 'subjective'
                    ? ['Topics', 'Shape', 'Plan', 'Paper']
                    : mode === 'upload'
                      ? ['Upload', 'Options', 'Review']
                      : ['Choose', 'Options', 'Review'])[index]}
                </span>
              </li>
            ))}
          </ol>
        </nav>
      )}

      {mode === 'single' && step === 1 && visiblePath.length > 0 && (
        <nav className="public-questions-path flex flex-wrap items-center gap-2 mb-4 px-3 py-2 rounded-lg bg-surface-raised border border-border-subtle text-sm" aria-label="Curriculum selection">
          <span className="public-questions-path-label text-[10px] font-bold uppercase tracking-wider text-fg-muted">
            Your selection:
          </span>
          <ol className="flex flex-wrap items-center gap-1 list-none p-0 m-0">
            {visiblePath.map((item) => (
              <li key={item.stage}>
                <button
                  type="button"
                  aria-label={`Change ${item.stage}: ${item.label}`}
                  onClick={() => goToSingleStage(item.stage)}
                  className="px-2 py-1 text-accent font-semibold hover:bg-accent-soft rounded-md transition-colors"
                >
                  {item.label}
                </button>
                {item.stage !== visiblePath[visiblePath.length - 1].stage && <span className="text-fg-muted">›</span>}
              </li>
            ))}
          </ol>
        </nav>
      )}
    </>
  );
}
