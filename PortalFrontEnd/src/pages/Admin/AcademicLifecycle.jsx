import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Calendar, 
  Lock, 
  Archive, 
  CheckCircle2, 
  AlertCircle,
  ArrowRight,
  RefreshCcw,
  Zap,
  Loader2
} from 'lucide-react';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import PromotionReviewModal from '../../components/Admin/PromotionReviewModal';
import AuditBlockerModal from '../../components/Admin/AuditBlockerModal';
import { 
  getTerms, getYears, closeTerm, getIntegrityStats, recommendPromotions, archiveYear,
  validateYearDeactivation, validateTermDeactivation 
} from '../../api/admin/academics';
import useTenantStore from '../../store/tenantStore';
import { useAuthStore } from '../../store/authStore';
import './AcademicLifecycle.css';

const AcademicLifecycle = () => {
  const { isAuthenticated } = useAuthStore();
  const { schoolId } = useTenantStore();
  const [activeTerm, setActiveTerm] = useState(null);
  const [activeYear, setActiveYear] = useState(null);
  const [integrityData, setIntegrityData] = useState(null);
  const [terms, setTerms] = useState([]);
  const [years, setYears] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [recommending, setRecommending] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [showPromoModal, setShowPromoModal] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditBlockers, setAuditBlockers] = useState(null);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (schoolId || isAuthenticated) {
      fetchData();
    }
  }, [schoolId, isAuthenticated]);

  const fetchData = async () => {
    try {
      const [tData, yData] = await Promise.all([getTerms(), getYears()]);
      const tList = tData?.results || tData || [];
      const yList = yData?.results || yData || [];
      setTerms(tList);
      setYears(yList);
      const activeYear = yList.find(y => y.is_active);
      setActiveYear(activeYear);
      
      const active = tList.find(t => t.is_active);
      setActiveTerm(active);

      if (active) {
        const iData = await getIntegrityStats(active.id);
        setIntegrityData(iData);
      }
    } catch (err) {
      console.error('Failed to fetch lifecycle data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCloseTerm = async () => {
    if (!activeTerm || processing) return;
    
    // Integrity check warning
    const isCritical = integrityData?.grading?.score < 90 || integrityData?.sorting?.orphans > 0;
    const warningText = isCritical 
        ? "\n\nCRITICAL WARNING: Institutional data integrity is below 90%. Closing now may result in incomplete report cards and financial errors."
        : "";

    if (!window.confirm(`Are you absolutely sure you want to CLOSE ${activeTerm?.term_label || activeTerm?.term}? This will LOCK all grades and trigger automated invoicing for the next term.${warningText}`)) return;
    
    setProcessing(true);
    try {
      const res = await closeTerm(activeTerm.id);
      setMessage({ type: 'success', text: res.detail || "Term successfully closed and transitions triggered." });
      fetchData();
    } catch (err) {
      setMessage({ type: 'error', text: err.message || "Operation failed." });
    } finally {
      setProcessing(false);
    }
  };

  const handleRecommendPromotions = async () => {
    if (!activeYear) return;
    if (!window.confirm(`Generate promotion recommendations for all students in ${activeYear.year}? This will create decision records based on the next_form chain.`)) return;
    setRecommending(true);
    try {
      const res = await recommendPromotions(activeYear.id);
      setMessage({ type: 'success', text: res.detail });
      fetchData();
    } catch (err) {
      setMessage({ type: 'error', text: err?.response?.data?.detail || err.message || 'Failed to generate recommendations.' });
    } finally {
      setRecommending(false);
    }
  };

  const handleArchiveYear = async () => {
    if (!activeYear) return;
    
    setArchiving(true);
    try {
      // 1. Run Headmaster's Pre-Flight Audit
      const audit = await validateYearDeactivation(activeYear.id);
      
      if (!audit.is_safe) {
        setAuditBlockers(audit.blockers);
        setShowAuditModal(true);
        setArchiving(false);
        return;
      }

      if (!window.confirm(`⚠️ FINAL WARNING: Archive ${activeYear.year}?\n\nThis will permanently lock ALL academic data for this year. This action cannot be undone.`)) {
        setArchiving(false);
        return;
      }

      const res = await archiveYear(activeYear.id);
      setMessage({ type: 'success', text: res.detail });
      fetchData();
    } catch (err) {
      setMessage({ type: 'error', text: err?.response?.data?.detail || err.message || 'Failed to archive year.' });
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="admin-container admin-section">
      {/* Header */}
      <div className="admin-header">
        <div className="lifecycle-header-content">
          <h1 className="admin-title">Academic <span className="u-text-gradient-imperial">Lifecycle</span></h1>
          <p className="admin-subtitle">Govern institutional transitions, temporal state locking, and student progressions.</p>
        </div>
      </div>

      <div className="lifecycle-body">
        {/* Active Term Status HUD - Full Width */}
        <GlassCard 
          hover={false} 
          className="lifecycle-hud-card lifecycle-card"
          style={{ '--orb-color': activeTerm?.is_locked ? 'var(--color-danger)' : 'var(--primary-accent)' }}
        >
          <div className="hud-header">
            <div className="hud-meta">
              <div className="hud-icon-frame">
                <Calendar className="u-w-10 u-h-10 u-text-primary-accent" />
              </div>
              <div>
                <h2 className="admin-text-large">Current Academic State</h2>
                <p className="admin-subtitle">
                  {activeTerm ? `${activeTerm.term_display || activeTerm.term} • Academic Year ${activeTerm.year_detail?.year || ''}` : 'No Active Term Configured'}
                </p>
              </div>
            </div>
            <div className={`lifecycle-status-badge ${activeTerm?.is_locked ? 'locked' : 'open'}`}>
              {activeTerm?.is_locked ? 'Temporal State: Locked' : 'Temporal State: Active'}
            </div>
          </div>

          <div className="hud-grid">
            <div className="integrity-subgrid">
              {/* Dynamic Integrity Metrics */}
              <div className="integrity-metric-card">
                <div className="card-header-compact">
                  <span className="metric-label">Grading Completion</span>
                  <span className={`metric-value ${integrityData?.grading?.status === 'HEALTHY' ? 'u-text-success' : 'u-text-danger'}`}>
                    {integrityData?.grading?.score || 0}%
                  </span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${integrityData?.grading?.score || 0}%`, background: integrityData?.grading?.status === 'HEALTHY' ? 'var(--accent-emerald)' : 'var(--color-danger)' }}></div>
                </div>
                <p className="metric-meta">{integrityData?.grading?.completed || 0} of {integrityData?.grading?.total || 0} subjects finalized</p>
              </div>

              <div className="integrity-metric-card">
                <div className="card-header-compact">
                  <span className="metric-label">Attendance Coverage</span>
                  <span className={`metric-value ${integrityData?.attendance?.status === 'HEALTHY' ? 'u-text-success' : 'u-text-warning'}`}>
                    {integrityData?.attendance?.score || 0}%
                  </span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${integrityData?.attendance?.score || 0}%`, background: 'var(--primary-accent)' }}></div>
                </div>
                <p className="metric-meta">{integrityData?.attendance?.days_active || 0} operational days recorded</p>
              </div>

              <div className="integrity-metric-card">
                <div className="card-header-compact">
                  <span className="metric-label">Enrollment Sorting</span>
                  <span className={`metric-value ${integrityData?.sorting?.orphans === 0 ? 'u-text-success' : 'u-text-danger'}`}>
                    {integrityData?.sorting?.orphans === 0 ? 'Synchronized' : `${integrityData?.sorting?.orphans} Orphans`}
                  </span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${integrityData?.sorting?.score || 0}%`, background: integrityData?.sorting?.orphans === 0 ? 'var(--accent-emerald)' : 'var(--color-danger)' }}></div>
                </div>
                <p className="metric-meta">{integrityData?.sorting?.total || 0} total students verified</p>
              </div>

              <div className="integrity-metric-card">
                <div className="card-header-compact">
                  <span className="metric-label">Financial Pulse</span>
                  <span className="metric-value u-text-warning">Pending Close</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: '0%', background: 'var(--accent-gold)' }}></div>
                </div>
                <p className="metric-meta">Invoices will generate upon term seal</p>
              </div>
            </div>

            <div className="card-footer-flush">
              <PremiumButton 
                variant="danger" 
                size="lg" 
                fullWidth
                loading={processing}
                onClick={handleCloseTerm}
                disabled={!activeTerm || activeTerm.is_locked}
              >
                <Lock size={18} className="mgr-xs" />
                Seal Operational Term
              </PremiumButton>
              <p className="metric-meta u-text-center u-mt-3 u-opacity-60">
                Seal operational data to freeze academic records and initiate term-end accounting.
              </p>
            </div>
          </div>
        </GlassCard>

        {/* Messaging Area - Full Width toast style */}
        <AnimatePresence>
          {message && (
            <motion.div 
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={`lifecycle-toast-panel ${message.type === 'success' ? 'success' : 'danger'}`}
              style={{ 
                backgroundColor: message.type === 'success' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                borderColor: message.type === 'success' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                color: message.type === 'success' ? 'var(--accent-emerald)' : 'var(--color-danger)'
              }}
            >
              <div className="lifecycle-toast-content">
                {message.type === 'success' ? <CheckCircle2 className="u-w-5 u-h-5" /> : <AlertCircle className="u-w-5 u-h-5" />}
                <p className="admin-subtitle" style={{ fontWeight: 600, color: 'inherit', marginTop: 0 }}>{message.text}</p>
              </div>
              <button 
                onClick={() => setMessage(null)} 
                className="u-text-xs u-uppercase u-font-bold u-tracking-widest u-opacity-60 u-hover-opacity-100 u-bg-transparent u-border-none u-text-inherit u-cursor-pointer"
              >
                Dismiss
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <PromotionReviewModal
          isOpen={showPromoModal}
          onClose={() => setShowPromoModal(false)}
          yearId={activeYear?.id}
          yearLabel={activeYear?.year}
          onSuccess={() => fetchData()}
        />

        <AuditBlockerModal 
          isOpen={showAuditModal}
          onClose={() => setShowAuditModal(false)}
          blockers={auditBlockers}
          type="Academic Year"
        />

        <div className="lifecycle-section-grid">
          {/* Promotion Manager */}
          <GlassCard hover={false} className="lifecycle-card">
            <div className="card-header">
               <div>
                <h3 className="admin-text-large" style={{ fontSize: '1.25rem' }}>Promotion Engine</h3>
                <p className="admin-subtitle">Execute student form transitions.</p>
               </div>
              <PremiumButton 
                variant="glass" 
                size="sm"
                loading={recommending}
                onClick={handleRecommendPromotions}
                disabled={!activeYear}
              >
                <Zap size={14} /> Generate
              </PremiumButton>
            </div>
            
            <div className="lifecycle-form-stack">
              {integrityData?.promotions?.ready_count > 0 ? (
                <div className="lifecycle-promo-item">
                  <div className="promo-item-info">
                    <div className="promo-icon-box">
                      <RefreshCcw className="u-w-4 u-h-4" />
                    </div>
                    <div>
                      <p className="promo-item-title">General Promotion Cycle</p>
                      <p className="admin-subtitle" style={{ fontSize: '0.75rem' }}>{integrityData.promotions.ready_count} Students Awaiting Transition</p>
                    </div>
                  </div>
                  <PremiumButton variant="gold" size="sm" onClick={() => setShowPromoModal(true)}>Review All</PremiumButton>
                </div>
              ) : (
                <div className="lifecycle-empty-state">
                   <p className="admin-subtitle" style={{ fontSize: '0.875rem' }}>No promotion decisions recorded for this cycle yet.</p>
                   <p className="admin-subtitle" style={{ fontSize: '0.75rem', opacity: 0.6 }}>Use the "Generate" button above to create recommendations.</p>
                </div>
              )}
            </div>
          </GlassCard>

          {/* Year End Archining */}
          <GlassCard hover={false} className="lifecycle-card warning-card-highlight">
            <div className="card-content">
              <div className="card-header-compact" style={{ justifyContent: 'flex-start', gap: '1rem', marginBottom: '1.5rem' }}>
                <div className="icon-badge-danger">
                  <Archive className="u-w-6 u-h-6" />
                </div>
                <h3 className="admin-text-large" style={{ fontSize: '1.25rem' }}>Year-End Finalization</h3>
              </div>
              <p className="admin-subtitle u-mb-8 u-leading-relaxed">
                Commit all academic and financial data to the institutional vaults. Archiving a year is the final transition before opening the new admissions cycle.
              </p>
              <div className="alert-ribbon">
                <AlertCircle className="u-w-5 u-h-5 u-text-accent-gold shrink-0" />
                <p>This operation is only available once all terms (including Third Term) have been successfully locked and audited.</p>
              </div>
            </div>
            <div className="card-footer">
              <PremiumButton 
                variant="secondary" 
                size="lg" 
                fullWidth 
                loading={archiving}
                onClick={handleArchiveYear}
                disabled={!activeYear || activeTerm?.term !== 'THIRD_TERM' || !activeTerm?.is_locked}
              >
                <Archive className="u-w-4 u-h-4 u-mr-2" />
                Archive {activeYear?.year || '2026'} Academic Year
              </PremiumButton>
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
};

export default AcademicLifecycle;
