import { useRef } from 'react';
import { ArrowRight, FileText, RefreshCw, Sparkles, Wrench } from 'lucide-react';
import BottomEdgeBlur from '../../../../components/ui/BottomEdgeBlur';
import { playSound } from '../../../../utils/soundEngine';

const PROGRESS_LABELS = {
  1: 'Material type',
  2: 'Class & subject',
  3: 'Topic',
  4: 'Indicators',
  6: 'Class details',
  7: 'Review & create',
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
  isExemplarCoveragePlan,
  generateError,
  activeReviewError = null,
  onRemediateReviewError = null,
  handleSubmit,
  isAllValid,
  rateLimitBlocked,
  performanceIndicatorRateLimited,
  needsPerformanceIndicators,
  showMissingPerformanceIndicatorError,
  onAddIndicatorsClick,
  isPublic,
  onOpenDraftLibrary,
  draftLibraryCount = 0,
  isDraftLibraryOpen = false,
}) {
  const previousVisibleStep = visibleSteps[progressStepIndex - 1];
  const currentStep = visibleSteps[progressStepIndex];
  const nextStep = visibleSteps[progressStepIndex + 1];
  const currentStepLabel = (isLearnerNotes && currentStep?.id === 9)
    ? 'Upload & generate'
    : (PROGRESS_LABELS[currentStep?.id] || currentStep?.label || '');
  const nextStepLabel = PROGRESS_LABELS[nextStep?.id] || nextStep?.label || '';
  const dockRef = useRef(null);
  return (
    <>
      <BottomEdgeBlur className="wizard-dock-edge-blur" anchorRef={dockRef} />
      <nav ref={dockRef} className="wizard-navigation-dock" aria-label="Wizard navigation toolbar">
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
          {!isPublic && onOpenDraftLibrary && (
            <button
              type="button"
              className="planner-drafts-trigger nav-dock-drafts-trigger"
              aria-haspopup="dialog"
              aria-expanded={isDraftLibraryOpen}
              aria-controls="lesson-plan-draft-library"
              onClick={onOpenDraftLibrary}
            >
              <FileText size={17} aria-hidden="true" />
              Draft library
              <span className="planner-drafts-trigger-count">{draftLibraryCount}</span>
            </button>
          )}
        </div>

        {/* Right: Next / Continue */}
        <div className="nav-dock-right">
          {progressStepIndex < visibleSteps.length - 1 ? (
            <button
              type="button"
              className={`btn-dock-action btn-dock-next${activeStep === 4 && needsPerformanceIndicators ? ' is-indicator-required' : ''}`}
              disabled={
                isGenerating ||
                (activeStep === 3 && loadingTree) ||
                (!validByStep[activeStep] && !(activeStep === 4 && needsPerformanceIndicators))
              }
              aria-describedby={activeStep === 4 &&
                needsPerformanceIndicators &&
                showMissingPerformanceIndicatorError
                ? 'performance-required-notice'
                : undefined}
              aria-label={activeStep === 4 && needsPerformanceIndicators ? 'Add performance indicators to continue' : `Continue to ${nextStepLabel.toLowerCase()}`}
              onClick={() => {
                if (activeStep === 4 && needsPerformanceIndicators && onAddIndicatorsClick) {
                  playSound('tap');
                  navigator.vibrate?.(8);
                  onAddIndicatorsClick();
                  return;
                }
                if (nextStep) {
                  playSound('navigate');
                  navigator.vibrate?.(10);
                  goToStep(nextStep.id);
                }
              }}
            >
              <span>
                {activeStep === 4 && needsPerformanceIndicators
                  ? 'Add performance indicators'
                  : (isLearnerNotes && activeStep === 4)
                    ? 'Continue to review & generate'
                    : `Continue to ${nextStepLabel.toLowerCase()}`}
              </span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          ) : activeReviewError?.actionLabel && onRemediateReviewError && !isGenerating ? (
            <button
              type="button"
              className="btn-dock-action btn-dock-next is-indicator-required"
              onClick={() => {
                playSound('tap');
                navigator.vibrate?.(10);
                onRemediateReviewError(activeReviewError);
              }}
            >
              <Wrench size={16} aria-hidden="true" />
              <span>{activeReviewError.actionLabel}</span>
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
                      ? 'Generate lesson plan'
                      : docType === 'coverage_plan'
                        ? isExemplarCoveragePlan
                          ? 'Generate full exemplar coverage'
                          : 'Generate indicator-based lesson'
                        : 'Generate study notes'}
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
      </nav>
    </>
  );
}
