import { useId, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Loader2,
  Scale,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import MathContent from '../MathContent';
import AIGeneratedNotice from './AIGeneratedNotice';
import { challengeAnswer, isAnswerChallengeEnabled, respondToChallenge } from './challengeApi';
import './AnswerChallenge.css';

const VERDICT_META = {
  original_correct: {
    title: 'AI was right',
    Icon: CheckCircle2,
  },
  learner_correct: {
    title: 'You were right!',
    Icon: CheckCircle2,
  },
  question_flawed: {
    title: 'Question is flawed',
    Icon: AlertTriangle,
  },
  inconclusive: {
    title: "Couldn't verify",
    Icon: HelpCircle,
  },
};

function normalizeSourceList(sources) {
  return Array.isArray(sources) ? sources : [];
}

/**
 * Shared post-reveal panel that lets a learner challenge a revealed answer.
 * Enforces one challenge per question per session once a verdict is stored.
 */
export default function AnswerChallengePanel({
  question,
  selectedOption,
  subject = '',
  classLevel = '',
  indicatorCode = '',
  indicatorDescription = '',
  generationId = null,
  initialResult = null,
  onResult,
  onStillDisagree,
}) {
  const reasonId = useId();
  const [step, setStep] = useState(initialResult ? 'verdict' : 'idle');
  const [reason, setReason] = useState('');
  const [result, setResult] = useState(initialResult);
  const [error, setError] = useState('');
  const [responseState, setResponseState] = useState(
    initialResult?.learner_accepted === true
      ? 'accepted'
      : initialResult?.learner_accepted === false
        ? 'disagreed'
        : '',
  );
  const [responding, setResponding] = useState(false);

  const enabled = isAnswerChallengeEnabled();
  const isSubjective = Array.isArray(question?.sub_questions);
  if (!enabled || !selectedOption || !question?.options || isSubjective) {
    return null;
  }

  const activeResult = result || initialResult;
  const sources = normalizeSourceList(activeResult?.sources);
  const sourceNumberById = new Map(sources.map((src, idx) => [src.id, idx + 1]));

  async function handleSubmit(event) {
    event?.preventDefault();
    setError('');
    setStep('checking');
    try {
      const data = await challengeAnswer({
        subject: subject || 'General',
        class_level: classLevel || '',
        indicator_code: indicatorCode || question.indicator_code || '',
        indicator_description: indicatorDescription || '',
        question_text: question.question_text,
        options: question.options,
        selected_option: selectedOption,
        correct_answer: question.correct_answer,
        explanation: question.explanation || '',
        learner_reason: reason.trim(),
        ...(generationId ? { generation_id: generationId } : {}),
      });
      setResult(data);
      setStep('verdict');
      onResult?.(data);
    } catch (err) {
      setError(err?.message || 'Could not verify this answer right now. Please try again.');
      setStep('compose');
    }
  }

  async function handleFollowUp(accepted) {
    if (!activeResult?.challenge_id) {
      setResponseState(accepted ? 'accepted' : 'disagreed');
      if (!accepted) onStillDisagree?.();
      return;
    }
    setResponding(true);
    setError('');
    try {
      await respondToChallenge(activeResult.challenge_id, {
        accepted,
        comment: accepted ? '' : reason.trim(),
      });
      const updated = { ...activeResult, learner_accepted: accepted };
      setResult(updated);
      onResult?.(updated);
      setResponseState(accepted ? 'accepted' : 'disagreed');
      if (!accepted) onStillDisagree?.();
    } catch (err) {
      setError(err?.message || 'Could not save your response. Please try again.');
    } finally {
      setResponding(false);
    }
  }

  if (activeResult) {
    const meta = VERDICT_META[activeResult.verdict] || VERDICT_META.inconclusive;
    const VerdictIcon = meta.Icon;
    const evidence = Array.isArray(activeResult.evidence) ? activeResult.evidence : [];
    const isWorkedSolution = activeResult.evidence_type === 'worked_solution';

    return (
      <section
        className="ai-challenge-scope ai-challenge"
        aria-label="Answer challenge verdict"
        aria-live="polite"
      >
        <div className={`ai-challenge-verdict ai-challenge-verdict--${activeResult.verdict}`}>
          <div className="ai-challenge-verdict-head">
            <VerdictIcon size={18} aria-hidden="true" />
            <h4 className="ai-challenge-verdict-title">{meta.title}</h4>
            {activeResult.confidence && (
              <span className="ai-challenge-confidence">
                {activeResult.confidence} confidence
              </span>
            )}
            <span className="ai-challenge-confidence">
              {isWorkedSolution ? 'Worked maths check' : 'Search-grounded check'}
            </span>
          </div>

          <p className="ai-challenge-summary">
            <MathContent>{activeResult.summary}</MathContent>
          </p>

          {isWorkedSolution && activeResult.worked_solution && (
            <div>
              <h5 className="ai-challenge-subhead">Working</h5>
              <pre className="ai-challenge-working">{activeResult.worked_solution}</pre>
            </div>
          )}

          {!isWorkedSolution && evidence.length > 0 && (
            <div>
              <h5 className="ai-challenge-subhead">Evidence</h5>
              <ol className="ai-challenge-evidence">
                {evidence.map((item, idx) => (
                  <li key={idx}>
                    <span>
                      <MathContent>{item.point}</MathContent>
                    </span>
                    {Array.isArray(item.source_ids) &&
                      item.source_ids
                        .filter((sid) => sourceNumberById.has(sid))
                        .map((sid) => (
                          <span key={sid} className="ai-challenge-cite">
                            [{sourceNumberById.get(sid)}]
                          </span>
                        ))}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {sources.length > 0 && (
            <div>
              <h5 className="ai-challenge-subhead">Sources</h5>
              <ol className="ai-challenge-sources">
                {sources.map((src) => (
                  <li key={src.id}>
                    <a href={src.url} target="_blank" rel="noopener noreferrer">
                      {src.title || src.domain}
                      {' '}
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                    {src.domain && <span className="ai-challenge-domain">({src.domain})</span>}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {error && (
            <p className="ai-challenge-error" role="alert">
              {error}
            </p>
          )}

          {responseState === 'accepted' ? (
            <p className="ai-challenge-hint" role="status">
              Thanks for letting us know this check helped.
            </p>
          ) : responseState === 'disagreed' ? (
            <p className="ai-challenge-hint" role="status">
              Recorded. This question has been flagged for review.
            </p>
          ) : (
            <div className="ai-challenge-row">
              <button
                type="button"
                className="ai-challenge-btn"
                disabled={responding}
                onClick={() => handleFollowUp(true)}
              >
                <ThumbsUp size={15} aria-hidden="true" />
                <span>Got it</span>
              </button>
              <button
                type="button"
                className="ai-challenge-btn"
                disabled={responding}
                onClick={() => handleFollowUp(false)}
              >
                <ThumbsDown size={15} aria-hidden="true" />
                <span>I still disagree</span>
              </button>
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="ai-challenge-scope ai-challenge" aria-label="Challenge AI answer">
      {step === 'idle' && (
        <div className="ai-challenge-row">
          <AIGeneratedNotice variant="inline" />
          <button
            type="button"
            className="ai-challenge-btn"
            onClick={() => {
              setError('');
              setStep('compose');
            }}
          >
            <Scale size={16} aria-hidden="true" />
            <span>Challenge AI</span>
          </button>
        </div>
      )}

      {step === 'compose' && (
        <form onSubmit={handleSubmit} className="ai-challenge" style={{ marginTop: 0, paddingTop: 0, borderTop: 'none' }}>
          <label htmlFor={reasonId} className="ai-challenge-label">
            Why do you think this answer is wrong? (optional)
          </label>
          <textarea
            id={reasonId}
            className="ai-challenge-textarea"
            maxLength={400}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Share a quick reason or what you learned in class..."
          />
          <p className="ai-challenge-hint">
            We will re-check the question using maths calculation or trusted search sources.
          </p>
          {error && (
            <p className="ai-challenge-error" role="alert">
              {error}
            </p>
          )}
          <div className="ai-challenge-row">
            <button type="submit" className="ai-challenge-btn ai-challenge-btn--primary">
              <Scale size={16} aria-hidden="true" />
              <span>Check with sources</span>
            </button>
            <button
              type="button"
              className="ai-challenge-btn"
              onClick={() => {
                setError('');
                setStep('idle');
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {step === 'checking' && (
        <p className="ai-challenge-status" role="status" aria-live="polite">
          <Loader2 size={16} className="ai-challenge-spinner" aria-hidden="true" />
          <span>Searching trusted sources…</span>
        </p>
      )}
    </section>
  );
}
