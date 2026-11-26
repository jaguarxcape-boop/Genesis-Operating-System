import { ArrowRight, RefreshCw, Sparkles } from 'lucide-react';
import { playSound } from '../../../../utils/soundEngine';

const PROGRESS_LABELS = {
  1: 'Choose a material',
  2: 'Choose class and subject',
  3: 'Choose a school week',
  4: 'Choose a topic',
  5: 'Choose indicators',
  6: 'Set lesson time',
  7: 'Add class details',
  8: 'Review and create',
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
              <strong>Step {progressStepIndex + 1} of {visibleSteps.length}</strong>
              <span>{currentStepLabel}</span>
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
            <>
              <span className="nav-dock-next-label">Next: {nextStepLabel}</span>
              <button
                type="button"
                className={`btn-dock-action btn-dock-next${activeStep === 5 && needsPerformanceIndicators ? ' is-indicator-required' : ''}`}
                disabled={!validByStep[activeStep] || isGenerating || (activeStep === 3 && loadingTree)}
                aria-describedby={activeStep === 5 && needsPerformanceIndicators ? 'performance-required-notice' : undefined}
                aria-label={activeStep === 5 && needsPerformanceIndicators ? 'Add performance indicators to continue' : undefined}
                onClick={() => {
                  if (nextStep) {
                    playSound('navigate');
                    navigator.vibrate?.(10);
                    goToStep(nextStep.id);
                  }
                }}
              >
                <span>{activeStep === 5 && needsPerformanceIndicators ? 'Add indicators' : 'Continue'}</span>
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            </>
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
