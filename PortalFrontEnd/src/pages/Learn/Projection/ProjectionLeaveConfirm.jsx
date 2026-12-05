import { AlertTriangle } from 'lucide-react';

export default function ProjectionLeaveConfirm({
  mode,
  isTestSubmitted,
  isReviewMode,
  testAnswers,
  testSkipped,
  launchpad = false,
  onStay,
  onLeave,
  id = 'projection-leave-title',
}) {
  let description = 'Are you sure you want to leave classroom projection? Any active question session will close.';

  if (launchpad) {
    description = 'Are you sure you want to exit projection setup and return to the lesson view?';
  } else if (
    mode === 'test'
    && !isTestSubmitted
    && (Object.keys(testAnswers).length > 0 || Object.keys(testSkipped).length > 0)
  ) {
    description = 'Are you sure you want to exit? Your recorded test answers and progress will be lost.';
  } else if (isReviewMode) {
    description = 'Are you sure you want to finish reviewing and exit projection?';
  }

  return (
    <div
      className="projection-leave-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby={id}
    >
      <div className="projection-leave-modal">
        <div className="projection-leave-icon-wrap" aria-hidden="true">
          <AlertTriangle size={26} className="projection-leave-icon" />
        </div>
        <div className="projection-leave-body">
          <h3 id={id} className="projection-leave-title">
            Exit Projection Mode?
          </h3>
          <p className="projection-leave-desc">{description}</p>
        </div>
        <div className="projection-leave-actions">
          <button
            type="button"
            className="projection-leave-stay-btn"
            onClick={onStay}
            autoFocus
          >
            Stay in Projection
          </button>
          <button
            type="button"
            className="projection-leave-exit-btn"
            onClick={onLeave}
          >
            Leave Projection
          </button>
        </div>
      </div>
    </div>
  );
}
