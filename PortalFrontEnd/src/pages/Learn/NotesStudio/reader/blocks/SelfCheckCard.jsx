import { CheckCircle2, ClipboardCheck, Eye, EyeOff, RotateCcw } from 'lucide-react';
import NoteText from '../NoteText';

export default function SelfCheckCard({
  questions = [],
  revealedMap = {},
  statusMap = {},
  onToggleReveal,
  onRevealAll,
  onHideAll,
  onSetStatus,
  id = 'self-check',
}) {
  if (!questions.length) return null;

  const anyAnswerExists = questions.some((q) => Boolean(q.answer));
  const allRevealed = anyAnswerExists && questions.every((q) => !q.answer || revealedMap[q.id]);
  const reviewedCount = questions.filter((q) => statusMap[q.id] === 'got_it').length;

  return (
    <article id={id} className="lns-card lns-selfcheck-card" tabIndex={-1}>
      <header className="lns-section-header lns-section-header--wrap">
        <div className="lns-section-title-group">
          <span className="lns-section-icon is-success" aria-hidden="true">
            <ClipboardCheck size={18} />
          </span>
          <div>
            <span className="lns-eyebrow">Active recall · {reviewedCount} of {questions.length} mastered</span>
            <h2>Test yourself</h2>
          </div>
        </div>
        {anyAnswerExists && (
          <button
            type="button"
            className="lns-icon-pill-btn"
            onClick={allRevealed ? onHideAll : onRevealAll}
          >
            {allRevealed ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            <span>{allRevealed ? 'Hide all answers' : 'Reveal all answers'}</span>
          </button>
        )}
      </header>

      <ol className="lns-selfcheck-list">
        {questions.map((item, idx) => {
          const isRevealed = Boolean(revealedMap[item.id]);
          const status = statusMap[item.id];
          return (
            <li
              key={item.id}
              id={`selfcheck-${item.id}`}
              className={`lns-selfcheck-item${status === 'got_it' ? ' is-got-it' : status === 'review' ? ' is-review' : ''}`}
            >
              <div className="lns-selfcheck-qrow">
                <span className="lns-step-dot" aria-hidden="true">{idx + 1}</span>
                <div className="lns-selfcheck-question">
                  <NoteText value={item.question} />
                </div>
              </div>

              <div className="lns-selfcheck-actions">
                {item.answer && (
                  <button
                    type="button"
                    className="lns-reveal-btn"
                    aria-expanded={isRevealed}
                    onClick={() => onToggleReveal(item.id)}
                  >
                    {isRevealed ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                    <span>{isRevealed ? 'Hide answer' : 'Show answer'}</span>
                  </button>
                )}
                <div className="lns-confidence-group" role="group" aria-label={`Confidence for question ${idx + 1}`}>
                  <button
                    type="button"
                    className={`lns-confidence-btn${status === 'got_it' ? ' is-selected is-got-it' : ''}`}
                    aria-pressed={status === 'got_it'}
                    onClick={() => onSetStatus(item.id, status === 'got_it' ? null : 'got_it')}
                  >
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span>Got it</span>
                  </button>
                  <button
                    type="button"
                    className={`lns-confidence-btn${status === 'review' ? ' is-selected is-review' : ''}`}
                    aria-pressed={status === 'review'}
                    onClick={() => onSetStatus(item.id, status === 'review' ? null : 'review')}
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                    <span>Review again</span>
                  </button>
                </div>
              </div>

              {item.answer && isRevealed && (
                <div className="lns-selfcheck-answer" role="region" aria-label={`Answer to question ${idx + 1}`}>
                  <span className="lns-answer-label">Suggested answer</span>
                  <p><NoteText value={item.answer} /></p>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </article>
  );
}
