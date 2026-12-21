import { Info } from 'lucide-react';
import { isAnswerChallengeEnabled } from './challengeApi';
import './AnswerChallenge.css';

const MESSAGES = {
  learner: (
    <>
      <strong>AI-generated questions.</strong> AI can make mistakes. If you think an answer is wrong, tap{' '}
      <strong>Challenge AI</strong> after checking your answer.
    </>
  ),
  learnerNoChallenge: (
    <>
      <strong>AI-generated questions.</strong> AI can make mistakes.
    </>
  ),
  teacher: (
    <>
      <strong>AI-generated.</strong> Review answers before sharing with learners.
    </>
  ),
  inline: <>AI can make mistakes. Think this answer is wrong?</>,
};

/**
 * Low-key transparency note shown wherever AI-generated questions appear.
 *
 * variant: 'learner' (practice / projection header), 'teacher' (review step),
 *          or 'inline' (beside the Challenge AI action).
 */
export default function AIGeneratedNotice({ variant = 'learner', banner = false, className = '' }) {
  const message =
    variant === 'learner' && !isAnswerChallengeEnabled()
      ? MESSAGES.learnerNoChallenge
      : MESSAGES[variant] || MESSAGES.learner;
  return (
    <p
      role="note"
      className={`ai-challenge-scope ai-generated-notice${banner ? ' ai-generated-notice--banner' : ''} ${className}`.trim()}
    >
      <Info size={15} aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}
