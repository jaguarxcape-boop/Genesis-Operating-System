import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X, ShieldAlert, AlertTriangle, ClipboardCheck, BookOpen,
  Users, Calendar, TrendingUp, ChevronRight, Lock, CheckCircle2
} from 'lucide-react';
import PremiumButton from '../Common/PremiumButton';
import './TermAuditPanel.css';

const SEVERITY = {
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low',
};

function getSeverity(count) {
  if (!count || count === 0) return null;
  if (count >= 5) return SEVERITY.HIGH;
  if (count >= 2) return SEVERITY.MEDIUM;
  return SEVERITY.LOW;
}

const BLOCKER_CONFIG = [
  {
    id: 'incomplete_grades',
    icon: BookOpen,
    label: 'Grade Entries',
    desc: 'Subject grade records still in DRAFT or EMPTY state.',
    hint: 'All grades must be finalised before sealing the term.',
  },
  {
    id: 'missing_remarks',
    icon: ClipboardCheck,
    label: 'Teacher Remarks',
    desc: 'Students without a completed class teacher remark.',
    hint: 'Every active student needs a narrative remark and conduct rating.',
  },
  {
    id: 'missing_attendance',
    icon: Calendar,
    label: 'Attendance Registers',
    desc: 'Open-day attendance sessions not yet submitted.',
    hint: 'All OPEN calendar days must have attendance recorded.',
  },
  {
    id: 'pending_promotions',
    icon: TrendingUp,
    label: 'Promotion Decisions',
    desc: 'Students without a PROMOTE / REPEAT / COMPLETE decision.',
    hint: 'Required only when sealing the Third Term.',
  },
  {
    id: 'invalid_promotions',
    icon: Users,
    label: 'Invalid Promotions',
    desc: 'Students marked PROMOTE but missing a destination class.',
    hint: 'Assign a target form to each promoted student.',
  },
  {
    id: 'unlocked_terms',
    icon: Lock,
    label: 'Unlocked Terms',
    desc: 'Terms that have not yet been officially sealed and locked.',
    hint: 'All terms must be sealed before archiving the year.',
  },
];

// ─── Severity badge ───────────────────────────────────────────────────────────
const SeverityBadge = ({ severity }) => {
  const labels = { high: 'Critical', medium: 'Warning', low: 'Minor' };
  return (
    <span className={`tap-severity-badge tap-severity-${severity}`}>
      {labels[severity]}
    </span>
  );
};

// ─── Individual blocker row ───────────────────────────────────────────────────
const BlockerRow = ({ config, count, onDrillDown, isAttendanceRow, attendanceRows }) => {
  const severity = getSeverity(count);
  const Icon = config.icon;

  return (
    <motion.div
      className={`tap-blocker-row tap-blocker-${severity}`}
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
    >
      <div className={`tap-blocker-icon-wrap tap-icon-${severity}`}>
        <Icon size={16} />
      </div>

      <div className="tap-blocker-body">
        <div className="tap-blocker-top">
          <span className="tap-blocker-label">{config.label}</span>
          <SeverityBadge severity={severity} />
        </div>
        <p className="tap-blocker-desc">{config.desc}</p>
        <p className="tap-blocker-hint">{config.hint}</p>
      </div>

      <div className="tap-blocker-right">
        <span className={`tap-count tap-count-${severity}`}>{count}</span>
        {(isAttendanceRow && attendanceRows?.length > 0) && (
          <button className="tap-drill-btn" onClick={() => onDrillDown(config.id, attendanceRows)}>
            View Details
            <ChevronRight size={12} />
          </button>
        )}
      </div>
    </motion.div>
  );
};

