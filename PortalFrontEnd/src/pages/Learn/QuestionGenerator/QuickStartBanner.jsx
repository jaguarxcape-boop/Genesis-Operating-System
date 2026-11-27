import React from 'react';
import { ArrowDown, AlertCircle, RefreshCw, Sparkles, X } from 'lucide-react';
import './QuickStartBanner.css';

export default function QuickStartBanner({
  sampleInfo,
  onApplySample,
  onBrowseTopics,
  onDismiss,
}) {
  const {
    subject = 'Social Studies',
    level = 'JHS 2',
    code = 'B8.1.1.1.1',
    description = 'Examine water pollution as an environmental challenge',
    loading = false,
    error = null,
    onRetry = null,
  } = sampleInfo || {};

  return (
    <section className="quick-start-banner" aria-label="Quick start guide">
      <div className="quick-start-banner-header">
        <div className="quick-start-kicker-group">
          <span className="quick-start-badge">
            <Sparkles size={13} aria-hidden="true" />
            <span>QUICK START</span>
          </span>
          <span className="quick-start-tagline">Prepared Ghanaian Curriculum Example</span>
        </div>
        <button
          type="button"
          className="quick-start-dismiss-btn"
          onClick={onDismiss}
          aria-label="Dismiss quick start banner"
          title="Dismiss banner"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="quick-start-content">
        <h3 className="quick-start-title">Want to see how questions are generated?</h3>
        <p className="quick-start-desc">
          Test the generator with a sample topic from the NaCCA curriculum, or browse all topics to pick your own class.
        </p>

        {error ? (
          <div className="quick-start-error-box" role="alert">
            <AlertCircle size={16} className="quick-start-error-icon" aria-hidden="true" />
            <span className="quick-start-error-text">{error}</span>
            {onRetry && (
              <button
                type="button"
                className="quick-start-retry-btn"
                onClick={onRetry}
                disabled={loading}
              >
                <RefreshCw size={12} className={loading ? 'is-spinning' : ''} aria-hidden="true" />
                <span>Retry</span>
              </button>
            )}
          </div>
        ) : (
          <div className="quick-start-topic-card">
            <div className="quick-start-topic-pills">
              <span className="quick-start-topic-pill is-level">{level}</span>
              <span className="quick-start-topic-pill is-subject">{subject}</span>
              <span className="quick-start-topic-pill is-code">{code}</span>
            </div>
            <p className="quick-start-topic-desc">{description}</p>
          </div>
        )}

        <div className="quick-start-actions">
          <button
            type="button"
            className="quick-start-primary-btn"
            onClick={onApplySample}
            disabled={loading}
          >
            {loading ? (
              <>
                <RefreshCw size={15} className="is-spinning" aria-hidden="true" />
                <span>Loading topic…</span>
              </>
            ) : (
              <span>Use this sample topic</span>
            )}
          </button>

          <button
            type="button"
            className="quick-start-secondary-btn"
            onClick={onBrowseTopics}
          >
            <span>Browse all topics</span>
            <ArrowDown size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
