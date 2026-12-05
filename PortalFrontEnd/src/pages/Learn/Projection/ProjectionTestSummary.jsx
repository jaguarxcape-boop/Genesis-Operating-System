import {
  Trophy,
  CheckCircle2,
  XCircle,
  HelpCircle,
  RotateCcw,
  Presentation,
  ArrowRight,
  Sparkles,
  LogOut
} from 'lucide-react';

function getGradeTier(percentage) {
  if (percentage >= 80) {
    return { label: 'Distinction', class: 'is-distinction' };
  }
  if (percentage >= 70) {
    return { label: 'Higher Credit', class: 'is-credit-high' };
  }
  if (percentage >= 60) {
    return { label: 'Credit', class: 'is-credit' };
  }
  if (percentage >= 50) {
    return { label: 'Pass', class: 'is-pass' };
  }
  return { label: 'Needs revision', class: 'is-needs-review' };
}

export default function ProjectionTestSummary({
  questions,
  testAnswers,
  testSkipped,
  durationSeconds = 0,
  onStartReview,
  onRetakeTest,
  onChangeMode,
  onSwitchToInteractive,
  onClose
}) {
  const total = questions.length;

  const results = questions.map((q, idx) => {
    const selected = testAnswers[idx];
    const skipped = Boolean(testSkipped[idx]);
    const isCorrect = !skipped && selected === q.correct_answer;

    return {
      index: idx,
      skipped,
      isCorrect
    };
  });

  const correctCount = results.filter((result) => result.isCorrect).length;
  const skippedCount = results.filter((result) => result.skipped).length;
  const incorrectCount = total - correctCount - skippedCount;
  const percentage = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  const grade = getGradeTier(percentage);

  const minutes = Math.floor(durationSeconds / 60);
  const seconds = durationSeconds % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  return (
    <div
      className="projection-test-summary-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="summary-stage-title"
      aria-describedby="summary-result-description"
    >
      <div className="projection-test-summary-container">
        {/* Top Header */}
        <div className="projection-summary-header">
          <div className="projection-summary-kicker">
            <Trophy size={18} className="projection-summary-kicker-icon" aria-hidden="true" />
            <span>TEST RESULTS</span>
          </div>
          <button
            type="button"
            className="projection-summary-end-btn"
            onClick={onClose}
            title="End the test and leave this summary"
          >
            <LogOut size={16} aria-hidden="true" />
            <span>End test</span>
          </button>
        </div>

        {/* Hero Score & Performance Tier */}
        <div className="projection-summary-hero">
          <div
            className="projection-summary-score-dial"
            role="img"
            aria-label={`${percentage} percent, ${correctCount} of ${total} correct`}
          >
            <span className="projection-summary-percentage">{percentage}%</span>
            <span className="projection-summary-score-fraction">
              {correctCount} / {total} Correct
            </span>
          </div>

          <div className="projection-summary-meta">
            <h2 id="summary-stage-title" className="projection-summary-title">
              You got {correctCount} of {total} correct
            </h2>
            <div className={`projection-summary-grade-badge ${grade.class}`}>
              <Sparkles size={14} aria-hidden="true" />
              <span>{grade.label}</span>
            </div>
            <p id="summary-result-description" className="projection-summary-subtext">
              Skipped answers are separate from incorrect answers.
              <span className="projection-summary-time"> Finished in {formattedTime}.</span>
            </p>
          </div>
        </div>

        {/* Answer status counts */}
        <div className="projection-summary-kpi-grid">
          <div className="projection-summary-kpi-card is-correct">
            <div className="projection-kpi-data">
              <strong className="projection-kpi-val">{correctCount}</strong>
              <span className="projection-kpi-label">Correct</span>
            </div>
          </div>

          <div className="projection-summary-kpi-card is-incorrect">
            <div className="projection-kpi-data">
              <strong className="projection-kpi-val">{incorrectCount}</strong>
              <span className="projection-kpi-label">Incorrect</span>
            </div>
          </div>

          <div className="projection-summary-kpi-card is-skipped">
            <div className="projection-kpi-data">
              <strong className="projection-kpi-val">{skippedCount}</strong>
              <span className="projection-kpi-label">Skipped</span>
            </div>
          </div>
        </div>

        {/* Question Matrix Breakdown */}
        <div className="projection-summary-matrix-section">
          <div className="projection-matrix-section-header">
            <h3>Review each question</h3>
            <span className="projection-matrix-hint">Select a question to see its answer and explanation</span>
          </div>

          <div className="projection-summary-matrix-grid">
            {results.map((r) => {
              const statusClass = r.skipped
                ? 'is-skipped'
                : r.isCorrect
                  ? 'is-correct'
                  : 'is-incorrect';

              return (
                <button
                  key={r.index}
                  type="button"
                  className={`projection-summary-matrix-item ${statusClass}`}
                  onClick={() => onStartReview(r.index)}
                  aria-label={`Review question ${r.index + 1}: ${
                    r.skipped ? 'skipped' : r.isCorrect ? 'correct' : 'incorrect'
                  }`}
                >
                  <span className="matrix-item-num">Q{r.index + 1}</span>
                  <span className="matrix-item-state" aria-hidden="true">
                    {r.skipped ? (
                      <HelpCircle size={14} />
                    ) : r.isCorrect ? (
                      <CheckCircle2 size={14} />
                    ) : (
                      <XCircle size={14} />
                    )}
                  </span>
                  <span className="matrix-item-status">
                    {r.skipped ? 'Skipped' : r.isCorrect ? 'Correct' : 'Incorrect'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Action Controls */}
        <div className="projection-summary-actions-bar">
          <button
            type="button"
            className="projection-summary-primary-btn"
            onClick={() => onStartReview(0)}
            title="Step through the answers and explanations"
          >
            <span>Review answers</span>
            <ArrowRight size={18} />
          </button>

          <div className="projection-summary-secondary-actions">
            <button
              type="button"
              className="projection-summary-btn-secondary"
              onClick={onRetakeTest}
              title="Reset answers and retake this test"
            >
              <RotateCcw size={16} />
              <span>Retake Test</span>
            </button>

            <button
              type="button"
              className="projection-summary-btn-tertiary"
              onClick={onChangeMode || onSwitchToInteractive}
              title="Return to mode selection"
            >
              <Presentation size={16} />
              <span>Choose another mode</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