// ─── Drill-down sub-modal (class-level detail) ────────────────────────────────
const DrillDownModal = ({ isOpen, onClose, title, rows }) => {
  if (!isOpen) return null;

  const maxMissing = Math.max(...rows.map(r => r.missing_students_count || 0), 1);

  return createPortal(
    <div className="tap-drilldown-overlay" onClick={onClose}>
      <motion.div
        className="tap-drilldown-modal"
        onClick={e => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
      >
        <div className="tap-drilldown-header">
          <h3 className="tap-drilldown-title">{title}</h3>
          <button className="tap-close-btn" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="tap-drilldown-body">
          <p className="tap-drilldown-sub">
            {rows.length} class{rows.length !== 1 ? 'es' : ''} with incomplete records. Sorted by severity.
          </p>
          <div className="tap-drilldown-table-wrap">
            <table className="tap-drilldown-table">
              <thead>
                <tr>
                  <th>Class / Form</th>
                  <th>Form Teacher</th>
                  <th>Missing</th>
                  <th>Severity</th>
                </tr>
              </thead>
              <tbody>
                {[...rows].sort((a, b) => b.missing_students_count - a.missing_students_count).map((r, idx) => {
                  const sev = getSeverity(r.missing_students_count);
                  const pct = Math.round((r.missing_students_count / maxMissing) * 100);
                  return (
                    <tr key={idx}>
                      <td className="tap-dt-form">{r.form_name || 'N/A'}</td>
                      <td className="tap-dt-teacher">{r.teacher_name || 'Unassigned'}</td>
                      <td className="tap-dt-count">
                        <div className="tap-mini-bar-wrap">
                          <span className={`tap-dt-num tap-count-${sev}`}>{r.missing_students_count}</span>
                          <div className="tap-mini-bar">
                            <div className={`tap-mini-bar-fill tap-bar-${sev}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      </td>
                      <td>{sev && <SeverityBadge severity={sev} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="tap-drilldown-footer">
          <PremiumButton variant="secondary" size="sm" onClick={onClose}>
            Close
          </PremiumButton>
        </div>
      </motion.div>
    </div>,
    document.body
  );
};

// ─── Main panel ───────────────────────────────────────────────────────────────
const TermAuditPanel = ({
  isOpen,
  onClose,
  // Can be called with either:
  //   blockers = { incomplete_grades: N, missing_remarks: N, ... } (year-level)
  //   OR rawDetail = string + attendanceRows/examples (term-level attendance)
  blockers,
  rawDetail,
  attendanceRows = [],
  type = 'Term',
}) => {
  const [drillOpen, setDrillOpen] = useState(false);
  const [drillTitle, setDrillTitle] = useState('');
  const [drillRows, setDrillRows] = useState([]);

  const handleDrillDown = (id, rows) => {
    setDrillTitle(BLOCKER_CONFIG.find(c => c.id === id)?.label || 'Details');
    setDrillRows(rows);
    setDrillOpen(true);
  };

  // Build blocker list from the blockers object (year-level)
  // OR from attendance parse (term-level)
  const activeBlockers = [];

  if (blockers) {
    BLOCKER_CONFIG.forEach(cfg => {
      const count = blockers[cfg.id];
      if (count !== undefined && count > 0) {
        activeBlockers.push({ config: cfg, count });
      }
    });
  } else if (attendanceRows?.length > 0 || rawDetail) {
    // Build a virtual "attendance" blocker for term-level errors
    const totalMissing = attendanceRows.reduce((s, r) => s + (r.missing_students_count || 0), 0);
    activeBlockers.push({
      config: BLOCKER_CONFIG.find(c => c.id === 'missing_attendance'),
      count: totalMissing || attendanceRows.length,
      isAttendanceRow: true,
      attendanceRows,
    });
  }

  const criticalCount = activeBlockers.filter(b => getSeverity(b.count) === SEVERITY.HIGH).length;
  const warnCount = activeBlockers.filter(b => getSeverity(b.count) === SEVERITY.MEDIUM).length;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            className="tap-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />

          {/* Slide-in side panel */}
          <motion.aside
            className="tap-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
          >
            {/* Header */}
            <div className="tap-header">
              <div className="tap-header-icon">
                <ShieldAlert size={22} />
              </div>
              <div className="tap-header-text">
                <h2 className="tap-title">Audit Review</h2>
                <p className="tap-subtitle">
                  {type} cannot be sealed — {activeBlockers.length} issue{activeBlockers.length !== 1 ? 's' : ''} require attention.
                </p>
              </div>
              <button className="tap-close-btn" onClick={onClose} aria-label="Close audit panel">
                <X size={20} />
              </button>
            </div>

            {/* Summary pills */}
            <div className="tap-summary-row">
              {criticalCount > 0 && (
                <div className="tap-summary-pill tap-pill-high">
                  <AlertTriangle size={13} />
                  {criticalCount} Critical
                </div>
              )}
              {warnCount > 0 && (
                <div className="tap-summary-pill tap-pill-medium">
                  <AlertTriangle size={13} />
                  {warnCount} Warning
                </div>
              )}
              {activeBlockers.filter(b => getSeverity(b.count) === SEVERITY.LOW).length > 0 && (
                <div className="tap-summary-pill tap-pill-low">
                  <CheckCircle2 size={13} />
                  {activeBlockers.filter(b => getSeverity(b.count) === SEVERITY.LOW).length} Minor
                </div>
              )}
            </div>

            {/* Blocker list */}
            <div className="tap-body">
              {activeBlockers.length === 0 ? (
                <div className="tap-empty">
                  <CheckCircle2 size={40} className="tap-empty-icon" />
                  <p>All checks passed. Ready to seal.</p>
                </div>
              ) : (
                <motion.div
                  className="tap-blockers"
                  initial="hidden"
                  animate="show"
                  variants={{ show: { transition: { staggerChildren: 0.07 } } }}
                >
                  {activeBlockers.map(({ config, count, isAttendanceRow, attendanceRows: aRows }) => (
                    <BlockerRow
                      key={config.id}
                      config={config}
                      count={count}
                      isAttendanceRow={isAttendanceRow}
                      attendanceRows={aRows}
                      onDrillDown={handleDrillDown}
                    />
                  ))}
                </motion.div>
              )}
            </div>

            {/* Footer */}
            <div className="tap-footer">
              <p className="tap-footer-note">
                Resolve all issues above to unlock the seal action.
              </p>
              <PremiumButton variant="secondary" size="md" onClick={onClose}>
                Acknowledge &amp; Dismiss
              </PremiumButton>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
};

// Named export for drill-down in case we need it standalone
export { DrillDownModal };
export default TermAuditPanel;

// Re-export the drill-down inside the main panel
TermAuditPanel.DrillDown = DrillDownModal;
