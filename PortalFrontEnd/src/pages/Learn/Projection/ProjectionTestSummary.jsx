import {
  Trophy,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Clock,
  RotateCcw,
  Presentation,
  ArrowRight,
  Sparkles,
  X,
  LogOut
} from 'lucide-react';

function getGradeTier(percentage) {
  if (percentage >= 80) {
    return { label: 'Grade 1 — Distinction', class: 'is-distinction', glow: 'emerald' };
  }
  if (percentage >= 70) {
    return { label: 'Grade 2 — Higher Credit', class: 'is-credit-high', glow: 'cyan' };
  }
  if (percentage >= 60) {
    return { label: 'Grade 3 — Credit', class: 'is-credit', glow: 'cyan' };
  }
  if (percentage >= 50) {
    return { label: 'Grade 4 — Pass', class: 'is-pass', glow: 'amber' };
  }
  return { label: 'Grade 5 — Needs Revision', class: 'is-needs-review', glow: 'rose' };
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

  let correctCount = 0;
  let incorrectCount = 0;
  let skippedCount = 0;

  const results = questions.map((q, idx) => {
    const selected = testAnswers[idx];
    const skipped = Boolean(testSkipped[idx]);
    const isCorrect = !skipped && selected === q.correct_answer;

    if (skipped) {
      skippedCount += 1;
    } else if (isCorrect) {
      correctCount += 1;
    } else {
      incorrectCount += 1;
    }

    return {
      index: idx,
      question: q,
      selected,
      skipped,
      isCorrect,
      correctAnswer: q.correct_answer
    };
  });

  const percentage = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  const grade = getGradeTier(percentage);

  const minutes = Math.floor(durationSeconds / 60);
  const seconds = durationSeconds % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  return (
    <div className="projection-test-summary-overlay" role="dialog" aria-modal="true" aria-labelledby="summary-stage-title">
      <div className="projection-test-summary-container">
        {/* Top Header */}
        <div className="projection-summary-header">
          <div className="projection-summary-kicker">
            <Trophy size={18} className="projection-summary-kicker-icon" />
            <span>TEST COMPLETED &amp; EVALUATED</span>
          </div>
          <button
            type="button"
            className="projection-summary-close-btn"
            onClick={onClose}
            aria-label="Close test summary"
            title="Close summary"
          >
            <X size={20} />
          </button>
        </div>

        {/* Hero Score & Performance Tier */}
        <div className="projection-summary-hero">
          <div className="projection-summary-score-dial">
            <span className="projection-summary-percentage">{percentage}%</span>
            <span className="projection-summary-score-fraction">
              {correctCount} / {total} Correct
            </span>
          </div>

          <div className="projection-summary-meta">
            <h2 id="summary-stage-title" className="projection-summary-title">
              Class Performance Summary
            </h2>
            <div className={`projection-summary-grade-badge ${grade.class}`}>
              <Sparkles size={14} />
              <span>{grade.label}</span>
            </div>
            <p className="projection-summary-subtext">
              Assessment finished in <strong>{formattedTime}</strong>. All questions have been verified against the official answer keys.
            </p>
          </div>
        </div>

        {/* KPI Metrics Breakdown */}
        <div className="projection-summary-kpi-grid">
          <div className="projection-summary-kpi-card is-correct">
            <div className="projection-kpi-icon-wrap">
              <CheckCircle2 size={20} />
            </div>
            <div className="projection-kpi-data">
              <strong className="projection-kpi-val">{correctCount}</strong>
              <span className="projection-kpi-label">Correct Answers</span>
            </div>
          </div>

          <div className="projection-summary-kpi-card is-incorrect">
            <div className="projection-kpi-icon-wrap">
              <XCircle size={20} />
            </div>
            <div className="projection-kpi-data">
              <strong className="projection-kpi-val">{incorrectCount}</strong>
              <span className="projection-kpi-label">Incorrect Answers</span>
            </div>
          </div>

          <div className="projection-summary-kpi-card is-skipped">
            <div className="projection-kpi-icon-wrap">
              <HelpCircle size={20} />
            </div>
            <div className="projection-kpi-data">
              <strong className="projection-kpi-val">{skippedCount}</strong>
              <span className="projection-kpi-label">Skipped (Don't Know)</span>
            </div>
          </div>

          <div className="projection-summary-kpi-card is-time">
            <div className="projection-kpi-icon-wrap">
              <Clock size={20} />
            </div>
            <div className="projection-kpi-data">
              <strong className="projection-kpi-val">{formattedTime}</strong>
              <span className="projection-kpi-label">Total Time Elapsed</span>
            </div>
          </div>
        </div>

        {/* Question Matrix Breakdown */}
        <div className="projection-summary-matrix-section">
          <div className="projection-matrix-section-header">
            <h4>Question Breakdown &amp; Direct Jump</h4>
            <span className="projection-matrix-hint">Click any question to inspect explanation</span>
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
                  title={`Question ${r.index + 1}: ${
                    r.skipped
                      ? 'Skipped'
                      : r.isCorrect
                        ? `Correct (Option ${r.selected})`
                        : `Incorrect (Chose ${r.selected}, Answer ${r.correctAnswer})`
                  }`}
                  aria-label={`Jump to review question ${r.index + 1}`}
                >
                  <span className="matrix-item-num">Q{r.index + 1}</span>
                  <span className="matrix-item-state">
                    {r.skipped ? (
                      <HelpCircle size={14} />
                    ) : r.isCorrect ? (
                      <CheckCircle2 size={14} />
                    ) : (
                      <XCircle size={14} />
                    )}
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
            title="Walk class through answers step-by-step with explanations unlocked"
          >
            <span>Walk Class Through Answers</span>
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
              className="projection-summary-btn-secondary"
              onClick={onChangeMode || onSwitchToInteractive}
              title="Return to mode selection"
            >
              <Presentation size={16} />
              <span>Change Mode</span>
            </button>
            <button
              type="button"
              className="projection-summary-btn-secondary"
              onClick={onClose}
              title="End this test session"
            >
              <LogOut size={16} />
              <span>End Test</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
