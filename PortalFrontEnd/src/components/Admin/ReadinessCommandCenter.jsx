import React from 'react';
import { motion } from 'framer-motion';
import { 
  Sparkles, 
  ArrowRight, 
  ShieldCheck, 
  Zap, 
  CheckCircle2, 
  Circle,
  Building2,
  Calendar,
  Users,
  GraduationCap
} from 'lucide-react';
import GlassCard from '../Common/GlassCard';
import PremiumButton from '../Common/PremiumButton';
import './ReadinessCommandCenter.css';
import { useNavigate } from 'react-router-dom';
import { PATHS } from '../../routes/paths';

const ReadinessCommandCenter = ({ isLoading = false, readiness, roadmap, onLaunchGuide, counts, session_status }) => {
  const navigate = useNavigate();
  const isFrozen = readiness < 100 || session_status === 'YEAR_INACTIVE';
  const isRolloverMode = session_status === 'YEAR_INACTIVE';

  const phases = [
    { 
      id: 'identity', 
      label: 'Identity', 
      icon: <Building2 size={14} />, 
      ready: roadmap?.identity_ready 
    },
    { 
      id: 'academics', 
      label: 'Academics', 
      icon: <Calendar size={14} />, 
      ready: roadmap?.temporal_ready && roadmap?.structural_ready 
    },
    { 
      id: 'staff', 
      label: 'Staff', 
      icon: <Users size={14} />, 
      ready: roadmap?.staff_ready 
    },
    { 
      id: 'population', 
      label: 'Population', 
      icon: <GraduationCap size={14} />, 
      ready: roadmap?.population_ready 
    },
  ];

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const item = {
    hidden: { opacity: 0, x: -10 },
    show: { opacity: 1, x: 0 }
  };

  if (isLoading) {
    return (
      <GlassCard 
        illuminated 
        hover={false} 
        className="readiness-command-card"
        style={{ '--orb-color': 'var(--text-muted)' }}
      >
        <div className="command-card-content">
          <div className="gauge-section" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            <div className="command-skeleton-ring" />
          </div>

          <div className="info-section" style={{ width: '100%' }}>
            <div className="status-header">
              <div className="status-badge" style={{ background: 'var(--glass-bg)', border: 'none' }}>
                <div className="command-skeleton-bar" style={{ width: '80px', height: '12px' }}></div>
              </div>
              <h2 className="command-title animate-pulse">
                <div className="command-skeleton-bar" style={{ width: '250px', height: '28px', marginTop: '10px' }}></div>
              </h2>
            </div>
            
            <div className="command-description animate-pulse" style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '1rem', marginBottom: '1.5rem' }}>
              <div className="command-skeleton-bar" style={{ width: '100%', height: '12px' }}></div>
              <div className="command-skeleton-bar" style={{ width: '85%', height: '12px' }}></div>
            </div>

            <div className="command-roadmap-summary animate-pulse" style={{ display: 'flex', gap: '12px', marginBottom: '1.5rem' }}>
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="command-skeleton-bar" style={{ width: '90px', height: '28px', borderRadius: '16px' }}></div>
              ))}
            </div>

            <div className="command-actions animate-pulse">
               <div className="command-skeleton-bar" style={{ width: '220px', height: '48px', borderRadius: '12px' }}></div>
            </div>
          </div>
        </div>
      </GlassCard>
    );
  }

  return (
    <GlassCard 
      illuminated 
      hover={false} 
      className="readiness-command-card"
      style={{ '--orb-color': isFrozen ? 'var(--accent-gold)' : 'var(--accent-emerald)' }}
    >
      <div className="command-card-content">
        <div className="gauge-section">
          <div className="radial-gauge-container">
            <svg viewBox="0 0 100 100" className="radial-gauge">
              <circle className="gauge-track" cx="50" cy="50" r="45" />
              <motion.circle 
                className="gauge-progress" 
                cx="50" cy="50" r="45" 
                initial={{ strokeDashoffset: 283 }}
                animate={{ strokeDashoffset: 283 - (283 * (readiness / 100)) }}
                transition={{ duration: 1.5, ease: "easeOut" }}
              />
            </svg>
            <div className="gauge-text">
              <span className="gauge-value">{readiness}%</span>
              <span className="gauge-label">READY</span>
            </div>
          </div>
        </div>

        <div className="info-section">
          <div className="status-header">
            {isFrozen ? (
              <div className="status-badge frozen">
                <Zap size={12} /> INSTITUTION FROZEN
              </div>
            ) : (
              <div className="status-badge live">
                <ShieldCheck size={12} /> FULLY OPERATIONAL
              </div>
            )}
            <h2 className="command-title">Institutional <span className="u-text-gradient-imperial">Genesis</span></h2>
          </div>
          
          <p className="command-description">
            {isRolloverMode 
              ? "Academic rollover in progress. The institution is currently locked for students and teachers while you stage the next session."
              : isFrozen 
                ? "Your institutional engine is partially converged. Complete the remaining core pillars to unlock the full management suite."
                : "Institutional calibration complete. Core architecture is synchronized and ready for the academic cycle."}
          </p>

          {isRolloverMode && (
            <div className="rollover-action-grid">
              <div className="rollover-stat-card glass-panel">
                <div className="rollover-stat-header">
                  <GraduationCap size={18} className="rollover-stat-icon rollover-stat-icon--promotion" />
                  <span>PROMOTION ENGINE</span>
                </div>
                <div className="rollover-stat-value">{counts?.pending_promotions || 0}</div>
                <p className="rollover-stat-desc">Students pending transition</p>
                <PremiumButton 
                  variant="secondary" 
                  size="sm" 
                  fullWidth
                  style={{ marginTop: '0.75rem' }}
                  onClick={() => navigate('/admin/promotions')}
                >
                  Execute Promotions
                </PremiumButton>
              </div>

              <div className="rollover-stat-card glass-panel">
                <div className="rollover-stat-header">
                  <Zap size={18} className="rollover-stat-icon rollover-stat-icon--finance" />
                  <span>FINANCIAL ROLLOVER</span>
                </div>
                <div className="rollover-stat-value">GH₵ {counts?.unsettled_arrears?.toLocaleString() || '0'}</div>
                <p className="rollover-stat-desc">Total arrears to carry forward</p>
                <PremiumButton 
                  variant="secondary" 
                  size="sm" 
                  fullWidth
                  style={{ marginTop: '0.75rem' }}
                  onClick={() => navigate(PATHS.ADMIN.FINANCE_ROLLOVER)}
                >
                  Transfer Balances
                </PremiumButton>
              </div>
            </div>
          )}

          <motion.div 
            variants={container}
            initial="u-hidden"
            animate="show"
            className="command-roadmap-summary"
          >
            {phases.map((phase) => (
              <motion.div 
                key={phase.id} 
                variants={item}
                className={`roadmap-mini-badge ${phase.ready ? 'ready' : ''}`}
              >
                {phase.ready ? <CheckCircle2 size={12} className="phase-ready-icon" /> : <Circle size={12} className="phase-pending-icon" />}
                <span className="badge-icon-wrap">{phase.icon}</span>
                <span className="badge-label">{phase.label}</span>
              </motion.div>
            ))}
          </motion.div>

          <div className="command-actions">
            <PremiumButton 
              variant="primary" 
              size="lg" 
              onClick={onLaunchGuide}
              className="setup-cta-button"
            >
              <Sparkles size={20} style={{ marginRight: '0.5rem', flexShrink: 0 }} />
              {isFrozen ? "RESUME GENESIS SEQUENCE" : "MANAGE ARCHITECTURE"}
              <ArrowRight size={20} style={{ marginLeft: '0.75rem', flexShrink: 0 }} />
            </PremiumButton>
          </div>
        </div>
      </div>

      <div className="command-accent-glow" />
    </GlassCard>
  );
};

export default ReadinessCommandCenter;


