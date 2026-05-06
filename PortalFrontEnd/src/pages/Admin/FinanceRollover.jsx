import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Zap,
  ArrowRight,
  AlertTriangle,
  CheckCircle,
  TrendingDown,
  Users,
  Calendar,
  DollarSign,
  Lock,
  RefreshCw,
  ChevronRight
} from 'lucide-react';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { getYears, getTerms } from '../../api/admin/academics';
import { getLedgers, closeYear, getFinanceStats } from '../../api/admin/finance';
import './FinanceRollover.css';

const FinanceRollover = () => {
  const navigate = useNavigate();
  const { notify, confirm } = usePremiumNotification();

  // State
  const [years, setYears] = useState([]);
  const [ledgers, setLedgers] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [phase, setPhase] = useState('review'); // 'review' or 'complete'

  const currentYear = years.find(y => y.is_active);
  const nextYear = years.find(y => 
    y.starts_at && currentYear?.ended_at && 
    new Date(y.starts_at) > new Date(currentYear.ended_at)
  );

  // Calculate rollover amounts
  const totalDebt = ledgers
    .filter(l => l.balance < 0)
    .reduce((sum, l) => sum + Math.abs(l.balance), 0);

  const totalCredit = ledgers
    .filter(l => l.balance > 0)
    .reduce((sum, l) => sum + l.balance, 0);

  const studentsWithDebt = ledgers.filter(l => l.balance < 0).length;
  const studentsWithCredit = ledgers.filter(l => l.balance > 0).length;

  // Fetch initial data
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [yearsData, ledgersData, statsData] = await Promise.all([
          getYears(),
          getLedgers(),
          getFinanceStats()
        ]);

        setYears(yearsData?.results || (Array.isArray(yearsData) ? yearsData : []));
        setLedgers(ledgersData?.results || (Array.isArray(ledgersData) ? ledgersData : []));
        setStats(statsData);
      } catch (err) {
        console.error('Failed to fetch rollover data:', err);
        notify('Failed to load financial data.', 'error');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // Handle rollover confirmation
  const handleExecuteRollover = async () => {
    if (!currentYear) {
      notify('No active academic year found.', 'error');
      return;
    }

    if (!nextYear) {
      notify('Cannot proceed: No subsequent academic year exists. Create the next academic year first.', 'warning');
      return;
    }

    const isConfirmed = await confirm(
      '⚠️ FINANCIAL YEAR ROLLOVER',
      `This will permanently close the ${currentYear.year} financial year and carry forward balances to ${nextYear.year}.\n\nAffected:\n• ${studentsWithDebt} students with outstanding debts (GH₵ ${totalDebt.toLocaleString()})\n• ${studentsWithCredit} students with credits (GH₵ ${totalCredit.toLocaleString()})\n\nThis action CANNOT be undone.`,
      { 
        variant: 'danger', 
        confirmText: 'Execute Rollover',
        cancelText: 'Cancel'
      }
    );

    if (!isConfirmed) return;

    setSubmitting(true);
    try {
      const result = await closeYear(currentYear.id);
      setPhase('complete');
      notify('Financial year closed successfully! Balances have been carried forward.', 'success');
      
      // Auto-redirect after 3 seconds
      setTimeout(() => {
        navigate('/admin/finance');
      }, 3000);
    } catch (err) {
      notify(err.message || 'Rollover failed. Please check prerequisites.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBackToFinance = () => {
    navigate('/admin/finance');
  };

  if (loading) {
    return (
      <div className="rollover-page">
        <div className="rollover-loading">
          <RefreshCw size={32} className="spinning" />
          <p>Loading financial data...</p>
        </div>
      </div>
    );
  }

  // Review Phase
  if (phase === 'review') {
    return (
      <div className="rollover-page">
        <div className="rollover-header">
          <motion.div 
            className="rollover-title-section"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="rollover-icon-badge">
              <Zap size={28} className="icon-primary" />
            </div>
            <div>
              <h1>Financial Year Rollover</h1>
              <p>Transfer outstanding balances to the next academic session</p>
            </div>
          </motion.div>
        </div>

        <div className="rollover-content">
          {/* Current Year Status */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
          >
            <GlassCard className="year-status-card">
              <div className="year-status-header">
                <Calendar size={24} className="icon-cyan" />
                <h2>Current Academic Year</h2>
              </div>
              <div className="year-details">
                <div className="year-badge primary">
                  <span className="year-code">{currentYear?.year || 'N/A'}</span>
                  {currentYear?.is_active && <span className="badge-live">ACTIVE</span>}
                </div>
                <div className="year-info">
                  {currentYear?.starts_at && (
                    <p><strong>Started:</strong> {new Date(currentYear.starts_at).toLocaleDateString()}</p>
                  )}
                  {currentYear?.ended_at && (
                    <p><strong>Ends:</strong> {new Date(currentYear.ended_at).toLocaleDateString()}</p>
                  )}
                </div>
              </div>
            </GlassCard>
          </motion.div>

          {/* Transition Arrow */}
          <motion.div 
            className="transition-arrow"
            animate={{ x: [0, 10, 0] }}
            transition={{ duration: 2, repeat: Infinity }}
          >
            <ArrowRight size={32} className="icon-primary" />
          </motion.div>

          {/* Next Year Status */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
          >
            <GlassCard className={`year-status-card ${!nextYear ? 'warning' : ''}`}>
              <div className="year-status-header">
                <Calendar size={24} className={nextYear ? 'icon-green' : 'icon-amber'} />
                <h2>Next Academic Year</h2>
              </div>
              {nextYear ? (
                <div className="year-details">
                  <div className="year-badge secondary">
                    <span className="year-code">{nextYear.year}</span>
                    <span className="badge-pending">STAGING</span>
                  </div>
                  <div className="year-info">
                    {nextYear.starts_at && (
                      <p><strong>Starts:</strong> {new Date(nextYear.starts_at).toLocaleDateString()}</p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="year-details warning-state">
                  <AlertTriangle size={20} className="icon-amber" />
                  <p className="warning-text">No next academic year configured</p>
                  <p className="hint-text">Create the next academic year before proceeding with rollover</p>
                </div>
              )}
            </GlassCard>
          </motion.div>

          {/* Financial Summary */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="summary-grid"
          >
            <GlassCard className="summary-card debt">
              <div className="summary-header">
                <TrendingDown size={24} className="icon-red" />
                <span className="summary-label">Outstanding Debts</span>
              </div>
              <div className="summary-value">GH₵ {totalDebt.toLocaleString('en-GH', { minimumFractionDigits: 2 })}</div>
              <div className="summary-meta">{studentsWithDebt} students affected</div>
            </GlassCard>

            <GlassCard className="summary-card credit">
              <div className="summary-header">
                <CheckCircle size={24} className="icon-green" />
                <span className="summary-label">Student Credits</span>
              </div>
              <div className="summary-value">GH₵ {totalCredit.toLocaleString('en-GH', { minimumFractionDigits: 2 })}</div>
              <div className="summary-meta">{studentsWithCredit} students with credits</div>
            </GlassCard>

            <GlassCard className="summary-card net">
              <div className="summary-header">
                <DollarSign size={24} className="icon-blue" />
                <span className="summary-label">Net Carryforward</span>
              </div>
              <div className="summary-value">
                GH₵ {Math.abs(totalDebt - totalCredit).toLocaleString('en-GH', { minimumFractionDigits: 2 })}
              </div>
              <div className="summary-meta">
                {totalDebt > totalCredit ? 'Net debt' : 'Net credit'}
              </div>
            </GlassCard>
          </motion.div>

          {/* Impact Preview */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
            <GlassCard className="impact-card">
              <div className="impact-header">
                <AlertTriangle size={24} className="icon-amber" />
                <h3>Rollover Impact</h3>
              </div>
              <ul className="impact-list">
                <li>
                  <Lock size={18} className="icon-highlight" />
                  <span>The <strong>{currentYear?.year}</strong> financial year will be ARCHIVED and locked</span>
                </li>
                <li>
                  <Users size={18} className="icon-highlight" />
                  <span><strong>{studentsWithDebt + studentsWithCredit}</strong> student balances will be carried forward</span>
                </li>
                <li>
                  <ArrowRight size={18} className="icon-highlight" />
                  <span>All outstanding debts will become starting balances in <strong>{nextYear?.year || 'next year'}</strong></span>
                </li>
                <li>
                  <CheckCircle size={18} className="icon-highlight" />
                  <span>Historical transaction records remain auditable in the archive</span>
                </li>
              </ul>
            </GlassCard>
          </motion.div>

          {/* Action Buttons */}
          <motion.div
            className="rollover-actions"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
          >
            <PremiumButton 
              variant="secondary" 
              size="lg"
              onClick={handleBackToFinance}
              disabled={submitting}
            >
              Cancel
            </PremiumButton>
            <PremiumButton 
              variant="danger" 
              size="lg"
              onClick={handleExecuteRollover}
              disabled={submitting || !nextYear}
              loading={submitting}
            >
              {submitting ? 'Processing Rollover...' : 'Execute Rollover'}
            </PremiumButton>
          </motion.div>
        </div>
      </div>
    );
  }

  // Completion Phase
  if (phase === 'complete') {
    return (
      <div className="rollover-page">
        <motion.div 
          className="completion-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <div className="completion-card">
            <motion.div 
              className="completion-icon"
              animate={{ scale: [0.8, 1.1, 1] }}
              transition={{ duration: 0.6 }}
            >
              <CheckCircle size={64} className="icon-success" />
            </motion.div>
            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
            >
              Rollover Complete
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              {currentYear?.year} financial year has been successfully closed and archived.<br />
              Outstanding balances have been carried forward to {nextYear?.year}.
            </motion.p>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4 }}
              className="completion-meta"
            >
              <div className="completion-stat">
                <span className="label">Students Rolled Over:</span>
                <span className="value">{studentsWithDebt + studentsWithCredit}</span>
              </div>
              <div className="completion-stat">
                <span className="label">Total Debt Carried:</span>
                <span className="value">GH₵ {totalDebt.toLocaleString('en-GH', { minimumFractionDigits: 2 })}</span>
              </div>
            </motion.div>
            <motion.p
              className="completion-redirect"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
            >
              Redirecting to Finance Hub in 3 seconds...
            </motion.p>
          </div>
        </motion.div>
      </div>
    );
  }
};

export default FinanceRollover;
