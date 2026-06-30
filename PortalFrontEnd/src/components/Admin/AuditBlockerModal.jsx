import React from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  AlertCircle, 
  X, 
  CheckCircle2, 
  Lock,
  ChevronRight,
  ShieldAlert
} from 'lucide-react';
import PremiumButton from '../Common/PremiumButton';
import { PATHS } from '../../routes/paths';
import './AuditBlockerModal.css';

const AuditBlockerModal = ({ isOpen, onClose, blockers, type = "Year" }) => {
  const navigate = useNavigate();

  if (!isOpen) return null;

  const blockerItems = [
    {
      id: 'unlocked_terms',
      label: 'Term Closures',
      value: blockers?.unlocked_terms,
      desc: 'All academic terms must be officially locked and archived.',
      actionLabel: 'Lock Terms',
      path: PATHS.ADMIN.END_CYCLE
    },
    {
        id: 'pending_promotions',
        label: 'Promotion Decisions',
        value: blockers?.pending_promotions,
        desc: 'Every active student must have a recorded promotion or repeat decision.',
        actionLabel: 'Resolve Promotions',
        path: PATHS.ADMIN.END_CYCLE
    },
    {
        id: 'invalid_promotions',
        label: 'Invalid Promotions',
        value: blockers?.invalid_promotions,
        desc: 'Some students are marked to be promoted without a valid destination form.',
        actionLabel: 'Resolve Promotions',
        path: PATHS.ADMIN.END_CYCLE
    },
    {
        id: 'missing_next_year',
        label: 'Next Academic Year',
        value: blockers?.missing_next_year,
        desc: 'An Academic Year must exist for the next session to receive promoted students.',
        actionLabel: 'Setup Next Year',
        path: PATHS.ADMIN.ACADEMICS_BASE
    },
    {
        id: 'incomplete_grades',
        label: 'Grade Sheets',
        value: blockers?.incomplete_grades,
        desc: 'There are still subject records in Draft mode or missing. All grades must be finalized.',
        actionLabel: 'Audit Grading',
        path: PATHS.ADMIN.ACADEMICS_BASE
    },
    {
        id: 'missing_attendance',
        label: 'Class Attendance',
        value: blockers?.missing_attendance,
        desc: 'Missing attendance submissions detected for active forms on open school days.',
        actionLabel: 'Audit Attendance',
        path: PATHS.ADMIN.ACADEMICS_BASE
    },
    {
        id: 'missing_remarks',
        label: 'Teacher Remarks',
        value: blockers?.missing_remarks,
        desc: 'Missing Class Teacher remarks detected. Every active student must have a complete remark for every term.',
        actionLabel: 'Audit Remarks',
        path: PATHS.ADMIN.ACADEMICS_BASE
    },
    {
        id: 'pending_payments',
        label: 'Financial Clearances',
        value: blockers?.pending_payments,
        desc: 'Pending bank deposits or unverified transactions detected.',
        actionLabel: 'Verify Payments',
        path: PATHS.ADMIN.FINANCE_BASE
    }
  ].filter(item => item.value !== undefined && item.value > 0);

  const handleResolve = (path) => {
    onClose();
    navigate(path);
  };

  const modalContent = (
    <AnimatePresence>
      <div className="audit-modal-overlay">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="audit-modal-container"
        >
          <div className="audit-modal-header">
            <div className="audit-header-icon">
              <ShieldAlert size={24} />
            </div>
            <div className="u-flex-1">
              <h2 className="audit-modal-title">Institutional Audit Failed</h2>
              <p className="audit-modal-subtitle">The {type} cannot be closed until the following {blockerItems.length} pillars are resolved.</p>
            </div>
            <button onClick={onClose} className="audit-close-btn">
              <X size={20} />
            </button>
          </div>

          <div className="audit-modal-body">
            <div className="blocker-list-premium">
              {blockerItems.map((item, index) => (
                <motion.div 
                    key={item.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className="blocker-item-premium"
                >
                  <div className="blocker-status">
                    <div className="status-indicator-ring danger">
                      <Lock size={14} />
                    </div>
                  </div>
                  <div className="blocker-content">
                    <div className="blocker-main">
                      <span className="blocker-count">{item.value}</span>
                      <span className="blocker-label">{item.label} Required</span>
                    </div>
                    <p className="blocker-desc">{item.desc}</p>
                  </div>
                  <button 
                    className="blocker-action-link u-group"
                    onClick={() => handleResolve(item.path)}
                  >
                    <span>Resolve</span>
                    <ChevronRight size={14} className="u-transition-transform u-group-hover-translate-x-1" />
                  </button>
                </motion.div>
              ))}
            </div>
          </div>

          <div className="audit-modal-footer">
            <div className="audit-footer-alert">
              <AlertCircle size={16} />
              <span>Data integrity must reach 100% before session finalization is permitted.</span>
            </div>
            <PremiumButton variant="secondary" size="md" onClick={onClose}>
              Acknowledge Audit
            </PremiumButton>
          </div>
          
          <div className="audit-bg-glow" />
        </motion.div>
      </div>
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
};

export default AuditBlockerModal;
