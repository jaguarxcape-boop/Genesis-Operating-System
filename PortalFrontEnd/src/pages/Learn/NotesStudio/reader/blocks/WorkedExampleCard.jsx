import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, FlaskConical } from 'lucide-react';
import NoteText from '../NoteText';

export default function WorkedExampleCard({
  example,
  heading = 'Worked Example',
  id,
  indexLabel,
  defaultExpanded = false,
}) {
  const [answerVisible, setAnswerVisible] = useState(defaultExpanded);
  const hasSteps = Array.isArray(example?.steps) && example.steps.length > 0;
  const hasAnswer = Boolean(example?.answer);
  const question = example?.question || (!hasSteps && !hasAnswer ? example?.raw : '');

  return (
    <article id={id} className="lns-card lns-worked-card" tabIndex={-1}>
      <header className="lns-section-header">
        <div className="lns-section-title-group">
          <span className="lns-section-icon is-worked" aria-hidden="true">
            <FlaskConical size={18} />
          </span>
          <div>
            {indexLabel && <span className="lns-eyebrow">{indexLabel}</span>}
            <h3><NoteText value={heading} /></h3>
          </div>
        </div>
      </header>

      <div className="lns-worked-body">
        {question && (
          <p className="lns-worked-question">
            <NoteText value={question} />
          </p>
        )}

        {hasSteps && (
          <ol className="lns-worked-steps">
            {example.steps.map((step, idx) => (
              <li key={idx}>
                <span className="lns-step-dot" aria-hidden="true">{idx + 1}</span>
                <div className="lns-step-copy"><NoteText value={step} /></div>
              </li>
            ))}
          </ol>
        )}

        {hasAnswer && (
          <div className="lns-worked-answer-wrap">
            <button
              type="button"
              className="lns-reveal-btn"
              aria-expanded={answerVisible}
              onClick={() => setAnswerVisible((prev) => !prev)}
            >
              {answerVisible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              <span>{answerVisible ? 'Hide final answer' : 'Try first, then reveal answer'}</span>
            </button>
            {answerVisible && (
              <div className="lns-worked-answer" role="region" aria-label="Worked example answer">
                <CheckCircle2 size={18} aria-hidden="true" />
                <div>
                  <span className="lns-answer-label">Final answer</span>
                  <p><NoteText value={example.answer} /></p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
