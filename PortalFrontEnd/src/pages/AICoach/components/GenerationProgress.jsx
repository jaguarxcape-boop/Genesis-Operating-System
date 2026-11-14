import React, { useEffect } from 'react';
import styles from '../../styles/components.module.css';
import { usePollStatus } from '../../hooks/useAPI';
import { CheckCircle, AlertCircle, Loader } from 'lucide-react';

/**
 * GenerationProgress - Real-time status tracking during question generation
 * Shows progress bar, status checklist, ETA, and provider info
 */
export default function GenerationProgress({ configId, onComplete }) {
  const { status, progress, error } = usePollStatus(configId);
  const [timeRemaining, setTimeRemaining] = React.useState(null);

  useEffect(() => {
    if (status === 'completed') {
      onComplete?.();
    }
  }, [status, onComplete]);

  const statusSteps = [
    { key: 'validating', label: 'Validating Parameters', icon: 'check' },
    { key: 'generating', label: 'Generating Questions', icon: 'loader' },
    { key: 'validating_output', label: 'Quality Validation', icon: 'check' },
  ];

  const getStatusIcon = (step) => {
    if (status === 'completed') {
      return <CheckCircle size={20} color="var(--status-success)" />;
    }
    if (step === status) {
      return <Loader size={20} color="var(--learn-accent)" className={styles.spinner} />;
    }
    const stepOrder = ['validating', 'generating', 'validating_output'];
    if (stepOrder.indexOf(step) < stepOrder.indexOf(status || 'validating')) {
      return <CheckCircle size={20} color="var(--status-success)" />;
    }
    return <div style={{ width: '20px', height: '20px', borderRadius: '50%', background: 'rgba(148, 163, 184, 0.3)' }} />;
  };

  return (
    <div className={styles.container}>
      <div className={styles.section}>
        {/* Header */}
        <div style={{ marginBottom: '32px' }}>
          <h2 style={{ margin: '0 0 8px 0', fontSize: 'var(--text-xl)', fontWeight: '700' }}>
            Generating Questions
          </h2>
          <p style={{ margin: 0, color: 'var(--learn-muted)', fontSize: 'var(--text-sm)' }}>
            Your questions are being generated with quality validation
          </p>
        </div>

        {/* Progress Bar */}
        <div style={{ marginBottom: '32px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <label style={{ fontSize: 'var(--text-sm)', fontWeight: '600' }}>Overall Progress</label>
            <span style={{ fontSize: 'var(--text-sm)', fontWeight: '600', color: 'var(--learn-accent)' }}>
              {Math.round((progress || 0) * 100)}%
            </span>
          </div>
          <div
            style={{
              width: '100%',
              height: '8px',
              background: 'var(--learn-surface-raised)',
              borderRadius: '4px',
              overflow: 'hidden',
              border: '1px solid var(--learn-border)',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${(progress || 0) * 100}%`,
                background: 'linear-gradient(90deg, var(--learn-accent), #0284c7)',
                transition: 'width 0.3s cubic-bezier(0.2, 0.75, 0.25, 1)',
                borderRadius: '4px',
              }}
            />
          </div>
        </div>

        {/* Status Checklist */}
        <div style={{ marginBottom: '32px' }}>
          <h3 style={{ margin: '0 0 16px 0', fontSize: 'var(--text-base)', fontWeight: '600' }}>
            Generation Steps
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {statusSteps.map((step) => (
              <div
                key={step.key}
                style={{
                  display: 'flex',
                  gap: '12px',
                  alignItems: 'center',
                  padding: '12px',
                  borderRadius: '8px',
                  background: status === step.key ? 'var(--learn-accent-soft)' : 'var(--learn-surface-raised)',
                  border: status === step.key ? '1px solid var(--learn-accent)' : '1px solid var(--learn-border)',
                  transition: 'all var(--duration-base) var(--ease-out)',
                }}
              >
                {getStatusIcon(step.key)}
                <span
                  style={{
                    flex: 1,
                    fontSize: 'var(--text-sm)',
                    fontWeight: status === step.key ? '600' : '500',
                    color: status === step.key ? 'var(--learn-text)' : 'var(--learn-muted)',
                  }}
                >
                  {step.label}
                </span>
                {status === step.key && (
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--learn-accent)' }}>
                    In Progress
                  </span>
                )}
                {status !== step.key && statusSteps.indexOf(step) < statusSteps.findIndex(s => s.key === status) && (
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--status-success)' }}>
                    Complete
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Batch Info */}
        <div
          style={{
            padding: '16px',
            background: 'var(--learn-surface)',
            borderRadius: '8px',
            border: '1px solid var(--learn-border)',
            marginBottom: '32px',
          }}
        >
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--learn-muted)', fontWeight: '600', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Batch ID
          </div>
          <code style={{ fontSize: 'var(--text-sm)', color: 'var(--learn-accent)', fontFamily: 'monospace' }}>
            {configId}
          </code>
        </div>

        {/* Error Alert */}
        {error && (
          <div className={`${styles.alert} ${styles.alert_error}`} style={{ marginBottom: '24px' }}>
            <AlertCircle size={20} style={{ flexShrink: 0 }} />
            <div>
              <strong>Generation Error:</strong> {error}
            </div>
          </div>
        )}

        {/* Info Box */}
        <div
          style={{
            padding: '16px',
            background: 'var(--learn-accent-soft)',
            borderRadius: '8px',
            borderLeft: '4px solid var(--learn-accent)',
          }}
        >
          <h4 style={{ margin: '0 0 12px 0', fontSize: 'var(--text-base)', fontWeight: '600' }}>
            Quality Assurance
          </h4>
          <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--learn-text)' }}>
            Each question is validated against WAEC standards for clarity, cognitive demand, and plausibility of options. You will have an opportunity to review and edit questions before they are approved.
          </p>
        </div>
      </div>
    </div>
  );
}
