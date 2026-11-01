import React from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, RotateCcw, X, Clock } from 'lucide-react';
import './NetlifyErrorBar.css';

export default function NetlifyErrorBar({
  error,
  rateLimitNotice,
  rateLimitRemaining,
  onDismiss,
  onRetry,
  className = '',
}) {
  const isRateLimited = Boolean(rateLimitNotice && rateLimitRemaining > 0);
  const errorMessage = rateLimitNotice
    ? (isRateLimited
        ? 'Generation is temporarily paused because too many requests were sent at once.'
        : 'The wait is over, and you can continue whenever you’re ready.')
    : (typeof error === 'string' ? error : error?.message || null);

  if (!errorMessage) return null;

  const formatSeconds = (sec) => {
    const s = Math.max(0, Math.ceil(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
  };

  return createPortal(
    <div
      className={`netlify-error-bar ${className}`}
      role="alert"
      aria-live="assertive"
    >
      <div className="netlify-error-content">
        <div className="netlify-error-lead">
          <div className="netlify-error-icon-badge">
            <AlertCircle size={16} />
          </div>
          <span className="netlify-error-tag">
            {isRateLimited ? 'PAUSED' : 'ERROR'}
          </span>
        </div>

        <div className="netlify-error-text">
          <p className="netlify-error-message">{errorMessage}</p>
          {isRateLimited && (
            <span className="netlify-error-timer">
              <Clock size={13} />
              Retry in {formatSeconds(rateLimitRemaining)}
            </span>
          )}
        </div>
      </div>

      <div className="netlify-error-actions">
        {onRetry && !isRateLimited && (
          <button
            type="button"
            className="btn-netlify-retry"
            onClick={onRetry}
          >
            <RotateCcw size={13} />
            <span>Retry</span>
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            className="btn-netlify-dismiss"
            onClick={onDismiss}
            aria-label="Dismiss error"
          >
            <X size={15} />
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
