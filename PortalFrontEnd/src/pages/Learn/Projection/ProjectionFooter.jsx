import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function ProjectionFooter({
  currentIndex,
  totalQuestions,
  onPrev,
  onNext
}) {
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === totalQuestions - 1;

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

      {/* Center Slot: Stage Question Position */}
      <div className="projection-footer-center-slot">
        <div className="projection-footer-counter" aria-live="polite">
          <span>Question {currentIndex + 1} of {totalQuestions}</span>
        </div>
      </div>

      {/* Next Question Button */}
      <div className="projection-footer-nav-slot right">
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
