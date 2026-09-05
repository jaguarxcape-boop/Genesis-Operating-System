import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Users,
  BookOpen,
  ArrowUpRight,
  CheckCircle2,
  Crown,
  AlertCircle,
  TrendingUp,
  Send,
  Calendar
} from 'lucide-react';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import ReadinessCommandCenter from '../../components/Admin/ReadinessCommandCenter';
import SetupGuideSidebar from '../../components/Admin/SetupGuideSidebar';
import './AdminCommon.css';
import './AdminDashboard.css';

import { useTitle } from '../../hooks/useTitle';
import { apiGet, apiPost } from '../../api/auth/client';
import { PATHS } from '../../routes/paths';
import { useThemeStore } from '../../store/themeStore';
import useTenantStore from '../../store/tenantStore';
import { useAuth } from '../../hooks/useAuth';
import Swal from 'sweetalert2';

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

  const attendanceHealthInfo = useMemo(() => {
    const att = stats?.attendance_today;
    if (!att || att.forms_submitted === 0) {
      return { value: '—', tier: 'unrecorded' };
    }
    const { present = 0, late = 0, absent = 0 } = att;
    const totalRecorded = present + late + absent;
    if (totalRecorded === 0) {
      return { value: '—', tier: 'unrecorded' };
    }
    const pct = ((present + late) / totalRecorded) * 100;
    const formatted = pct.toFixed(1) + '%';
    let tier = 'healthy';
    if (pct < 75) {
      tier = 'critical';
    } else if (pct < 90) {
      tier = 'warning';
    }
    return { value: formatted, tier };
  }, [stats?.attendance_today]);

  const attendanceNotificationState = useMemo(() => {
    const att = stats?.attendance_today;
    if (!att || att.forms_submitted === 0) {
      return {
        type: 'neutral',
        label: 'No Attendance Recorded',
        canNotify: false
      };
    }
    if (att.absent === 0) {
      return {
        type: 'clean',
        label: 'No Absences Today',
        canNotify: false
      };
    }
    if (att.pending_notifications > 0) {
      return {
        type: 'warning',
        label: `${att.pending_notifications} Absentee${att.pending_notifications > 1 ? 's' : ''} Pending Alert`,
        canNotify: true
      };
    }
    return {
      type: 'success',
      label: 'Guardian Alerts Sent',
      canNotify: false
    };
  }, [stats?.attendance_today]);

  const formattedAttendanceDate = useMemo(() => {
    const rawDate = stats?.attendance_today?.date;
    if (!rawDate) return '';
    try {
      const parts = rawDate.split('T')[0].split('-');
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        const weekday = d.toLocaleDateString('en-GB', { weekday: 'long' });
        const day = d.getDate();
        const month = d.toLocaleDateString('en-GB', { month: 'long' });
        const year = d.getFullYear();

        const suffix = (n) => {
          if (n > 3 && n < 21) return 'th';
          switch (n % 10) {
            case 1: return 'st';
            case 2: return 'nd';
            case 3: return 'rd';
            default: return 'th';
          }
        };

        return `${weekday}, ${day}${suffix(day)} ${month} ${year}`;
      }
      return rawDate;
    } catch {
      return rawDate;
    }
  }, [stats?.attendance_today?.date]);

  const handleDispatchSMS = async () => {
    if (!stats?.attendance_today) return;
    const { pending_notifications, absent } = stats.attendance_today;
    
    if (pending_notifications === 0) {
      Swal.fire({
        title: 'All Caught Up',
        text: 'No pending absence notifications for today.',
        icon: 'info',
        confirmButtonColor: 'var(--primary-accent)'
      });
      return;
    }

    const result = await Swal.fire({
      title: 'Send absence notifications?',
      html: `
        <div style="text-align: left; margin-top: 10px;">
          <p><strong>${pending_notifications}</strong> students are currently pending notifications.</p>
          <p>Messages will be sent to their registered parent/guardian contacts.</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--primary-accent)',
      cancelButtonColor: '#6b7280',
      confirmButtonText: `Send ${pending_notifications} Notifications`,
      cancelButtonText: 'Cancel'
    });

    if (result.isConfirmed) {
      try {
        const response = await apiPost('/admin/dispatch-attendance-sms/');
        if (response.success) {
          Swal.fire({
            title: 'Dispatched!',
            text: `Successfully dispatched ${response.dispatched_count} notifications.`,
            icon: 'success',
            confirmButtonColor: 'var(--primary-accent)'
          });
          fetchData(); // refresh the dashboard stats
        }
      } catch (err) {
        Swal.fire({
          title: 'Error',
          text: err.message || 'Failed to dispatch notifications.',
          icon: 'error',
          confirmButtonColor: 'var(--primary-accent)'
        });
      }
    }
  };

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
              <span key={index} className="role-tag-genesis">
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

        {/* Today's Attendance Widget - Executive Design */}
        {stats?.attendance_today && (
          <motion.div variants={itemVariants} className="u-mb-8">
            <div className="attendance-executive-card">
              {/* Row 1: Header Identity (Left) & Realtime Health/Alerts (Right) */}
              <div className="att-header-row">
                <div className="att-title-group">
                  <div className="att-title-main">
                    <span className="att-title-icon-wrapper">
                      <BookOpen size={18} />
                    </span>
                    <span className="att-title-text">Today's Attendance</span>
                  </div>
                  {formattedAttendanceDate && (
                    <span className="att-date-badge">
                      <Calendar size={13} className="att-date-icon" />
                      {formattedAttendanceDate}
                    </span>
                  )}
                </div>

                <div className="att-header-meta">
                  <div className={`att-status-pill att-status-${attendanceNotificationState.type}`}>
                    <span className="att-status-dot" />
                    <span>{attendanceNotificationState.label}</span>
                  </div>

                  <div className={`att-health-badge att-health-${attendanceHealthInfo.tier}`}>
                    <span className="att-health-num">{attendanceHealthInfo.value}</span>
                    <span className="att-health-label">HEALTH</span>
                  </div>
                </div>
              </div>

              {/* Row 2: Executive Segmented Bar (Left) & Standard Action Controls (Right) */}
              <div className="att-body-row">
                <div className="att-segmented-bar">
                  <div className="att-segment">
                    <span className="att-segment-label">CLASSES</span>
                    <span className="att-segment-value" style={{ color: stats.attendance_today.forms_submitted > 0 ? '#0284c7' : undefined }}>
                      <strong>{stats.attendance_today.forms_submitted}</strong>
                      <span className="att-segment-sub">/{stats.attendance_today.total_forms}</span>
                    </span>
                  </div>

                  <div className="att-segment-divider" />

                  <div className="att-segment">
                    <span className="att-segment-label">PRESENT</span>
                    <span className="att-segment-value" style={{ color: stats.attendance_today.present > 0 ? '#10b981' : undefined }}>
                      <strong>{stats.attendance_today.present}</strong>
                    </span>
                  </div>

                  <div className="att-segment-divider" />

                  <div className="att-segment">
                    <span className="att-segment-label">ABSENT</span>
                    <span className="att-segment-value" style={{ color: stats.attendance_today.absent > 0 ? '#f43f5e' : undefined }}>
                      <strong>{stats.attendance_today.absent}</strong>
                    </span>
                  </div>

                  <div className="att-segment-divider" />

                  <div className="att-segment">
                    <span className="att-segment-label">LATE</span>
                    <span className="att-segment-value" style={{ color: stats.attendance_today.late > 0 ? '#f59e0b' : undefined }}>
                      <strong>{stats.attendance_today.late}</strong>
                    </span>
                  </div>
                </div>

                <div className="att-actions-strip">
                  <button 
                    type="button"
                    className="att-btn-review" 
                    onClick={() => navigate(PATHS.ADMIN.ATTENDANCE_REVIEW)}
                  >
                    Review Roster
                  </button>
                  <button 
                    type="button"
                    className="att-btn-notify" 
                    onClick={handleDispatchSMS}
                    disabled={!attendanceNotificationState.canNotify}
                  >
                    <Send size={14} />
                    <span>Notify Parents</span>
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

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


