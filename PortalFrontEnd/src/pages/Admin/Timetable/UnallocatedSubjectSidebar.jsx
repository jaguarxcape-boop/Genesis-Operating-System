import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarCog,
  CheckCircle2,
  ChevronDown,
  GraduationCap,
  Loader2,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import PremiumButton from '../../../components/Common/PremiumButton';

/** Clamp a placement ratio to a 0–100 bar width. */
const ratio = (placed, requested) => {
  if (!requested || requested <= 0) return 0;
  return Math.min(100, Math.round((placed / requested) * 100));
};

/**
 * Secondary panel of the timetable page: setup links first, then the numbers a
 * headmaster occasionally needs — never the other way round.
 *
 * Both meter sections collapse, and the panel itself is only rendered when the
 * user asks for it, so the weekly grid stays the focus of the screen.
 *
 * Progress section: weekly placement progress for the active class
 * ("Mathematics 4/6 placed"), derived from SubjectAllocation vs. the term's
 * saved entries. Workload section: load across ALL forms for the term
 * ("Ama Mensah 14/20 periods"), so an overloaded teacher is visible before a
 * generation run rather than after it.
 *
 * The denominator is the allocated periods from SubjectAllocation (decision F),
 * not a stored hour budget — the schema has no such field.
 */
export default function UnallocatedSubjectSidebar({
  subjectRows = [],
  workload = [],
  loading = false,
  generating = false,
  onManageAllocations,
  onOpenPeriods,
  onGenerate,
  onClose,
}) {
  const [open, setOpen] = useState({ progress: true, workload: false });
  const toggle = (key) => setOpen((prev) => ({ ...prev, [key]: !prev[key] }));

  const outstanding = subjectRows.filter((row) => row.placed < row.requested);
  const targetTotal = subjectRows.reduce((sum, row) => sum + (row.requested || 0), 0);
  const placedTotal = subjectRows.reduce(
    (sum, row) => sum + Math.min(row.placed || 0, row.requested || 0),
    0,
  );

  return (
    <aside className="tt-sidebar" aria-label="Setup and insights">
      <div className="tt-sidebar-head">
        <span className="tt-sidebar-heading">Setup &amp; insights</span>
        {onClose ? (
          <button type="button" className="tt-icon-btn" onClick={onClose} aria-label="Hide panel">
            <X size={16} />
          </button>
        ) : null}
      </div>

      <div className="tt-sidebar-actions">
        <PremiumButton
          variant="primary"
          size="sm"
          onClick={onGenerate}
          loading={generating}
          disabled={generating}
        >
          <Sparkles size={14} className="u-mr-2" /> Generate timetable
        </PremiumButton>
        <PremiumButton variant="glass" size="sm" onClick={onOpenPeriods}>
          <CalendarCog size={14} className="u-mr-2" /> Periods &amp; breaks
        </PremiumButton>
        <PremiumButton variant="glass" size="sm" onClick={onManageAllocations}>
          <GraduationCap size={14} className="u-mr-2" /> Subject allocations
        </PremiumButton>
      </div>

      <section className="tt-side-section">
        <button
          type="button"
          className={`tt-side-toggle${open.progress ? ' tt-active' : ''}`}
          onClick={() => toggle('progress')}
          aria-expanded={open.progress}
        >
          <BookOpen size={14} /> Weekly progress
          <ChevronDown size={14} className="tt-side-caret" aria-hidden="true" />
        </button>

        {open.progress ? (
          <div className="tt-side-body">
            {loading ? (
              <p className="tt-sidebar-empty">
                <Loader2 size={13} className="tt-spin" /> Loading allocations…
              </p>
            ) : subjectRows.length === 0 ? (
              <p className="tt-sidebar-empty">
                No allocation rules for this selection. Define how many periods each subject
                needs per week, then generate the timetable.
              </p>
            ) : (
              <>
                <p className="tt-side-summary">
                  {placedTotal} of {targetTotal} weekly periods placed
                </p>
                <ul className="tt-meter-list">
                  {subjectRows.map((row) => {
                    const done = row.placed >= row.requested;
                    return (
                      <li key={row.id} className="tt-meter">
                        <div className="tt-meter-head">
                          <span className="tt-meter-name">
                            {done ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                            {row.subjectName}
                          </span>
                          <span className={`tt-meter-count${done ? ' tt-meter-count--ok' : ''}`}>
                            {row.placed}/{row.requested}
                          </span>
                        </div>
                        <div className="tt-meter-track">
                          <div
                            className={`tt-meter-fill${done ? ' tt-meter-fill--ok' : ''}`}
                            style={{ width: `${ratio(row.placed, row.requested)}%` }}
                          />
                        </div>
                        <div className="tt-meter-meta">
                          {row.formName}
                          {row.teacherName ? ` · ${row.teacherName}` : ' · no teacher assigned'}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            {outstanding.length > 0 ? (
              <p className="tt-sidebar-note">
                {outstanding.length} subject{outstanding.length === 1 ? '' : 's'} still short of
                the weekly target. Generate the timetable to fill the remaining slots.
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="tt-side-section">
        <button
          type="button"
          className={`tt-side-toggle${open.workload ? ' tt-active' : ''}`}
          onClick={() => toggle('workload')}
          aria-expanded={open.workload}
        >
          <UserRound size={14} /> Teacher workload
          <ChevronDown size={14} className="tt-side-caret" aria-hidden="true" />
        </button>

        {open.workload ? (
          <div className="tt-side-body">
            {workload.length === 0 ? (
              <p className="tt-sidebar-empty">
                No teacher has an allocation for this term yet.
              </p>
            ) : (
              <ul className="tt-meter-list">
                {workload.map((row) => (
                  <li key={row.id} className="tt-meter">
                    <div className="tt-meter-head">
                      <span className="tt-meter-name">{row.name}</span>
                      <span className="tt-meter-count">{row.scheduled}/{row.allocated}</span>
                    </div>
                    <div className="tt-meter-track">
                      <div
                        className={`tt-meter-fill${
                          row.scheduled > row.allocated ? ' tt-meter-fill--over' : ''
                        }`}
                        style={{ width: `${ratio(row.scheduled, row.allocated)}%` }}
                      />
                    </div>
                    <div className="tt-meter-meta">
                      {row.forms} form{row.forms === 1 ? '' : 's'} · periods used this term
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </section>
    </aside>
  );
}
