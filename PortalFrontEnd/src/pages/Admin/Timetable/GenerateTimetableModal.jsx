import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, Sparkles, X } from 'lucide-react';
import PremiumButton from '../../../components/Common/PremiumButton';
import { generateTimetable } from '../../../api/admin/academics';

const parseApiError = (err) => {
  const data = err?.data ?? err?.body ?? null;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    if (typeof data.detail === 'string') return data.detail;
    const parts = Object.entries(data).map(([key, value]) => {
      const text = Array.isArray(value) ? value.join(' ') : String(value);
      return `${key}: ${text}`;
    });
    if (parts.length) return parts.join(' · ');
  }
  return err?.message || 'Generation failed.';
};

/**
 * Auto-generate modal for the weekly timetable.
 *
 * The solver runs server-side in one request, so progress is expressed as a busy
 * state plus the real outcome: how many lessons were written, how many draft rows
 * were replaced, and which allocation rules could not be satisfied (with the
 * reason the engine reported).
 */
export default function GenerateTimetableModal({
  open,
  onClose,
  termId,
  termLabel,
  context = null,
  onGenerated,
  notify,
}) {
  const [overwrite, setOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');

  if (!open) return null;

  const run = async () => {
    if (!termId) {
      setError('Select an academic term first.');
      return;
    }
    setBusy(true);
    setError('');
    setSummary(null);
    try {
      const result = await generateTimetable({
        term_id: Number(termId),
        overwrite_existing: overwrite,
      });
      setSummary(result);
      if (notify) {
        notify(
          `${result.placed_entries} lesson${result.placed_entries === 1 ? '' : 's'} scheduled.`,
          'success',
        );
      }
      if (onGenerated) await onGenerated(result);
    } catch (err) {
      const message = parseApiError(err);
      setError(message);
      if (notify) notify(message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const unplaced = summary?.unplaced_rules || [];

  return (
    <div className="tt-overlay tt-overlay--center" role="presentation" onClick={onClose}>
      <div
        className="tt-panel tt-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Generate timetable"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="tt-panel-head">
          <div className="tt-panel-title">
            <Sparkles size={17} /> Generate timetable
          </div>
          <button type="button" className="tt-icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="tt-panel-body">
          {/* Say exactly what is about to be generated: which class the user is
              looking at, which term, and which real inputs the solver will read.
              Every number is passed in from the workspace, so nothing here is
              advertised that the backend would not actually use. */}
          {context ? (
            <div className="tt-context">
              <div className="tt-context-main">
                <span className="tt-context-class">{context.className}</span>
                <span className="tt-context-term">{context.termLabel || 'Selected term'}</span>
              </div>
              <ul className="tt-checklist">
                {(context.facts || []).map((fact) => (
                  <li key={fact.id} className={`tt-check tt-check--${fact.state}`}>
                    {fact.state === 'warn'
                      ? <AlertTriangle size={13} aria-hidden="true" />
                      : <CheckCircle2 size={13} aria-hidden="true" />}
                    <span>
                      {fact.label}
                      {fact.value ? <em>{fact.value}</em> : null}
                    </span>
                  </li>
                ))}
              </ul>
              {context.note ? <p className="tt-hint">{context.note}</p> : null}
            </div>
          ) : (
            <p className="tt-hint">
              Generates a clash-free week for <strong>{termLabel || 'the selected term'}</strong>
              {' '}from your subject allocations. Teachers come from Staff Assignments; lessons are
              written as drafts with no room allocated.
            </p>
          )}

          {error ? (
            <div className="tt-banner tt-banner--error">
              <AlertCircle size={15} /> <span>{error}</span>
            </div>
          ) : null}

          <label className="tt-checkbox">
            <input
              type="checkbox"
              checked={overwrite}
              onChange={(event) => setOverwrite(event.target.checked)}
              disabled={busy}
            />
            <span>
              Replace the lessons already saved for this term
              <em>Published (locked) lessons are always preserved.</em>
            </span>
          </label>

          {busy ? (
            <div className="tt-progress" role="status" aria-live="polite">
              <Loader2 size={16} />
              <div className="tt-progress-body">
                <span>Building the week and writing lessons…</span>
                <div className="tt-progress-track">
                  <div className="tt-progress-bar" />
                </div>
              </div>
            </div>
          ) : null}

          {summary ? <GeneratorSummary summary={summary} unplaced={unplaced} /> : null}
        </div>

        <div className="tt-panel-foot">
          <PremiumButton variant="glass" size="sm" onClick={onClose}>
            {summary ? 'Close' : 'Cancel'}
          </PremiumButton>
          <PremiumButton
            variant="primary"
            size="sm"
            onClick={run}
            loading={busy}
            disabled={busy || !termId}
          >
            <Sparkles size={14} className="u-mr-2" />
            {overwrite ? 'Regenerate timetable' : 'Generate timetable'}
          </PremiumButton>
        </div>
      </div>
    </div>
  );
}

const REASON_LABELS = {
  no_teacher_assignment: 'No teacher assigned',
  no_free_slot: 'No free slot left',
  partial_placement: 'Partly placed',
};

/** Outcome panel: real counters plus the solver's unplaced rules. */
function GeneratorSummary({ summary, unplaced }) {
  return (
    <div className="tt-summary">
      <div className="tt-summary-stats">
        <div className="tt-stat">
          <span className="tt-stat-value">{summary.placed_entries}</span>
          <span className="tt-stat-label">Lessons placed</span>
        </div>
        <div className="tt-stat">
          <span className="tt-stat-value">{summary.rules_fully_placed ?? 0}</span>
          <span className="tt-stat-label">Rules completed</span>
        </div>
        <div className="tt-stat">
          <span className="tt-stat-value">{summary.removed_entries ?? 0}</span>
          <span className="tt-stat-label">Old drafts replaced</span>
        </div>
        <div className="tt-stat">
          <span className="tt-stat-value">{summary.skipped_locked_entries ?? 0}</span>
          <span className="tt-stat-label">Locked kept</span>
        </div>
      </div>

      {unplaced.length === 0 ? (
        <div className="tt-banner tt-banner--info">
          <CheckCircle2 size={15} />
          <span>Every allocation rule was placed without a clash.</span>
        </div>
      ) : (
        <>
          <div className="tt-banner tt-banner--warning">
            <AlertTriangle size={15} />
            <span>
              {unplaced.length} allocation rule{unplaced.length === 1 ? '' : 's'} could not be
              fully placed.
            </span>
          </div>
          <ul className="tt-unplaced-list">
            {unplaced.map((rule) => (
              <li key={`${rule.allocation_id}-${rule.reason}`}>
                <div className="tt-unplaced-head">
                  <span>{rule.subject_name} · {rule.form_name}</span>
                  <span className="tt-chip tt-chip--WARNING">
                    {REASON_LABELS[rule.reason] || rule.reason}
                  </span>
                </div>
                <p className="tt-meter-meta">{rule.message}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}