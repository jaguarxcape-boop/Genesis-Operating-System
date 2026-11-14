import React from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Info, RotateCcw, X, Clock } from 'lucide-react';
import './NetlifyErrorBar.css';

export default function NetlifyErrorBar({
  error,
  notice,
  rateLimitNotice,
  rateLimitRemaining,
  onDismiss,
  onRetry,
  noticeAction,
  className = '',
}) {
  const isRateLimited = Boolean(rateLimitNotice && rateLimitRemaining > 0);
  const isRateLimitNotice = Boolean(rateLimitNotice) && !isRateLimited;

  // A message can be an actual error, an informational notice, or a rate-limit pause.
  // Only one channel is shown at a time; error takes precedence over notice.
  const isError = Boolean(error);
  const isNotice = Boolean(notice) && !isError;
  const showRateLimit = (isRateLimited || isRateLimitNotice) && !isError && !isNotice;

  const message = showRateLimit
    ? isRateLimited
      ? 'Generation is temporarily paused because too many requests were sent at once.'
      : 'The wait is over, and you can continue whenever you’re ready.'
    : isError
      ? typeof error === 'string'
        ? error
        : error?.message || null
      : typeof notice === 'string'
        ? notice
        : notice?.message || null;

  if (!message) return null;

  const variant = isNotice ? 'notice' : 'error';
  const tag = isRateLimited ? 'PAUSED' : isNotice ? 'NOTICE' : 'ERROR';
  const showRetry = Boolean(onRetry) && variant === 'error' && !isRateLimited;

  const formatSeconds = (sec) => {
    const s = Math.max(0, Math.ceil(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
  };

  return createPortal(
    <div
      className={`netlify-error-bar netlify-error-bar--${variant} ${className}`}
      role="alert"
      aria-live="assertive"
    >
      <div className="netlify-error-content">
        <div className="netlify-error-lead">
          <div className="netlify-error-icon-badge">
            {isNotice ? <Info size={16} /> : <AlertCircle size={16} />}
          </div>
          <span className="netlify-error-tag">{tag}</span>
        </div>

        <div className="netlify-error-text">
          <p className="netlify-error-message">{message}</p>
          {isRateLimited && (
            <span className="netlify-error-timer">
              <Clock size={13} />
              Retry in {formatSeconds(rateLimitRemaining)}
            </span>
          )}
        </div>
      </div>

      <div className="netlify-error-actions">
        {showRetry && (
          <button
            type="button"
            className="btn-netlify-retry"
            onClick={onRetry}
          >
            <RotateCcw size={13} />
            <span>Retry</span>
          </button>
        )}
        {isNotice && noticeAction && (
          <button
            type="button"
            className="btn-netlify-retry"
            onClick={noticeAction.onClick}
            disabled={noticeAction.disabled}
          >
            {noticeAction.label}
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            className="btn-netlify-dismiss"
            onClick={onDismiss}
            aria-label="Dismiss"
          >
            <X size={15} />
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
