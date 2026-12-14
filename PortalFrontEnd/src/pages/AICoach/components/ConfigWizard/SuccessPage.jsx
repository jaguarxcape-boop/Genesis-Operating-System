import React from 'react';
import styles from '../../styles/components.module.css';

/**
 * Success Page: Generation Started
 * Displays batch ID and next steps
 */
export default function SuccessPage({
  batchId,
  quantity,
  indicator,
  onViewLibrary,
}) {
  const [copied, setCopied] = React.useState(false);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(batchId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div style={{ textAlign: 'center', paddingTop: '20px' }}>
      {/* Success Icon */}
      <div
        style={{
          width: '80px',
          height: '80px',
          margin: '0 auto 24px',
          background: 'var(--learn-accent-soft)',
          borderRadius: '50%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '40px',
        }}
      >
        ✓
      </div>

      <h2 style={{ margin: '0 0 12px 0', fontSize: 'var(--text-xl)', fontWeight: '700' }}>
        Generation Started!
      </h2>

      <p style={{ margin: '0 0 32px 0', color: 'var(--learn-muted)', fontSize: 'var(--text-base)' }}>
        Your {quantity} {quantity === 1 ? 'question is' : 'questions are'} being generated
      </p>

      {/* Batch Info Card */}
      <div
        style={{
          padding: '24px',
          background: 'var(--learn-surface-raised)',
          borderRadius: '12px',
          marginBottom: '32px',
          border: '1px solid var(--learn-border)',
        }}
      >
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--learn-muted)', marginBottom: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Batch ID
        </div>
        <div
          style={{
            display: 'flex',
            gap: '12px',
            alignItems: 'center',
            marginBottom: '20px',
          }}
        >
          <code
            style={{
              flex: 1,
              padding: '12px',
              background: 'var(--learn-surface)',
              borderRadius: '6px',
              fontFamily: 'monospace',
              fontSize: 'var(--text-sm)',
              wordBreak: 'break-all',
              color: 'var(--learn-accent)',
            }}
          >
            {batchId}
          </code>
          <button
            onClick={copyToClipboard}
            style={{
              padding: '12px 16px',
              background: 'var(--learn-accent)',
              color: 'var(--learn-bg)',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: 'var(--text-sm)',
              transition: 'all var(--duration-base) var(--ease-out)',
              whiteSpace: 'nowrap',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
            }}
            aria-label={copied ? 'Copied!' : 'Copy batch ID'}
          >
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>

        <div
          style={{
            textAlign: 'left',
            padding: '16px',
            background: 'var(--learn-surface)',
            borderRadius: '8px',
            fontSize: 'var(--text-sm)',
          }}
        >
          <div style={{ marginBottom: '12px' }}>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--learn-muted)', fontWeight: '600', marginBottom: '4px' }}>
              INDICATOR
            </div>
            <div style={{ color: 'var(--learn-text)' }}>
              {indicator?.name}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--learn-muted)', fontWeight: '600', marginBottom: '4px' }}>
              QUESTIONS QUEUED
            </div>
            <div style={{ color: 'var(--learn-text)' }}>
              {quantity} {quantity === 1 ? 'question' : 'questions'} will be generated
            </div>
          </div>
        </div>
      </div>

      {/* Info Box */}
      <div
        style={{
          padding: '16px',
          background: 'var(--learn-accent-soft)',
          borderRadius: '8px',
          borderLeft: '4px solid var(--learn-accent)',
          marginBottom: '32px',
          textAlign: 'left',
        }}
      >
        <h4 style={{ margin: '0 0 12px 0', fontSize: 'var(--text-base)', fontWeight: '600' }}>
          What happens next?
        </h4>
        <ul style={{ margin: 0, paddingLeft: '20px', color: 'var(--learn-text)', fontSize: 'var(--text-sm)' }}>
          <li>Questions are generated using AI powered by your configuration</li>
          <li>Each question undergoes WAEC quality validation</li>
          <li>Questions appear in your library when generation is complete</li>
          <li>You can edit and approve questions before using them</li>
        </ul>
      </div>

      {/* CTA Button */}
      <button
        onClick={onViewLibrary}
        style={{
          padding: '14px 28px',
          background: 'var(--learn-accent)',
          color: 'var(--learn-bg)',
          border: 'none',
          borderRadius: '8px',
          cursor: 'pointer',
          fontWeight: '700',
          fontSize: 'var(--text-base)',
          transition: 'all var(--duration-base) var(--ease-out)',
          display: 'inline-block',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'translateY(-2px)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'translateY(0)';
        }}
      >
        View Question Library
      </button>
    </div>
  );
}
