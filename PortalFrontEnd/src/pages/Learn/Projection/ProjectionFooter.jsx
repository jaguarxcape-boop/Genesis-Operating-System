import { ChevronLeft, ChevronRight, Eye, EyeOff, Sparkles } from 'lucide-react';

export default function ProjectionFooter({
  currentIndex,
  totalQuestions,
  revealed,
  selectedOption,
  onPrev,
  onNext,
  onToggleReveal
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

      {/* Main Reveal / Stage Action Button */}
      <div className="projection-footer-center-slot">
        <button
          type="button"
          className={`projection-footer-reveal-btn ${revealed ? 'is-revealed' : ''}`}
          onClick={onToggleReveal}
          title="Reveal Correct Answer & Explanation (Enter)"
          aria-label={revealed ? 'Hide answer' : 'Reveal answer'}
        >
          {revealed ? (
            <>
              <EyeOff size={18} />
              <span>Hide Answer</span>
            </>
          ) : (
            <>
              {selectedOption ? <Sparkles size={18} /> : <Eye size={18} />}
              <span>{selectedOption ? `Confirm & Reveal (Option ${selectedOption})` : 'Reveal Answer (Enter)'}</span>
            </>
          )}
        </button>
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
