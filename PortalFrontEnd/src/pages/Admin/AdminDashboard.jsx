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

const AdminDashboard = () => {
  useTitle('Command Center');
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
        {/* Readiness Command Center (Phase 1) */}
        {stats.readiness_score < 100 && !stats.loading && (
            <motion.div variants={itemVariants} className="u-mb-8">
                <ReadinessCommandCenter 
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
                  <Crown className="u-w-4 u-h-4" /> FACULTY & STAFF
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
          <motion.div variants={itemVariants} className="column-span-2">
            <GlassCard className="chart-container-premium" hover={false}>
              <div className="chart-header">
                <div>
                  <h3 className="section-title">Institutional Health</h3>
                  <p className="section-subtitle">Readiness and population growth metrics</p>
                </div>
              </div>
              
              {stats?.counts?.total_students === 0 ? (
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
              ) : (
                <div className="health-active-state u-p-6">
                    <div className="u-flex u-flex-col u-items-center u-justify-center u-h-48 u-bg-white-5 u-rounded-xl u-border u-border-white-10">
                       <TrendingUp className="u-w-10 u-h-10 u-text-genesis-gold-imperial u-mb-4" />
                       <h4 className="u-text-white u-font-medium u-text-lg u-mb-2">Population Metrics Active</h4>
                       <p className="u-text-gray-400 u-text-sm u-mb-6">The institution currently manages {stats.counts.total_students} active student records.</p>
                       <PremiumButton 
                           variant="primary" 
                           size="sm" 
                           onClick={() => navigate(PATHS.ADMIN.ENROLLMENTS)}
                       >
                           View Enrollment Intel
                       </PremiumButton>
                    </div>
                </div>
              )}
            </GlassCard>
          </motion.div>

          {/* Sidebar Actions */}
          <motion.div variants={itemVariants}>
            <GlassCard className="full-height-card" hover={false}>
              <h3 className="section-title">Strategic Core</h3>
              <div className="action-grid-premium">
                {stats?.roadmap?.temporal_ready && (
                  <button 
                    className="action-button-premium u-group"
                    onClick={() => navigate(PATHS.ADMIN.LIFECYCLE)}
                  >
                    <div className="icon-box-premium">
                      <Calendar className="u-w-5 u-h-5" />
                    </div>
                    <div className="action-text">
                      <p className="action-title">Academic Rollover</p>
                      <p className="action-desc">Transition term lifecycle</p>
                    </div>
                    <ArrowUpRight className="u-ml-auto u-w-4 u-h-4 action-arrow" />
                  </button>
                )}

                {/* Ghosted for now: Premium Invoicing
                {stats?.roadmap?.structural_ready && (
                  <button 
                    className="action-button-premium u-group"
                    onClick={() => navigate(PATHS.ADMIN.FINANCE_BASE)}
                  >
                    <div className="icon-box-premium">
                      <Crown className="u-w-5 u-h-5" />
                    </div>
                    <div className="action-text">
                      <p className="action-title">Premium Invoicing</p>
                      <p className="action-desc">Generate term structures</p>
                    </div>
                    <ArrowUpRight className="u-ml-auto u-w-4 u-h-4 action-arrow" />
                  </button>
                )}
                */}

                <button 
                  className="action-button-premium u-group"
                  onClick={() => navigate(PATHS.ADMIN.ACADEMICS_BASE)}
                >
                  <div className="icon-box-premium">
                    <Settings className="u-w-5 u-h-5" />
                  </div>
                  <div className="action-text">
                    <p className="action-title">System Calibration</p>
                    <p className="action-desc">Adjust institutional variables</p>
                  </div>
                  <ArrowUpRight className="u-ml-auto u-w-4 u-h-4 action-arrow" />
                </button>

                <button 
                  className="action-button-premium u-group"
                  onClick={() => navigate(PATHS.ADMIN.ENROLLMENTS)}
                >
                  <div className="icon-box-premium">
                    <BarChart3 className="u-w-5 u-h-5" />
                  </div>
                  <div className="action-text">
                    <p className="action-title">Enrollment Intel</p>
                    <p className="action-desc">Monitor population trends</p>
                  </div>
                  <ArrowUpRight className="u-ml-auto u-w-4 u-h-4 action-arrow" />
                </button>
              </div>

              {/* Ghosted for now: Financial Hub Search Bar
              <div className="financial-search-box-premium">
                <Search className="search-icon-premium" />
                <input 
                  type="text" 
                  placeholder="Search payments by Reference ID..." 
                  className="search-input-premium"
                  onChange={(e) => console.log('Searching for:', e.target.value)}
                />
              </div>
              */}

              <div className="audit-trail-section">
                <h4 className="audit-title">System Audit Brief</h4>
                <div className="audit-list">
                    <div className="audit-item">
                        <div className="audit-dot" />
                        <div>
                        <p className="audit-event">Institutional Setup Verified</p>
                        <p className="audit-meta">Dynamic Readiness Hub Activated</p>
                        </div>
                    </div>
                </div>
              </div>
            </GlassCard>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
};

export default AdminDashboard;

