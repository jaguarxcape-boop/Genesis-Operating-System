import React from 'react';
import PremiumModal from '../../../../components/Common/PremiumModal';

export default function GradingWindowModal({
  isOpen,
  onClose,
  editingWindow,
  windowForm,
  setWindowForm,
  windowSubmitting,
  onSave
}) {
  const PRESETS = [
    { label: 'CA Only', ca: true, exam: false },
    { label: 'Exam Only', ca: false, exam: true },
    { label: 'Both', ca: true, exam: true }
  ];

  const durationHint = () => {
    if (!windowForm.starts_at || !windowForm.ends_at) return null;
    const start = new Date(windowForm.starts_at);
    const end = new Date(windowForm.ends_at);
    const diffMs = end - start;
    if (diffMs <= 0) {
      return (
        <div style={{ fontSize: '0.8rem', color: '#f87171', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '-10px' }}>
          ⚠️ Close time must be after open time.
        </div>
      );
    }
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const diffHours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const parts = [];
    if (diffDays > 0) parts.push(`${diffDays}d`);
    if (diffHours > 0) parts.push(`${diffHours}h`);
    return (
      <div style={{ fontSize: '0.8rem', color: '#34d399', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '-10px' }}>
        ✓ Window open for <strong style={{ color: '#6ee7b7' }}>{parts.join(' ') || 'less than an hour'}</strong>
      </div>
    );
  };

  const isInvalid = !windowForm.starts_at || !windowForm.ends_at ||
    new Date(windowForm.ends_at) <= new Date(windowForm.starts_at);

  return (
    <PremiumModal
      isOpen={isOpen}
      onClose={onClose}
      title={editingWindow ? 'Edit Grading Window' : 'Open Grading Window'}
      size="md"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', padding: '4px 0' }}>

        {/* Quick Presets */}
        {!editingWindow && (
          <div>
            <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted, #94a3b8)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Quick Preset
            </p>
            <div style={{ display: 'flex', gap: '8px' }}>
              {PRESETS.map(p => {
                const isActive = windowForm.ca_editing_allowed === p.ca && windowForm.exam_editing_allowed === p.exam;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setWindowForm(f => ({ ...f, ca_editing_allowed: p.ca, exam_editing_allowed: p.exam, name: f.name || p.label }))}
                    style={{
                      padding: '5px 14px', fontSize: '0.78rem', borderRadius: '20px', cursor: 'pointer', border: '1px solid',
                      borderColor: isActive ? '#38bdf8' : 'rgba(255,255,255,0.12)',
                      background: isActive ? 'rgba(56,189,248,0.12)' : 'rgba(255,255,255,0.04)',
                      color: isActive ? '#38bdf8' : '#94a3b8',
                      transition: 'all 0.15s',
                    }}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Name */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 500, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
            Window Name *
          </label>
          <input
            className="academics-search-input"
            type="text"
            placeholder="e.g. CA Entry – Week 3"
            value={windowForm.name}
            onChange={e => setWindowForm(f => ({ ...f, name: e.target.value }))}
          />
        </div>

        {/* Dates */}
        <div style={{ display: 'flex', gap: '16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
            <label style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 500, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              Opens *
            </label>
            <input
              className="academics-search-input"
              type="datetime-local"
              value={windowForm.starts_at}
              onChange={e => setWindowForm(f => ({ ...f, starts_at: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
            <label style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 500, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              Closes *
            </label>
            <input
              className="academics-search-input"
              type="datetime-local"
              value={windowForm.ends_at}
              onChange={e => setWindowForm(f => ({ ...f, ends_at: e.target.value }))}
            />
          </div>
        </div>

        {durationHint()}

        {/* Toggle Switches */}
        <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
          {[
            { key: 'ca_editing_allowed', label: 'CA editing' },
            { key: 'exam_editing_allowed', label: 'Exam editing' }
          ].map(({ key, label }) => (
            <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', userSelect: 'none' }}>
              <span
                role="switch"
                aria-checked={windowForm[key]}
                onClick={() => setWindowForm(f => ({ ...f, [key]: !f[key] }))}
                style={{
                  display: 'inline-block', width: '40px', height: '22px', borderRadius: '11px', position: 'relative',
                  background: windowForm[key] ? '#38bdf8' : 'rgba(255,255,255,0.12)',
                  transition: 'background 0.2s', flexShrink: 0,
                  boxShadow: windowForm[key] ? '0 0 8px rgba(56,189,248,0.4)' : 'none',
                }}
              >
                <span style={{
                  position: 'absolute', top: '3px', left: windowForm[key] ? '21px' : '3px',
                  width: '16px', height: '16px', borderRadius: '50%',
                  background: '#fff', transition: 'left 0.2s',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
                }} />
              </span>
              <span style={{ fontSize: '0.875rem', color: windowForm[key] ? '#e2e8f0' : '#94a3b8', transition: 'color 0.2s' }}>
                Allow {label}
              </span>
            </label>
          ))}
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', flexDirection: 'row', gap: '10px', justifyContent: 'flex-end', paddingTop: '4px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <button type="button" className="premium-btn premium-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="premium-btn premium-btn-primary"
            onClick={onSave}
            disabled={windowSubmitting || isInvalid}
          >
            {windowSubmitting ? 'Saving…' : editingWindow ? 'Update Window' : 'Open Window'}
          </button>
        </div>
      </div>
    </PremiumModal>
  );
}

