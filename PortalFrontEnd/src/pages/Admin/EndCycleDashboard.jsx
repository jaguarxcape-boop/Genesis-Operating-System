import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';

/**
 * ESLint can sometimes fail to detect JSX usage of `motion` reliably after
 * iterative edits. This no-op reference guarantees `motion` is considered used.
 */
void motion;
import {
  Calendar, Lock, Archive, CheckCircle2, AlertCircle,
  ArrowRight, ArrowLeft, RefreshCcw, Zap, Loader2, Play, ShieldCheck
} from 'lucide-react';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import PromotionReviewModal from '../../components/Admin/PromotionReviewModal';
import TermAuditPanel from '../../components/Admin/TermAuditPanel';
import {
  closeTerm, getIntegrityStats, archiveYear,
  getLifecycleStatus, activateNextTerm, updateTerm,
  ensureNextAcademicYearForThirdTerm
} from '../../api/admin/academics';
import { useAuthStore } from '../../store/authStore';
import useTenantStore from '../../store/tenantStore';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { useTitle } from '../../hooks/useTitle';
import { PATHS } from '../../routes/paths';
import './EndCycleDashboard.css';

const STEPS = [
  { key: 'review', label: 'Integrity Review', icon: ShieldCheck },
  { key: 'seal', label: 'Seal Term', icon: Lock },
  { key: 'next', label: 'Post-Seal Actions', icon: ArrowRight },
];

