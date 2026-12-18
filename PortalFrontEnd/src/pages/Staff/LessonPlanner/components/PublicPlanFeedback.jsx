import React, { useEffect, useState } from 'react';
import { ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { submitPublicPlanFeedback } from '../../../../api/public/lessons';
import NetlifyErrorBar from './NetlifyErrorBar';

const REASONS = [
  ['accurate', 'Accurate and useful'],
  ['easy_to_use', 'Easy to use'],
  ['missing_detail', 'Missing detail'],
  ['incorrect', 'Inaccurate content'],
  ['other', 'Other'],
];

export default function PublicPlanFeedback({
  usageId,
  initialStatus = 'pending',
  initialHelpful = null,
  onStatusChange,
}) {
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState(initialStatus);
  const [helpful, setHelpful] = useState(initialHelpful);
  const [reason, setReason] = useState('');
  const [comment, setComment] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [failedSubmission, setFailedSubmission] = useState(null);
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    setStatus(initialStatus);
    setHelpful(initialHelpful);
    if (initialStatus === 'pending' && usageId) {
      const timer = window.setTimeout(() => setVisible(true), 10000);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [initialHelpful, initialStatus, usageId]);

  const setAndPersistStatus = (nextStatus, rating = helpful) => {
    setStatus(nextStatus);
    onStatusChange?.(nextStatus, rating);
  };

  const dismiss = () => {
    setAndPersistStatus('dismissed');
    setVisible(false);
  };

  const submit = async (rating, details = false) => {
    if (!usageId || isSaving) return;
    setIsSaving(true);
    setError('');
    setFailedSubmission(null);
    try {
      await submitPublicPlanFeedback({
        generation_id: usageId,
        helpful: rating,
        reason: details ? reason : '',
        comment: details ? comment : '',
      });
      setHelpful(rating);
      setAndPersistStatus('submitted', rating);
      if (!details) setShowDetails(false);
    } catch (submitError) {
      console.error('Failed to submit anonymous lesson-plan feedback:', submitError);
      setError(submitError.message || 'Feedback could not be sent. Please try again.');
      setFailedSubmission({ rating, details });
    } finally {
      setIsSaving(false);
    }
  };

  if (!usageId || status === 'dismissed' || (!visible && status !== 'submitted')) return null;

  return (
    <section className="public-plan-feedback no-print" aria-label="Plan feedback">
      {status === 'submitted' ? (
        <>
          <div className="public-plan-feedback-thanks" role="status">
            Thank you for helping us improve the learner planner.
          </div>
          {!showDetails ? (
            <button
              type="button"
              className="public-plan-feedback-link"
              onClick={() => setShowDetails(true)}
            >
              Add an optional detail
            </button>
          ) : (
            <FeedbackDetails
              reason={reason}
              comment={comment}
              isSaving={isSaving}
              error={error}
              onReasonChange={setReason}
              onCommentChange={setComment}
              onSubmit={() => submit(helpful, true)}
              onDismiss={() => setShowDetails(false)}
            />
          )}
        </>
      ) : (
        <>
          <div className="public-plan-feedback-heading">
            <div>
              <strong>Was this plan useful?</strong>
              <span>Your quick, anonymous rating helps us improve.</span>
            </div>
            <button type="button" onClick={dismiss} aria-label="Dismiss feedback prompt">
              <X size={16} />
            </button>
          </div>
          <div className="public-plan-feedback-actions">
            <button type="button" disabled={isSaving} onClick={() => submit(true)}>
              <ThumbsUp size={16} /> Yes
            </button>
            <button type="button" disabled={isSaving} onClick={() => submit(false)}>
              <ThumbsDown size={16} /> Not yet
            </button>
          </div>
          {error && (
            <NetlifyErrorBar
              inline
              error={error}
              primaryAction={{
                label: 'Retry feedback',
                onClick: () => submit(failedSubmission?.rating ?? false, Boolean(failedSubmission?.details)),
                disabled: isSaving,
              }}
            />
          )}
        </>
      )}
    </section>
  );
}

function FeedbackDetails({
  reason,
  comment,
  isSaving,
  error,
  onReasonChange,
  onCommentChange,
  onSubmit,
  onDismiss,
}) {
  return (
    <div className="public-plan-feedback-details">
      <label htmlFor="public-plan-feedback-reason">What could we improve? (optional)</label>
      <select
        id="public-plan-feedback-reason"
        value={reason}
        onChange={(event) => onReasonChange(event.target.value)}
      >
        <option value="">Choose a reason</option>
        {REASONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <label htmlFor="public-plan-feedback-comment">Anything else? (optional)</label>
      <textarea
        id="public-plan-feedback-comment"
        value={comment}
        maxLength={1000}
        rows={3}
        onChange={(event) => onCommentChange(event.target.value)}
        placeholder="Please don't include names or personal information."
      />
      {error && (
        <NetlifyErrorBar
          inline
          error={error}
          primaryAction={{
            label: 'Retry feedback',
            onClick: () => submit(failedSubmission?.rating ?? helpful ?? false, Boolean(failedSubmission?.details)),
            disabled: isSaving,
          }}
        />
      )}
      <div className="public-plan-feedback-actions">
        <button type="button" disabled={isSaving} onClick={onSubmit}>
          {isSaving ? 'Sending…' : 'Send detail'}
        </button>
        <button type="button" onClick={onDismiss}>No thanks</button>
      </div>
    </div>
  );
}
