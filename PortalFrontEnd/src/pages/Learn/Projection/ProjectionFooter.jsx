import { ChevronLeft, ChevronRight, CheckCircle, FileCheck, ArrowLeft } from 'lucide-react';

export default function ProjectionFooter({
  currentIndex,
  totalQuestions,
  onPrev,
  onNext,
  // Three Modes Props
  mode = 'interactive',
  isReviewMode = false,
  onBackToSummary,
  canSubmitTest = false,
  unresolvedCount = 0,
  onSubmitTest
}) {
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === totalQuestions - 1;
  const isTest = mode === 'test';

  return (
    <footer className="projection-smart-footer">
      {/* Previous Question Button */}
      <div className="projection-footer-nav-slot left">
        <button
          type="button"
          className="projection-footer-nav-btn"
          onClick={onPrev}
          disabled={isFirst}
          title="Previous Question (← or PageUp)"
          aria-label="Previous question"
        >
          <ChevronLeft size={20} />
          <span>Previous</span>
        </button>
      </div>

      {/* Center Slot: Stage Question Position & Back to Summary if in Review */}
      <div className="projection-footer-center-slot">
        {isReviewMode ? (
          <button
            type="button"
            className="projection-footer-summary-return-btn"
            onClick={onBackToSummary}
            title="Return to overall score summary"
          >
            <ArrowLeft size={15} />
            <span>Back to Scorecard</span>
          </button>
        ) : (
          <div className="projection-footer-counter" aria-live="polite">
            <span>Question {currentIndex + 1} of {totalQuestions}</span>
          </div>
        )}
      </div>

      {/* Right Slot: Next Question Button & Test Submit Button */}
      <div className="projection-footer-nav-slot right">
        {isTest && !isReviewMode && onSubmitTest && (
          <button
            type="button"
            className={`projection-footer-submit-btn ${canSubmitTest ? 'is-ready' : 'is-disabled'}`}
            onClick={onSubmitTest}
            title={
              canSubmitTest
                ? 'Submit test and reveal score summary (Enter on last question)'
                : `Cannot submit: ${unresolvedCount} questions still need an answer or "I don't know" skip`
            }
            aria-label={
              canSubmitTest
                ? 'Submit completed test'
                : `Submit test disabled. ${unresolvedCount} questions remaining.`
            }
          >
            <CheckCircle size={17} />
            <span>
              {canSubmitTest
                ? 'Submit Test'
                : `Submit (${unresolvedCount} left)`}
            </span>
          </button>
        )}

        <button
          type="button"
          className="projection-footer-nav-btn is-next"
          onClick={onNext}
          disabled={isLast}
          title="Next Question (→, Space, or PageDown)"
          aria-label="Next question"
        >
          <span>Next</span>
          <ChevronRight size={20} />
        </button>
      </div>
    </footer>
  );
}
