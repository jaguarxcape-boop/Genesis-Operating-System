import React from 'react';
import { ArrowRight, Check, RefreshCw, Sparkles } from 'lucide-react';
import { playSound } from '../../../../utils/soundEngine';

export default function WizardNavigationDock({
  progressStepIndex,
  visibleSteps,
  activeStep,
  canGoToStep,
  goToStep,
  isGenerating,
  isLearnerNotes,
  handleResetForm,
  isDraftingPerformanceIndicators,
  validByStep,
  loadingTree,
  docType,
  generateError,
  handleSubmit,
  isAllValid,
  rateLimitBlocked,
  performanceIndicatorRateLimited,
  needsPerformanceIndicators,
  stepCompleted,
}) {
  const previousVisibleStep = visibleSteps[progressStepIndex - 1];
  return (
    <nav className="wizard-navigation-dock" aria-label="Wizard navigation toolbar">
      <div className="nav-dock-container">
        {/* Left: Back & Reset */}
        <div className="nav-dock-left">
          <button
            type="button"
            className="btn-dock-action btn-dock-back"
            disabled={progressStepIndex === 0 || isGenerating}
            onClick={() => {
              if (previousVisibleStep) {
                playSound('navigate');
                navigator.vibrate?.(8);
                goToStep(previousVisibleStep.id);
              }
            }}
            aria-label={previousVisibleStep ? `Back to ${previousVisibleStep.label}` : 'Back'}
          >
            <span>Back</span>
          </button>
          <button
            type="button"
            className="btn-dock-action btn-dock-reset"
            onClick={() => {
              playSound('tap');
              navigator.vibrate?.(8);
              handleResetForm();
            }}
            disabled={isGenerating || isDraftingPerformanceIndicators}
            title="Reset form"
          >
            <span className="btn-dock-reset-label">Reset</span>
          </button>
        </div>

        {/* Center: Stepper */}
        <div className="nav-dock-center">
          <div className="nav-dock-mobile-progress" aria-live="polite">
            <div className="nav-dock-progress-copy">
              <strong>{visibleSteps[progressStepIndex]?.label}</strong>
              <span>Step {progressStepIndex + 1} of {visibleSteps.length}</span>
            </div>
            <div
              className="nav-dock-progress-track"
              role="progressbar"
              aria-label="Wizard progress"
              aria-valuemin={1}
              aria-valuemax={visibleSteps.length}
              aria-valuenow={progressStepIndex + 1}
            >
              <span style={{ width: `${((progressStepIndex + 1) / visibleSteps.length) * 100}%` }} />
            </div>
          </div>
          <div className="wizard-stepper nav-dock-stepper" role="navigation" aria-label={isLearnerNotes ? 'Learner notes steps' : 'Lesson plan steps'}>
            {visibleSteps.map((step, index) => {
              const isActive = step.id === activeStep;
              const isCompleted = stepCompleted ? stepCompleted(step.id) : index < progressStepIndex;
              const canClick = canGoToStep(step.id);

              return (
                <React.Fragment key={step.id}>
                  <button
                    type="button"
                    className={`stepper-step ${isActive ? 'is-active' : ''} ${isCompleted ? 'is-completed' : ''}`}
                    onClick={() => {
                      if (canClick) {
                        playSound('tap');
                        navigator.vibrate?.(8);
                        goToStep(step.id);
                      }
                    }}
                    disabled={!canClick || isGenerating}
                    aria-label={`Step ${index + 1}, ${step.label}`}
                    aria-current={isActive ? 'step' : undefined}
                    title={`${step.label} - Step ${index + 1}`}
                  >
                    <span className="step-circle" aria-hidden="true">
                      {isCompleted && !isActive ? (
                        <Check size={14} strokeWidth={2.8} />
                      ) : (
                        index + 1
                      )}
                    </span>
                    
                  </button>
                  {index < visibleSteps.length - 1 && (
                    <div
                      className={`stepper-connector ${index < progressStepIndex ? 'is-completed' : ''}`}
                      aria-hidden="true"
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Right: Next / Continue */}
        <div className="nav-dock-right">
          {progressStepIndex < visibleSteps.length - 1 ? (
            <button
              type="button"
              className={`btn-dock-action btn-dock-next${activeStep === 5 && needsPerformanceIndicators ? ' is-indicator-required' : ''}`}
              disabled={!validByStep[activeStep] || isGenerating || (activeStep === 3 && loadingTree)}
              aria-describedby={activeStep === 5 && needsPerformanceIndicators ? 'performance-required-notice' : undefined}
              aria-label={activeStep === 5 && needsPerformanceIndicators ? 'Add performance indicators to continue' : undefined}
              onClick={() => {
                const next = visibleSteps[progressStepIndex + 1];
                if (next) {
                  playSound('navigate');
                  navigator.vibrate?.(10);
                  goToStep(next.id);
                }
              }}
            >
              <span>
                {activeStep === 5 && needsPerformanceIndicators
                  ? 'Add indicators'
                  : activeStep === 1
                  ? 'Continue to Class & Subject'
                  : activeStep === 2
                    ? (isLearnerNotes ? 'Continue to Topic' : 'Continue to Academic Week')
                    : activeStep === 3
                      ? 'Continue to Topic'
                      : activeStep === 4
                        ? 'Continue to Indicators'
                        : activeStep === 5
                          ? (isLearnerNotes ? 'Review Learner Notes' : 'Continue to Teaching Time')
                          : activeStep === 6
                            ? 'Continue to Class Context'
                            : 'Review & Finalize'}
              </span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              className="btn-dock-action btn-dock-next btn-dock-generate"
              disabled={!isAllValid || isGenerating || rateLimitBlocked || performanceIndicatorRateLimited}
              onClick={() => {
                playSound('success');
                navigator.vibrate?.([15, 30, 15]);
                handleSubmit();
              }}
            >
              {isGenerating ? (
                <>
                  <RefreshCw className="spin-icon" size={16} />
                  <span>{isLearnerNotes ? 'Generating Notes…' : 'Synthesizing Plan…'}</span>
                </>
              ) : generateError ? (
                <>
                  <RefreshCw size={16} />
                  <span>Retry Generation</span>
                </>
              ) : (
                <>
                  <Sparkles size={16} />
                  <span>
                    {docType === 'lesson_plan'
                      ? 'Generate Weekly Lesson Plan'
                      : docType === 'coverage_plan'
                        ? 'Generate Full Coverage Plan'
                        : 'Generate Learner Notes'}
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}
