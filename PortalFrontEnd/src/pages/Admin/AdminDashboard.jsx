import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  CreditCard,
  BookOpen,
  Calendar,
  ArrowUpRight,
  Search,
  CheckCircle2,
  Settings,
  Zap,
  Crown,
  Sun,
  Moon,
  AlertCircle,
  TrendingUp,
  BarChart3
} from 'lucide-react';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import ReadinessCommandCenter from '../../components/Admin/ReadinessCommandCenter';
import SetupGuideSidebar from '../../components/Admin/SetupGuideSidebar';
import './AdminCommon.css';
import './AdminDashboard.css';
import {
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area
} from 'recharts';
import { useTitle } from '../../hooks/useTitle';
import { apiGet } from '../../api/auth/client';
import { PATHS } from '../../routes/paths';
import { useThemeStore } from '../../store/themeStore';
import useTenantStore from '../../store/tenantStore';
import ReadinessGauge from '../../components/Admin/ReadinessGauge';
import { useAuth } from '../../hooks/useAuth';

const AdminDashboard = () => {
  useTitle('Command Center');
  const { user } = useAuth();
  const schoolName = useTenantStore(state => state.schoolName);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const { theme, toggleTheme } = useThemeStore();
  const [stats, setStats] = useState({
    readiness_score: 0,
    active_year: null,
    active_term: null,
    counts: {
      total_students: 0,
      total_teachers: 0,
      total_enrollments: 0,
      total_forms: 0,
      pending_approvals: 0,
      unsubmitted_teachers: 0,
      unrecorded_grades: 0,
    },
    tasks: [],
    roadmap: {},
    loading: true
  });

  const navigate = useNavigate();

  const fetchData = async () => {
    try {
      const data = await apiGet('/dashboard/');
      if (data && data.role === 'ADMIN') {
        setStats({
          ...data,
          loading: false
        });
      }
    } catch (err) {
      console.error('Dashboard error:', err);
      setStats(prev => ({ ...prev, loading: false }));
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  /* Redundant local toggleTheme removed in favor of useThemeStore */

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 }
  };

  return (
    <div className="genesis-dashboard">

      <motion.div
        variants={containerVariants}
        initial="u-hidden"
        animate="show"
        className="dashboard-content-stack"
      >
        {/* Welcome & Role Tags */}
        {user?.custom_roles?.length > 0 && (
          <motion.div variants={itemVariants} style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            {user?.custom_roles?.map((roleName, index) => (
              <span key={index} style={{
                background: 'linear-gradient(135deg, rgba(234, 179, 8, 0.15) 0%, rgba(245, 158, 11, 0.15) 100%)',
                border: '1px solid rgba(234, 179, 8, 0.3)',
                color: '#facc15',
                padding: '4px 10px',
                borderRadius: '12px',
                fontSize: '0.75rem',
                fontWeight: '700',
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                boxShadow: '0 2px 10px rgba(234, 179, 8, 0.1)',
                backdropFilter: 'blur(4px)'
              }}>
                🛡️ {roleName}
              </span>
            ))}
          </motion.div>
        )}

        {/* Readiness Command Center (Phase 1) */}
        {(stats.loading || stats.readiness_score < 100) && (
          <motion.div variants={itemVariants} className="u-mb-8">
            <ReadinessCommandCenter
              isLoading={stats.loading}
              readiness={stats.readiness_score}
              roadmap={stats.roadmap}
              counts={stats.counts}
              session_status={stats.session_status}
              onLaunchGuide={() => setIsGuideOpen(true)}
            />
          </motion.div>
        )}

        {/* Setup Guide Overlay (Phase 1) */}
        <SetupGuideSidebar
          isOpen={isGuideOpen}
          onClose={() => setIsGuideOpen(false)}
          readiness={stats.readiness_score}
          roadmap={stats.roadmap}
        />

        {/* KPI Grid */}
        <div className="kpi-grid-premium">
          {stats?.counts?.total_students > 0 && (
            <motion.div variants={itemVariants}>
              <GlassCard
                illuminated
                className="kpi-card-premium u-cursor-pointer"
                hover
                onClick={() => navigate(PATHS.ADMIN.PEOPLE_BASE + '?tab=students')}
                style={{ '--orb-color': 'var(--primary-accent)' }}
              >
                <div className="kpi-indicator" style={{ color: 'var(--primary-accent)' }} />
                <div className="kpi-label">
                  <Users className="u-w-4 u-h-4" /> TOTAL STUDENTS
                </div>
                <div className="kpi-value-box">
                  <h3 className="kpi-value">{stats.counts.total_students}</h3>
                  <div className="kpi-trend trend-up">
                    <ArrowUpRight className="u-w-3 u-h-3 u-mr-1" /> Term Enrollment
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          )}

          {stats?.counts?.total_enrollments > 0 && (
            <motion.div variants={itemVariants}>
              <GlassCard
                illuminated
                className="kpi-card-premium u-cursor-pointer"
                hover
                onClick={() => navigate(PATHS.ADMIN.ENROLLMENTS)}
                style={{ '--orb-color': 'var(--genesis-gold-imperial)' }}
              >
                <div className="kpi-indicator" style={{ color: 'var(--genesis-gold-imperial)' }} />
                <div className="kpi-label">
                  <TrendingUp className="u-w-4 u-h-4" /> TOTAL ENROLLMENTS
                </div>
                <div className="kpi-value-box">
                  <h3 className="kpi-value">{stats.counts.total_enrollments}</h3>
                  <div className="kpi-trend trend-up">
                    <ArrowUpRight className="u-w-3 u-h-3 u-mr-1" /> Population Hub
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          )}

          {stats?.counts?.total_teachers > 0 && (
            <motion.div variants={itemVariants}>
              <GlassCard
                className="kpi-card-premium u-cursor-pointer"
                hover
                onClick={() => navigate(PATHS.ADMIN.PEOPLE_BASE + '?tab=staff')}
                style={{ '--orb-color': 'var(--accent-emerald)' }}
              >
                <div className="kpi-indicator" style={{ color: 'var(--accent-emerald)' }} />
                <div className="kpi-label">
                  <Crown className="u-w-4 u-h-4" /> TEACHERS & STAFF
                </div>
                <div className="kpi-value-box">
                  <h3 className="kpi-value">{stats.counts.total_teachers}</h3>
                  <div className="kpi-trend trend-neutral">
                    Onboarded Members
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          )}

          {stats?.counts?.pending_approvals > 0 && (
            <motion.div variants={itemVariants}>
              <GlassCard
                className="kpi-card-premium u-cursor-pointer"
                hover
                onClick={() => navigate(PATHS.ADMIN.PEOPLE_BASE + '?tab=approvals')}
                style={{ '--orb-color': 'var(--accent-gold)' }}
              >
                <div className="kpi-indicator" style={{ color: 'var(--accent-gold)' }} />
                <div className="kpi-label">
                  <BookOpen className="u-w-4 u-h-4" /> PENDING ACTIONS
                </div>
                <div className="kpi-value-box">
                  <h3 className="kpi-value">{stats.counts.pending_approvals}</h3>
                  <div className="kpi-trend trend-warning">
                    Approval Required
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          )}

          {stats?.counts && (
            <motion.div variants={itemVariants}>
              <GlassCard
                className="kpi-card-premium u-cursor-pointer"
                hover
                onClick={() => navigate(PATHS.ADMIN.ACADEMIC_CRUD)}
                style={{ '--orb-color': 'rgba(239, 68, 68, 0.4)' }}
              >
                <div className="kpi-indicator" style={{ color: 'rgb(248, 113, 113)' }} />
                <div className="kpi-label">
                  <AlertCircle className="u-w-4 u-h-4" /> PENDING TEACHER SUBMISSIONS
                </div>
                <div className="kpi-value-box">
                  <h3 className="kpi-value">{stats.counts.unsubmitted_teachers ?? 0}</h3>
                  <div className="kpi-trend trend-warning">
                    Unsubmitted Forms
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          )}

          {stats?.counts && (
            <motion.div variants={itemVariants}>
              <GlassCard
                className="kpi-card-premium u-cursor-pointer"
                hover
                onClick={() => navigate(PATHS.ADMIN.ACADEMIC_CRUD)}
                style={{ '--orb-color': 'var(--genesis-gold-imperial)' }}
              >
                <div className="kpi-indicator" style={{ color: 'var(--genesis-gold-imperial)' }} />
                <div className="kpi-label">
                  <BookOpen className="u-w-4 u-h-4" /> UNRECORDED STUDENT GRADES
                </div>
                <div className="kpi-value-box">
                  <h3 className="kpi-value">{stats.counts.unrecorded_grades ?? 0}</h3>
                  <div className="kpi-trend trend-neutral">
                    Pending Student Marks
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          )}

          <motion.div variants={itemVariants}>
            <GlassCard
              className="kpi-card-premium"
              hover
              style={{ '--orb-color': 'var(--accent-purple)' }}
            >
              <div className="kpi-indicator" style={{ color: 'var(--accent-purple)' }} />
              <div className="kpi-label">
                <CheckCircle2 className="u-w-4 u-h-4" /> SYSTEM VITALITY
              </div>
              <div className="kpi-value-box">
                <h3 className="kpi-value">{stats.readiness_score}%</h3>
                <div className="kpi-trend trend-up">
                  Readiness Score
                </div>
              </div>
            </GlassCard>
          </motion.div>
        </div>

        {/* Main Dashboard Grid */}
        <div className="dashboard-main-grid">

          {stats?.counts?.total_students === 0 && (
            <motion.div variants={itemVariants} className="column-span-2">
              <GlassCard className="chart-container-premium" hover={false}>
                <div className="chart-header">
                  <div>
                    <h3 className="section-title">Institutional Health</h3>
                    <p className="section-subtitle">Readiness and population growth metrics</p>
                  </div>
                </div>

                <div className="health-empty-state">
                  <p className="empty-state-text">Population metrics will appear as you onboard your first batch of students.</p>
                  <PremiumButton
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate(PATHS.ADMIN.PEOPLE_BASE + '?tab=students')}
                  >
                    Begin Enrollment
                  </PremiumButton>
                </div>

              </GlassCard>
            </motion.div>
          )}
     
  
        </div>
      </motion.div>
    </div>
  );
};

export default AdminDashboard;


