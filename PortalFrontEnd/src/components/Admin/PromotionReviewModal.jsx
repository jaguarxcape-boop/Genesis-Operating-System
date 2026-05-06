import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  GraduationCap,
  RefreshCcw,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Users
} from 'lucide-react';
import PremiumModal from '../Common/PremiumModal';
import PremiumButton from '../Common/PremiumButton';
import { getPromotionDecisions, applyPromotions } from '../../api/admin/academics';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import './PromotionReviewModal.css';

const DECISION_CONFIG = {
  PROMOTE: { label: 'Promote', icon: ArrowRight, className: 'decision-promote' },
  REPEAT:  { label: 'Repeat',  icon: RefreshCcw, className: 'decision-repeat' },
  COMPLETE:{ label: 'Graduate', icon: GraduationCap, className: 'decision-complete' },
};

export default function PromotionReviewModal({ isOpen, onClose, yearId, onSuccess }) {
  const [decisions, setDecisions] = useState([]);
  const [nextYear, setNextYear] = useState(null);
  const { notify, confirm } = usePremiumNotification();
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (isOpen && yearId) {
      fetchDecisions();
    }
  }, [isOpen, yearId]);

  const fetchDecisions = async () => {
    setLoading(true);
    try {
      const res = await getPromotionDecisions(yearId);
      setDecisions(res.decisions || []);
      setNextYear(res.next_year);
    } catch (err) {
      console.error('Failed to load promotion decisions', err);
    } finally {
      setLoading(false);
    }
  };

  const handleApply = async () => {
    const pendingCount = decisions.filter(d => !d.is_applied).length;
    const isConfirmed = await confirm(
      "Execute Transitions",
      `You are about to execute ${pendingCount} student transitions. This will create new enrollment records for ${nextYear}. Continue?`,
      { confirmText: 'Execute Engine' }
    );
    if (!isConfirmed) return;

    setApplying(true);
    try {
      const res = await applyPromotions(yearId);
      notify(res.detail, 'success');
      fetchDecisions(); // Refresh to show applied states
      if (onSuccess) onSuccess();
    } catch (err) {
      notify(err.message || 'Failed to apply promotions.', 'error');
    } finally {
      setApplying(false);
    }
  };

  const pending = decisions.filter(d => !d.is_applied);
  const applied = decisions.filter(d => d.is_applied);

  return (
    <>
      <PremiumModal
        isOpen={isOpen}
        onClose={onClose}
        title="Promotion Review Board"
        maxWidth="720px"
        footer={pending.length > 0 && (
          <PremiumButton
            variant="primary"
            size="lg"
            fullWidth
            loading={applying}
            onClick={handleApply}
          >
            <CheckCircle2 size={18} />
            Execute {pending.length} Transitions
          </PremiumButton>
        )}
      >
        <div className="promo-review-container">
          {/* Summary Bar */}
          <div className="promo-summary-bar">
            <div className="promo-summary-stat">
              <Users size={16} />
              <span>{decisions.length} Total</span>
            </div>
            <div className="promo-summary-stat pending">
              <AlertTriangle size={16} />
              <span>{pending.length} Pending</span>
            </div>
            <div className="promo-summary-stat applied">
              <CheckCircle2 size={16} />
              <span>{applied.length} Applied</span>
            </div>
            {nextYear && (
              <div className="promo-destination-tag">
                → {nextYear}
              </div>
            )}
          </div>

          {/* Global Toasts will handle messaging */}

          {/* Decision Table */}
          {loading ? (
            <div className="promo-loading">
              <Loader2 size={24} className="spin" />
              <span>Loading promotion records...</span>
            </div>
          ) : decisions.length === 0 ? (
            <div className="promo-empty">
              <GraduationCap size={40} className="promo-empty-icon" />
              <p>No promotion recommendations have been generated yet.</p>
              <p className="promo-empty-hint">Use the "Generate Recommendations" action on the Lifecycle page first.</p>
            </div>
          ) : (
            <div className="promo-table-wrap">
              <table className="promo-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>From</th>
                    <th></th>
                    <th>To</th>
                    <th>Decision</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {decisions.map(d => {
                    const config = DECISION_CONFIG[d.decision] || DECISION_CONFIG.PROMOTE;
                    const Icon = config.icon;
                    return (
                      <tr key={d.id} className={d.is_applied ? 'row-applied' : ''}>
                        <td className="promo-student-cell">
                          <span className="promo-student-name">{d.student_name}</span>
                          <span className="promo-student-id">{d.admission_number}</span>
                        </td>
                        <td className="promo-form-cell">{d.from_form}</td>
                        <td className="promo-arrow-cell"><ArrowRight size={14} /></td>
                        <td className="promo-form-cell">{d.to_form}</td>
                        <td>
                          <span className={`promo-decision-badge ${config.className}`}>
                            <Icon size={12} />
                            {config.label}
                          </span>
                        </td>
                        <td>
                          {d.is_applied ? (
                            <span className="promo-applied-badge">
                              <CheckCircle2 size={12} /> Done
                            </span>
                          ) : (
                            <span className="promo-pending-badge">Pending</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </PremiumModal>
    </>
  );
}