const EndCycleDashboard = () => {
  useTitle('Academic Lifecycle');
  const navigate = useNavigate();
  const { isAuthenticated } = useAuthStore();
  const { schoolId } = useTenantStore();
  const { notify, confirm } = usePremiumNotification();

  // Lifecycle state from backend
  const [lifecycle, setLifecycle] = useState(null);
  const [integrityData, setIntegrityData] = useState(null);
  const [loading, setLoading] = useState(true);

  // UI state
  const [activeStep, setActiveStep] = useState(0);
  const [processing, setProcessing] = useState(false);
  // (intentionally removed unused recommending state in THIRD_TERM flow)
  const [archiving, setArchiving] = useState(false);
  const [activatingTerm, setActivatingTerm] = useState(false);
  const [transitionDate, setTransitionDate] = useState(new Date().toISOString().split('T')[0]);
  const [nextTermStartDate, setNextTermStartDate] = useState(new Date().toISOString().split('T')[0]);

  // Modals
  const [showPromoModal, setShowPromoModal] = useState(false);

  // Unified audit panel state (replaces separate attendance + audit modals)
  const [auditPanel, setAuditPanel] = useState({ open: false, blockers: null, attendanceRows: [], rawDetail: '', type: 'Term' });
  const openAuditPanel = (opts) => setAuditPanel({ open: true, blockers: null, attendanceRows: [], rawDetail: '', type: 'Term', ...opts });
  const closeAuditPanel = () => setAuditPanel(p => ({ ...p, open: false }));

  // Ensure next AcademicYear (THIRD_TERM)
  const [ensuringNextYear, setEnsuringNextYear] = useState(false);

  useEffect(() => {
    if (schoolId || isAuthenticated) fetchData();
  }, [schoolId, isAuthenticated]);

  const handleEnsureNextAcademicYear = async () => {
    setEnsuringNextYear(true);
    try {
      const res = await ensureNextAcademicYearForThirdTerm();
      // Non-blocking toast; button is still shown until user leaves.
      notify(
        res?.created ? (res?.detail || "Next Academic Year created.") : "Next Academic Year already exists.",
        'success'
      );
      await fetchData();
    } catch (err) {
      notify(err?.response?.data?.detail || err.message || "Failed to ensure next academic year.", 'error');
    } finally {
      setEnsuringNextYear(false);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const statusData = await getLifecycleStatus();
      setLifecycle(statusData);

      // Determine which term to get integrity for
      const termId = statusData?.active_term?.id || statusData?.last_sealed_term?.id;
      if (termId) {
        const iData = await getIntegrityStats(termId);
        setIntegrityData(iData);
      }

      // Auto-set step based on phase
      if (statusData?.phase === 'TERM_ACTIVE') setActiveStep(0);
      else if (statusData?.phase === 'TERM_SEALED') setActiveStep(2);
      else if (statusData?.phase === 'YEAR_READY_TO_ARCHIVE') setActiveStep(2);
    } catch (err) {
      console.error('Lifecycle fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  // --- Actions ---

  const parseAttendanceDetail = (detail) => {
    // Backend detail is currently a multi-line string.
    // Example line format:
    // - Class/Form: Basic 1 (form_id=3) | Teacher: Akosua Boateng | Missing students: 3
    const resultRows = []
    const examples = []

    const lines = String(detail || '').split('\n').map(l => l.trim()).filter(Boolean)

    // Extract examples line: Examples (student_id, calendar_day_id): (1, 1), (2, 1)
    const exLine = lines.find(l => l.toLowerCase().includes('examples (student_id') || l.toLowerCase().includes('examples (student_id, calendar_day_id)'))
    if (exLine) {
      const matches = exLine.matchAll(/\((\d+)\s*,\s*(\d+)\)/g)
      for (const m of matches) {
        examples.push({ student_id: Number(m[1]), calendar_day_id: Number(m[2]) })
      }
    }

    for (const l of lines) {
      if (!l.includes('Class/Form:')) continue
      if (!l.includes('Missing students:')) continue

      // Pull form_name and optional form_id
      // - Class/Form: Basic 1 (form_id=3) | Teacher: X | Missing students: 3
      const formPart = l.split('|')[0] || ''
      const teacherPart = l.split('|')[1] || ''
      const countPart = l.split('|')[2] || ''

      const formNameMatch = formPart.match(/Class\/Form:\s*(.*?)\s*(\(form_id=\d+\))?$/)
      const formIdMatch = formPart.match(/form_id=(\d+)/)
      const teacherMatch = teacherPart.match(/Teacher:\s*(.*)$/)
      const countMatch = countPart.match(/Missing students:\s*(\d+)/i)

      const form_name = formNameMatch?.[1]?.trim() || 'N/A'
      const form_id = formIdMatch ? Number(formIdMatch[1]) : null
      const teacher_name = teacherMatch?.[1]?.trim() || 'Unassigned'
      const missing_students_count = countMatch ? Number(countMatch[1]) : 0

      resultRows.push({ form_name, form_id, teacher_name, missing_students_count })
    }

    return { rows: resultRows, examples }
  }

  const handleSealTerm = async () => {
    const term = lifecycle?.active_term;
    if (!term) return;

    if (!canSealTerm) {
      notify(sealBlockReason || 'Resolve lifecycle blockers before sealing the term.', 'error');
      return;
    }

    const ok = await confirm(
      "Confirm Term Seal",
      `Are you sure you want to CLOSE ${term.term_display}? This will LOCK all grades and freeze academic records.`,
      { variant: 'danger', confirmText: 'Seal Term' }
    );
    if (!ok) return;
    setProcessing(true);
    try {
      const res = await closeTerm(term.id, { ended_at: transitionDate });
      notify(res.detail || "Term sealed successfully.", 'success');
      await fetchData();
    } catch (err) {
      const detail = err.response?.data?.detail || err.message || "Failed to seal term."
      // Show the unified audit panel for ALL seal failures
      if (String(detail).toLowerCase().includes('attendance incomplete') || String(detail).includes('Class/Form:') || String(detail).includes('Missing students:')) {
        // Attendance-specific: parse breakdown rows
        const parsed = parseAttendanceDetail(detail)
        openAuditPanel({ attendanceRows: parsed.rows, rawDetail: detail, type: 'Term' });
      } else {
        // Other validation failures — surface as audit panel with a single message
        notify(detail, 'error');
      }
    } finally {
      setProcessing(false);
    }
  };

  const handleActivateNextTerm = async (termId) => {
    if (!nextTermStartDate) {
      notify('Please set a start date for the next term.', 'warning');
      return;
    }
    setActivatingTerm(true);
    try {
      const res = await activateNextTerm({ term_id: termId, starts_on: nextTermStartDate });
      notify(res.detail || "Term activated.", 'success');
      await fetchData();
    } catch (err) {
      notify(err.response?.data?.detail || err.message || "Failed to activate term.", 'error');
    } finally {
      setActivatingTerm(false);
    }
  };

  const handleToggleRelease = async (field, currentValue) => {
    const termId = activeTerm?.id || lastSealed?.id;
    if (!termId) return;

    const actionLabel = currentValue ? 'RETRACT' : 'RELEASE';
    const fieldLabel = field === 'results_released' ? 'Subject Results' : 'Report Cards';

    const ok = await confirm(
      `Confirm ${fieldLabel} ${actionLabel}`,
      `Are you sure you want to ${actionLabel.toLowerCase()} ${fieldLabel.toLowerCase()} for ${displayTerm?.term_display}?`,
      { variant: currentValue ? 'danger' : 'primary' }
    );

    if (!ok) return;

    setProcessing(true);
    try {
      await updateTerm(termId, { [field]: !currentValue });
      notify(`${fieldLabel} ${currentValue ? 'retracted' : 'released'} successfully.`, 'success');
      await fetchData();
    } catch (err) {
      notify(err.message || "Operation failed.", 'error');
    } finally {
      setProcessing(false);
    }
  };

  // handleRecommendPromotions removed from pre-seal enforcement flow (THIRD_TERM UI now finalizes via "Finalize (Seal + Archive)").

  const handleArchiveYear = async () => {
    const year = lifecycle?.active_year;
    if (!year) return;
    const ok = await confirm(
      "Final Archive Warning",
      `⚠️ FINAL WARNING: Archive ${year.year}? This permanently locks ALL academic data for this year.`,
      { variant: 'danger', confirmText: 'Archive Year' }
    );
    if (!ok) return;
    setArchiving(true);
    try {
      const res = await archiveYear(year.id);
      notify(res.detail, 'success');
      await fetchData();
    } catch (err) {
      if (err.response?.data?.blockers) {
        openAuditPanel({ blockers: err.response.data.blockers, type: 'Year' });
      } else {
        notify(err?.response?.data?.detail || err.message || 'Failed to archive.', 'error');
      }
    } finally {
      setArchiving(false);
    }
  };

  // --- Derived state ---
  const activeTerm = lifecycle?.active_term;
  const activeYear = lifecycle?.active_year;
  const phase = lifecycle?.phase || 'NO_ACTIVE_SESSION';
  const lastSealed = lifecycle?.last_sealed_term;
  const nextTermOpts = lifecycle?.next_term_options || [];
  const allTermsLocked = lifecycle?.all_terms_locked || false;
  const yearTerms = lifecycle?.year_terms || [];
  const displayTerm = activeTerm || lastSealed;
  const isThirdTermSealed = lastSealed?.term === 'THIRD_TERM';
  const normalizeTermCode = (t) => {
    if (!t) return null;
    const code = t.term ?? t.term_code ?? null;
    if (code) return String(code);
    const display = t.term_display ?? t.termDisplay ?? null;
    if (!display) return null;
    const s = String(display).toUpperCase();
    if (s.includes('THIRD_TERM') || s.includes('THIRD')) return 'THIRD_TERM';
    return null;
  };

  const isThirdTermActive = normalizeTermCode(activeTerm) === 'THIRD_TERM';

  // Left-shifted prerequisites: block sealing until Promotion Engine is fully resolved
  // for THIRD_TERM and until Year-End Finalization preconditions are satisfied.
  // Note: backend is still the source of truth; this only prevents admins from getting trapped.
  const promotionsAwaitingTransition = integrityData?.promotions?.ready_count || 0;
  const needsPromotionResolution = isThirdTermActive; // Third term sealing requires promotion decisions for every active student.

  const sealBlockReason =
    needsPromotionResolution && promotionsAwaitingTransition > 0
      ? `${promotionsAwaitingTransition} Students Awaiting Transition: run the Promotion Engine (Generate/Review/Apply) before sealing.`
      : null;

  const canSealTerm = !sealBlockReason;

  // --- Render helpers ---
  const itemV = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } };

  if (loading) {
    return (
      <div className="admin-container u-flex-center u-min-h-60vh">
        <div className="loading-content">
          <div className="loading-spinner-outer" />
          <div className="loading-text">Synchronizing Academic Lifecycle...</div>
        </div>
      </div>
    );
  }

  if (phase === 'NO_ACTIVE_SESSION') {
    return (
      <div className="admin-container admin-section">
        <div className="lifecycle-header">
          <button onClick={() => navigate(PATHS.ADMIN.DASHBOARD)} className="back-link-btn"><ArrowLeft className="u-w-5 u-h-5" /></button>
          <div>
            <h1 className="admin-title u-text-white">Academic <span className="u-text-gradient-imperial">Lifecycle</span></h1>
            <p className="admin-subtitle">No active academic session found.</p>
          </div>
        </div>
        <GlassCard className="u-mt-8 u-p-12 u-text-center" hover={false}>
          <Calendar className="u-w-16 u-h-16 u-text-primary-accent u-mx-auto u-mb-6 u-opacity-40" />
          <h3 className="admin-text-large u-mb-3">No Active Academic Year</h3>
          <p className="admin-subtitle u-mb-8">Create or activate an academic year and term from the Academics Core before managing lifecycle transitions.</p>
          <PremiumButton variant="primary" onClick={() => navigate(PATHS.ADMIN.ACADEMICS_BASE)}>
            Go to Academics Core
          </PremiumButton>
        </GlassCard>
      </div>
    );
  }

  return (
    <div className="admin-container admin-section">
      {/* Header */}
      <div className="lifecycle-header">
        <button onClick={() => navigate(PATHS.ADMIN.DASHBOARD)} className="back-link-btn">
          <ArrowLeft className="u-w-5 u-h-5" />
        </button>
        <div>
          <h1 className="admin-title u-text-white">Academic <span className="u-text-gradient-imperial">Lifecycle</span></h1>
          <p className="admin-subtitle">
            {activeYear?.year} — {displayTerm ? (activeTerm ? activeTerm.term_display : `${lastSealed?.term_display} (Sealed)`) : 'Awaiting term'}
          </p>
        </div>
      </div>

      {/* Step Indicator */}
      <div className="step-indicator">
        {STEPS.map((step, idx) => {
          const StepIcon = step.icon;
          const isCompleted = idx < activeStep;
          const isCurrent = idx === activeStep;
          return (
            <React.Fragment key={step.key}>
              {idx > 0 && <div className={`step-connector ${isCompleted ? 'completed' : ''}`} />}
              <button
                className={`step-node ${isCurrent ? 'current' : ''} ${isCompleted ? 'completed' : ''}`}
                onClick={() => { if (isCompleted || isCurrent) setActiveStep(idx); }}
                disabled={!isCompleted && !isCurrent}
              >
                <div className="step-circle">
                  {isCompleted ? <CheckCircle2 size={18} /> : <StepIcon size={18} />}
                </div>
                <span className="step-label">{step.label}</span>
              </button>
            </React.Fragment>
          );
        })}
      </div>

      {/* Term Timeline Bar */}
      {yearTerms.length > 0 && (
        <div className="term-timeline">
          {yearTerms.map(t => (
            <div key={t.id} className={`timeline-chip ${t.is_locked ? 'locked' : t.is_active ? 'active' : 'pending'}`}>
              {t.is_locked ? <Lock size={12} /> : t.is_active ? <Play size={12} /> : <Calendar size={12} />}
              <span>{t.term_display}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── STEP 1: INTEGRITY REVIEW (includes left-shifted Promotion Engine for THIRD_TERM) ── */}
      {activeStep === 0 && (
        <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.08 } } }}>
          <motion.div variants={itemV}>
            <GlassCard hover={false} className="lifecycle-card u-mt-6" style={{ '--orb-color': 'var(--primary-accent)' }}>
              <h3 className="admin-text-large u-mb-2">
                <ShieldCheck size={20} className="u-mr-2 u-text-primary-accent" style={{ display: 'inline' }} />
                Institutional Integrity Check
              </h3>
              <p className="admin-subtitle u-mb-6">
                Review data completeness before sealing {activeTerm?.term_display || lastSealed?.term_display || 'this term'}.
              </p>

              {/* THIRD_TERM: Left-shift Promotion Engine so it appears BEFORE sealing becomes enabled */}
              {isThirdTermActive && (integrityData?.promotions?.ready_count > 0) && (
                <motion.div variants={itemV} className="u-mb-6">
                  <GlassCard hover={false} className="lifecycle-card" style={{ '--orb-color': 'var(--color-gold)' }}>
                    <div className="card-header">
                      <div>
                        <h3 className="admin-text-large" style={{ fontSize: '1.1rem' }}>Promotion Engine</h3>
                        <p className="admin-subtitle">Resolve students awaiting transition before sealing Third Term.</p>
                      </div>
                      {/* Intentionally reusing the existing PromotionReviewModal entrypoint */}
                      <PremiumButton variant="gold" size="sm" onClick={() => setShowPromoModal(true)}>
                        Review All
                      </PremiumButton>
                    </div>
                    <div className="lifecycle-form-stack">
                      <div className="lifecycle-promo-item">
                        <div className="promo-item-info">
                          <div className="promo-icon-box"><RefreshCcw className="u-w-4 u-h-4" /></div>
                          <div>
                            <p className="promo-item-title">General Promotion Cycle</p>
                            <p className="admin-subtitle" style={{ fontSize: '0.75rem' }}>{integrityData?.promotions?.ready_count} Students Awaiting Transition</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </GlassCard>
                </motion.div>
              )}

              <div className="integrity-subgrid">
                {/* Grading */}
                <div className="integrity-metric-card">
                  <div className="card-header-compact">
                    <span className="metric-label">Grading Completion</span>
                    <span className={`metric-value ${integrityData?.grading?.status === 'HEALTHY' ? 'u-text-success' : 'u-text-danger'}`}>
                      {integrityData?.grading?.score ?? 0}%
                    </span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${integrityData?.grading?.score ?? 0}%`, background: integrityData?.grading?.status === 'HEALTHY' ? 'var(--accent-emerald)' : 'var(--color-danger)' }} />
                  </div>
                  <p className="metric-meta">{integrityData?.grading?.completed ?? 0} of {integrityData?.grading?.total ?? 0} subjects finalized</p>
                </div>

                {/* Attendance */}
                <div className="integrity-metric-card">
                  <div className="card-header-compact">
                    <span className="metric-label">Attendance Coverage</span>
                    <span className={`metric-value ${integrityData?.attendance?.status === 'HEALTHY' ? 'u-text-success' : 'u-text-warning'}`}>
                      {integrityData?.attendance?.score ?? 0}%
                    </span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${integrityData?.attendance?.score ?? 0}%`, background: 'var(--primary-accent)' }} />
                  </div>
                  <p className="metric-meta">{integrityData?.attendance?.days_active ?? 0} operational days recorded</p>
                </div>

                {/* Enrollment Sorting */}
                <div className="integrity-metric-card">
                  <div className="card-header-compact">
                    <span className="metric-label">Enrollment Sorting</span>
                    <span className={`metric-value ${integrityData?.sorting?.orphans === 0 ? 'u-text-success' : 'u-text-danger'}`}>
                      {integrityData?.sorting?.orphans === 0 ? 'Synchronized' : `${integrityData?.sorting?.orphans} Orphans`}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${integrityData?.sorting?.score ?? 0}%`, background: integrityData?.sorting?.orphans === 0 ? 'var(--accent-emerald)' : 'var(--color-danger)' }} />
                  </div>
                  <p className="metric-meta">{integrityData?.sorting?.total ?? 0} total students verified</p>
                </div>

                {/* Finance */}
                <div className="integrity-metric-card">
                  <div className="card-header-compact">
                    <span className="metric-label">Financial Pulse</span>
                    <span className={`metric-value ${integrityData?.finance?.status === 'HEALTHY' ? 'u-text-success' : 'u-text-warning'}`}>
                      {integrityData?.finance?.score ?? 0}%
                    </span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${integrityData?.finance?.score ?? 0}%`, background: 'var(--accent-gold)' }} />
                  </div>
                  <p className="metric-meta">GH₵{integrityData?.finance?.collected?.toLocaleString() ?? 0} collected of GH₵{integrityData?.finance?.invoiced?.toLocaleString() ?? 0}</p>
                </div>
              </div>

              {/* Publication Toggles */}
              <div className="publication-controls u-mt-8 u-pt-6 u-border-t-glass">
                <h4 className="admin-subtitle u-mb-4 u-flex u-items-center">
                  <ShieldCheck size={18} className="u-mr-2" />
                  Publication & Access Control
                </h4>
                <div className="publication-grid">
                  <div className={`publication-toggle-card ${displayTerm?.results_released ? 'active' : ''}`}>
                    <div className="toggle-info">
                      <span className="toggle-label">Subject Results</span>
                      <p className="toggle-desc">Toggle student portal visibility for subject scores.</p>
                    </div>
                    <PremiumButton
                      variant={displayTerm?.results_released ? 'success' : 'glass'}
                      size="sm"
                      loading={processing}
                      onClick={() => handleToggleRelease('results_released', displayTerm?.results_released)}
                    >
                      {displayTerm?.results_released ? 'Results Released' : 'Release Results'}
                    </PremiumButton>
                  </div>

                  <div className={`publication-toggle-card ${displayTerm?.report_cards_released ? 'active' : ''}`}>
                    <div className="toggle-info">
                      <span className="toggle-label">Formal Report Cards</span>
                      <p className="toggle-desc">Enable downloading of official term report card PDFs.</p>
                    </div>
                    <PremiumButton
                      variant={displayTerm?.report_cards_released ? 'success' : 'glass'}
                      size="sm"
                      loading={processing}
                      onClick={() => handleToggleRelease('report_cards_released', displayTerm?.report_cards_released)}
                    >
                      {displayTerm?.report_cards_released ? 'Cards Published' : 'Publish Cards'}
                    </PremiumButton>
                  </div>
                </div>
              </div>

              <div className="u-flex u-justify-end u-mt-8">
                <PremiumButton
                  variant="primary"
                  size="lg"
                  onClick={() => setActiveStep(1)}
                  disabled={
                    !activeTerm ||
                    activeTerm.is_locked ||
                    !displayTerm?.results_released ||
                    !displayTerm?.report_cards_released ||
                    !canSealTerm
                  }
                  title={
                    !displayTerm?.results_released || !displayTerm?.report_cards_released
                      ? "Results and Report Cards must be fully published before sealing the term."
                      : sealBlockReason || ''
                  }
                >
                  Proceed to Seal <ArrowRight size={18} className="u-ml-2" />
                </PremiumButton>
              </div>
            </GlassCard>
          </motion.div>
        </motion.div>
      )}

      {/* ── STEP 2: SEAL TERM ── */}
      {activeStep === 1 && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <GlassCard hover={false} className="lifecycle-card u-mt-6" style={{ '--orb-color': 'var(--color-danger)' }}>
            <h3 className="admin-text-large u-mb-2 u-flex u-items-center">
              <span className="icon-badge-danger u-mr-3" style={{ padding: '0.4rem' }}>
                <Lock size={20} />
              </span>
              Seal Operational Term
            </h3>
            <p className="admin-subtitle u-mb-8">
              Closing <strong>{activeTerm?.term_display}</strong> will freeze all grades, lock academic records, and initiate term-end accounting.
            </p>

            {activeTerm?.is_locked ? (
              <div className="alert-ribbon u-mb-6">
                <CheckCircle2 className="u-w-5 u-h-5 u-text-success shrink-0" />
                <p>This term has already been sealed.</p>
              </div>
            ) : (
              <div className="seal-action-container">
                <div className="seal-date-wrapper">
                  <label className="seal-label">Official Closure Date</label>
                  <div className="seal-input-box">
                    <Calendar size={18} className="seal-input-icon" />
                    <input
                      type="date"
                      className="seal-date-input"
                      value={transitionDate}
                      onChange={(e) => setTransitionDate(e.target.value)}
                    />
                  </div>
                </div>

                {/* THIRD_TERM: seal is the last action; year archive is executed immediately after success */}
                {isThirdTermActive ? (
                  <PremiumButton
                    variant="danger"
                    size="lg"
                    className="seal-confirm-btn"
                    loading={processing}
                    onClick={async () => {
                      if (!canSealTerm) {
                        notify(sealBlockReason || 'Resolve lifecycle blockers before sealing the term.', 'error');
                        return;
                      }
                      const ok = await confirm(
                        'Seal + Archive (Finalization)',
                        `Confirm seal for ${activeTerm?.term_display} and immediately archive ${activeYear?.year}? This permanently locks the academic year once backend checks pass.`,
                        { variant: 'danger', confirmText: 'Finalize' }
                      );
                      if (!ok) return;
                      setProcessing(true);
                      try {
                        // Seal FIRST (only for THIRD_TERM)
                        await closeTerm(activeTerm.id, { ended_at: transitionDate });

                        // Then archive YEAR ONLY when THIRD_TERM is active
                        if (isThirdTermActive && activeYear?.id) {
                          const ar = await archiveYear(activeYear.id);
                          notify(ar.detail || 'Finalize complete: Academic year archived successfully.', 'success');
                        } else {
                          notify('Finalize complete: Term sealed (year archive skipped because THIRD_TERM is not active).', 'success');
                        }

                        await fetchData();
                      } catch (err) {
                        const detail = err.response?.data?.detail || err.message || 'Failed to finalize.';
                        // Treat the whole finalize flow as failed: show blockers/audit only; no success toast.
                        if (err.response?.data?.blockers) {
                          openAuditPanel({ blockers: err.response.data.blockers, type: 'Year' });
                        } else if (
                          String(detail).toLowerCase().includes('attendance incomplete') ||
                          String(detail).includes('Class/Form:') ||
                          String(detail).includes('Missing students:')
                        ) {
                          const parsed = parseAttendanceDetail(detail);
                          openAuditPanel({ attendanceRows: parsed.rows, rawDetail: detail, type: 'Term' });
                        } else {
                          notify(detail, 'error');
                        }
                      } finally {
                        setProcessing(false);
                      }
                    }}
                    disabled={!activeTerm}
                  >
                    <Lock size={18} style={{ marginRight: '8px' }} />
                    Finalize (Seal + Archive)
                  </PremiumButton>
                ) : (
                  <PremiumButton
                    variant="danger"
                    size="lg"
                    className="seal-confirm-btn"
                    loading={processing}
                    onClick={handleSealTerm}
                    disabled={!activeTerm}
                  >
                    <Lock size={18} style={{ marginRight: '8px' }} />
                    Seal {activeTerm?.term_display}
                  </PremiumButton>
                )}
              </div>
            )}

            <div className="u-flex u-justify-between u-mt-8 u-pt-6" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
              <PremiumButton variant="ghost" size="sm" onClick={() => setActiveStep(0)}>
                <ArrowLeft size={16} style={{ marginRight: '6px' }} /> Back
              </PremiumButton>
              {(activeTerm?.is_locked || phase !== 'TERM_ACTIVE') && (
                <PremiumButton variant="primary" size="sm" onClick={() => setActiveStep(2)}>
                  Next <ArrowRight size={16} style={{ marginLeft: '6px' }} />
                </PremiumButton>
              )}
            </div>
          </GlassCard>
        </motion.div>
      )}

      {/* ── STEP 3: POST-SEAL ACTIONS ── */}
      {activeStep === 2 && (
        <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.1 } } }} className="u-mt-6">

          {/* 3a: Activate Next Term (mid-year) */}
          {nextTermOpts.length > 0 && !allTermsLocked && (
            <motion.div variants={itemV} className="u-mb-6">
              <GlassCard hover={false} className="lifecycle-card" style={{ '--orb-color': 'var(--accent-emerald)' }}>
                <h3 className="admin-text-large u-mb-2">
                  <Play size={20} className="u-mr-2 u-text-success" style={{ display: 'inline' }} />
                  Activate Next Term
                </h3>
                <p className="admin-subtitle u-mb-6">
                  Select which term to activate next for {activeYear?.year}.
                </p>

                <div className="u-flex u-flex-col u-items-center u-gap-4 u-mb-6">
                  <label className="academics-label">New Term Start Date</label>
                  <input
                    type="date"
                    className="academics-input-premium"
                    style={{ maxWidth: '260px' }}
                    value={nextTermStartDate}
                    onChange={(e) => setNextTermStartDate(e.target.value)}
                  />
                </div>

                <div className="lifecycle-form-stack">
                  {nextTermOpts.map(opt => (
                    <div key={opt.id} className="lifecycle-promo-item">
                      <div className="promo-item-info">
                        <div className="promo-icon-box"><Calendar className="u-w-4 u-h-4" /></div>
                        <div>
                          <p className="promo-item-title">{opt.term_display}</p>
                          <p className="admin-subtitle" style={{ fontSize: '0.75rem' }}>Ready to activate</p>
                        </div>
                      </div>
                      <PremiumButton
                        variant="primary"
                        size="sm"
                        loading={activatingTerm}
                        onClick={() => handleActivateNextTerm(opt.id)}
                      >
                        <Play size={14} className="u-mr-1" /> Activate
                      </PremiumButton>
                    </div>
                  ))}
                </div>
              </GlassCard>
            </motion.div>
          )}

          {/* 3b: Year-End Sequence (when all terms sealed or it's third term) */}
          {(allTermsLocked || isThirdTermSealed) && (
            <>
              {/* Promotion Engine intentionally moved to the pre-seal flow for THIRD_TERM to avoid post-seal dead-end states. */}

              {/* Ensure Next Academic Year (only show during active THIRD_TERM) */}
              {isThirdTermActive && (
                <motion.div variants={itemV} className="u-mb-6">
                  <GlassCard hover={false} className="lifecycle-card" style={{ '--orb-color': 'var(--primary-accent)' }}>
                    <div className="card-content">
                      <div className="card-header-compact" style={{ justifyContent: 'flex-start', gap: '1rem', marginBottom: '1rem' }}>
                        <Play size={20} className="u-w-5 u-h-5 u-text-primary-accent" style={{ display: 'inline' }} />
                        <div>
                          <h3 className="admin-text-large" style={{ margin: 0 }}>Ensure Next Academic Year</h3>
                          <p className="admin-subtitle" style={{ marginTop: '0.25rem' }}>
                            Create the next (inactive) year now so teacher remarks promotions can be persisted.
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="card-footer" style={{ paddingTop: 0 }}>
                      <PremiumButton
                        variant="primary"
                        size="lg"
                        fullWidth
                        loading={ensuringNextYear}
                        onClick={handleEnsureNextAcademicYear}
                      >
                        Create/Verify Next Year
                      </PremiumButton>
                    </div>
                  </GlassCard>
                </motion.div>
              )}

              {/* Year-End Archive */}
              <motion.div variants={itemV}>
                <GlassCard hover={false} className="lifecycle-card warning-card-highlight">
                  <div className="card-content">
                    <div className="card-header-compact" style={{ justifyContent: 'flex-start', gap: '1rem', marginBottom: '1.5rem' }}>
                      <div className="icon-badge-danger"><Archive className="u-w-6 u-h-6" /></div>
                      <h3 className="admin-text-large" style={{ fontSize: '1.25rem' }}>Year-End Finalization</h3>
                    </div>
                    <p className="admin-subtitle u-mb-8 u-leading-relaxed">
                      Commit all academic and financial data to the institutional vaults. This is the final transition before opening the new admissions cycle.
                    </p>
                    {!allTermsLocked && (
                      <div className="alert-ribbon">
                        <AlertCircle className="u-w-5 u-h-5 u-text-accent-gold shrink-0" />
                        <p>This operation is only available once all terms have been locked.</p>
                      </div>
                    )}
                  </div>
                  <div className="card-footer">
                    <PremiumButton
                      variant="secondary"
                      size="lg"
                      fullWidth
                      loading={archiving}
                      onClick={handleArchiveYear}
                      disabled={!allTermsLocked}
                    >
                      <Archive className="u-w-4 u-h-4 u-mr-2" />
                      Archive {activeYear?.year || ''} Academic Year
                    </PremiumButton>
                  </div>
                </GlassCard>
              </motion.div>
            </>
          )}

          {/* If term was sealed but it's not third term and no next term options */}
          {!allTermsLocked && !isThirdTermSealed && nextTermOpts.length === 0 && phase === 'TERM_SEALED' && (
            <motion.div variants={itemV}>
              <GlassCard hover={false} className="lifecycle-card u-text-center u-p-12">
                <Calendar className="u-w-12 u-h-12 u-text-primary-accent u-mx-auto u-mb-4 u-opacity-40" />
                <h3 className="admin-text-large u-mb-3">No Next Term Available</h3>
                <p className="admin-subtitle u-mb-6">Create the next term in Academics Core before activating it here.</p>
                <PremiumButton variant="primary" onClick={() => navigate(PATHS.ADMIN.ACADEMICS_BASE)}>
                  Go to Academics Core
                </PremiumButton>
              </GlassCard>
            </motion.div>
          )}

          <div className="u-flex u-mt-6">
            <PremiumButton variant="ghost" size="sm" onClick={() => setActiveStep(phase === 'TERM_ACTIVE' ? 1 : 0)}>
              <ArrowLeft size={14} className="u-mr-1" /> Back
            </PremiumButton>
          </div>
        </motion.div>
      )}

      {/* Modals */}
      <PromotionReviewModal
        isOpen={showPromoModal}
        onClose={() => setShowPromoModal(false)}
        yearId={activeYear?.id}
        yearLabel={activeYear?.year}
        onSuccess={fetchData}
      />
      <TermAuditPanel
        isOpen={auditPanel.open}
        onClose={closeAuditPanel}
        blockers={auditPanel.blockers}
        attendanceRows={auditPanel.attendanceRows}
        rawDetail={auditPanel.rawDetail}
        type={auditPanel.type}
      />
    </div>
  );
};

export default EndCycleDashboard;
