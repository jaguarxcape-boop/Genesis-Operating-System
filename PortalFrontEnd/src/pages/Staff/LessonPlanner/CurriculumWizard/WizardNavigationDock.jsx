import { ArrowRight, RefreshCw, Sparkles } from 'lucide-react';
import { playSound } from '../../../../utils/soundEngine';

const PROGRESS_LABELS = {
  1: 'Material type',
  2: 'Class & subject',
  3: 'School week',
  4: 'Topic',
  5: 'Indicators',
  6: 'Lesson time',
  7: 'Class details',
  8: 'Review & create',
};

export default function WizardNavigationDock({
  progressStepIndex,
  visibleSteps,
  activeStep,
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
}) {
  const previousVisibleStep = visibleSteps[progressStepIndex - 1];
  const currentStep = visibleSteps[progressStepIndex];
  const nextStep = visibleSteps[progressStepIndex + 1];
  const currentStepLabel = PROGRESS_LABELS[currentStep?.id] || currentStep?.label || '';
  const nextStepLabel = PROGRESS_LABELS[nextStep?.id] || nextStep?.label || '';
  return (
    <nav className="wizard-navigation-dock" aria-label="Wizard navigation toolbar">
      <div className="nav-dock-container">
        {/* Left: Back & Reset */}
        <div className="nav-dock-left">
          <button
            type="button"
            className="btn-dock-action btn-dock-back"
            disabled={progressStepIndex === 0 || isGenerating}
            title={progressStepIndex === 0 ? 'You are on the first step' : undefined}
            onClick={() => {
              if (previousVisibleStep) {
                playSound('navigate');
                navigator.vibrate?.(8);
                goToStep(previousVisibleStep.id);
              }
            }}
            aria-label={previousVisibleStep ? `Back to ${previousVisibleStep.label}` : 'Back (disabled on first step)'}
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
            aria-label="Reset choices"
            title="Reset choices"
          >
            <span className="btn-dock-reset-label">Reset<span className="btn-dock-reset-extra"> choices</span></span>
          </button>
        </div>

        {/* Center: Labeled progress */}
        <div className="nav-dock-center">
          <div className="nav-dock-mobile-progress" aria-live="polite">
            <div className="nav-dock-progress-copy">
              <strong>Step {progressStepIndex + 1} of {visibleSteps.length} · {currentStepLabel}</strong>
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
        </div>

        {/* Right: Next / Continue */}
        <div className="nav-dock-right">
          {progressStepIndex < visibleSteps.length - 1 ? (
            <button
              type="button"
              className={`btn-dock-action btn-dock-next${activeStep === 5 && needsPerformanceIndicators ? ' is-indicator-required' : ''}`}
              disabled={!validByStep[activeStep] || isGenerating || (activeStep === 3 && loadingTree)}
              aria-describedby={activeStep === 5 && needsPerformanceIndicators ? 'performance-required-notice' : undefined}
              aria-label={activeStep === 5 && needsPerformanceIndicators ? 'Add performance indicators to continue' : `Continue to ${nextStepLabel.toLowerCase()}`}
              onClick={() => {
                if (nextStep) {
                  playSound('navigate');
                  navigator.vibrate?.(10);
                  goToStep(nextStep.id);
                }
              }}
            >
              <span>
                {activeStep === 5 && needsPerformanceIndicators
                  ? 'Add indicators'
                  : `Continue to ${nextStepLabel.toLowerCase()}`}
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
                  <span>{isLearnerNotes ? 'Generating notes…' : 'Synthesizing plan…'}</span>
                </>
              ) : generateError ? (
                <>
                  <RefreshCw size={16} />
                  <span>Retry generation</span>
                </>
              ) : (
                <>
                  <Sparkles size={16} />
                  <span>
                    {docType === 'lesson_plan'
                      ? 'Generate weekly lesson plan'
                      : docType === 'coverage_plan'
                        ? 'Generate full coverage plan'
                        : 'Generate learner notes'}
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
