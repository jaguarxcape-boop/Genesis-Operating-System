import { CheckCircle2, ChevronRight, LogOut, RotateCcw } from 'lucide-react';

export default function ProjectionInteractiveCompletion({
  totalQuestions,
  completionHeadingRef,
  nextIndicator,
  onRestart,
  onEnd,
  onNextIndicator,
}) {
  return (
    <section
      className="projection-interactive-completion-screen"
      aria-labelledby="projection-interactive-completion-title"
    >
      <div className="projection-interactive-completion-icon" aria-hidden="true">
        <CheckCircle2 size={32} />
      </div>
      <span className="projection-interactive-completion-kicker">SESSION COMPLETE</span>
      <h1
        ref={completionHeadingRef}
        id="projection-interactive-completion-title"
        tabIndex={-1}
      >
        You have finished the set
      </h1>
      <p className="projection-interactive-completion-copy">
        You completed {totalQuestions} question{totalQuestions === 1 ? '' : 's'}.
        Restart the set to try again, or end this session.
      </p>
      <div className="projection-interactive-completion-actions">
        <button type="button" className="projection-completion-restart" onClick={onRestart}>
          <RotateCcw size={17} aria-hidden="true" />
          <span>Restart questions</span>
        </button>
        <button type="button" className="projection-completion-end" onClick={onEnd}>
          <LogOut size={17} aria-hidden="true" />
          <span>End session</span>
        </button>
      </div>
      {nextIndicator && (
        <button
          type="button"
          className="projection-completion-next"
          onClick={onNextIndicator}
        >
          Prepare next indicator: {nextIndicator.code}
          <ChevronRight size={16} />
        </button>
      )}
    </section>
  );
}
