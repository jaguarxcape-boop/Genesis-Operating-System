import React, { useEffect, useState } from 'react'
import { useTitle } from '../../hooks/useTitle'
import { Link } from 'react-router-dom'
import { apiGet } from '../../api/auth/client'
import { PATHS } from '../../routes/paths'
import { useAuthStore } from '../../store/authStore'
import {
  LayoutDashboard, Users, BookOpen, GraduationCap, Building2,
  FileText, Activity, AlertCircle, TrendingUp, CheckCircle,
  PlusCircle, Bell, Settings, Search, Menu, X, CheckCircle2,
  ChevronRight, ArrowUpRight, ArrowDownRight, Check, Calendar,
  UserX, UserPlus, Award
} from 'lucide-react'
import {
  LineChart, Line, BarChart, Bar, AreaChart, Area, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts'

import '../../css/variables.css'
import '../../css/dashboard.css'
import '../../css/header.css'
import '../../css/cards.css'
import '../../css/charts.css'

const COLORS = ['#2563EB', '#FBBF24', '#22C55E', '#F59E0B', '#EF4444', '#8B5CF6'];

export default function VPDashboard() {
  useTitle('Oversight Center')
  const { user } = useAuthStore()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true)
        setError(null)
        const res = await apiGet('/staff/vp-dashboard/')
        setData(res)
      } catch (e) {
        setError(e.message || 'Failed to load oversight dashboard')
      } finally {
        setLoading(false)
      }
    }
    run()
  }, [])

  if (loading) {
    return (
      <div className="vp-loading-screen">
        <div className="vp-spinner" />
        <p>Loading Oversight Center...</p>
      </div>
    )
  }

  if (error || !data) {
    return (
      <main className="vp-layout">
        <div className="vp-main-content">
          <div className="vp-dashboard-scroll">
            <div className="vp-card vp-error-card">
              <h2>Unable to load Oversight Center</h2>
              <p className="vp-text-muted">{error || 'No data received.'}</p>
            </div>
          </div>
        </div>
      </main>
    )
  }

  const {
    institution_summary = {},
    institution_health = {},
    analytics = {},
    recent_activity = [],
    upcoming_tasks = [],
    trends = {},
    operational_governance = {}
  } = data

  const renderTrend = (trendData) => {
    if (!trendData) return null;
    const Icon = trendData.dir === 'up' ? ArrowUpRight : trendData.dir === 'down' ? ArrowDownRight : Activity;
    return (
      <div className={`vp-kpi-trend vp-trend-${trendData.dir}`}>
        <Icon size={14} /> <span>{trendData.text}</span>
      </div>
    );
  }

  const renderGovCheck = ({ icon: Icon, title, items = [], successText, warningText, getItemText }) => {
    const isComplete = items.length === 0;
    const count = items.length;

    return (
      <div className={`vp-gov-item ${isComplete ? 'vp-gov-complete' : 'vp-gov-warning'}`}>
        <div className="vp-gov-item-header">
          <div className="vp-gov-icon-title">
            <div className="vp-gov-icon-wrapper">
              <Icon size={18} />
            </div>
            <h4 className="vp-gov-title">{title}</h4>
          </div>
          <span className={`vp-gov-badge ${isComplete ? 'vp-badge-success' : 'vp-badge-warning'}`}>
            {isComplete ? 'COMPLETE' : `${count} ISSUES`}
          </span>
        </div>

        <div className="vp-gov-status-msg">
          {isComplete ? successText : warningText(count)}
        </div>

        {!isComplete && items.length > 0 && (
          <div className="vp-gov-chip-list">
            {items.slice(0, 10).map((item, idx) => (
              <span key={item.id || idx} className="vp-gov-chip">
                {getItemText(item)}
              </span>
            ))}
            {items.length > 10 && (
              <span className="vp-gov-chip vp-gov-chip-more">
                +{items.length - 10} more
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  const toggleSidebar = () => setSidebarOpen(!sidebarOpen)

  const navGroups = [
    {
      title: 'Main',
      items: [
        { label: 'Dashboard', icon: LayoutDashboard, path: '#', active: true },
        { label: 'Admissions', icon: CheckCircle, path: '#' },
      ]
    },
    {
      title: 'Academic Management',
      items: [
        { label: 'Departments', icon: Building2, path: '#' },
        { label: 'Grading', icon: FileText, path: PATHS.STAFF.VP_GRADING },
      ]
    },
    {
      title: 'Administration',
      items: [
        { label: 'Reports', icon: Activity, path: '#' },
        { label: 'People & Identity', icon: Users, path: '#' },
        { label: 'Settings', icon: Settings, path: '#' },
      ]
    }
  ]

  const healthColors = {
    enrollment_health: institution_health.enrollment_health >= 90 ? 'var(--color-success)' : 'var(--color-warning)',
    admissions_progress: institution_health.admissions_progress >= 80 ? 'var(--color-success)' : 'var(--color-warning)',
    attendance: institution_health.attendance >= 95 ? 'var(--color-success)' : 'var(--color-warning)',
    grading_completion: institution_health.grading_completion >= 100 ? 'var(--color-success)' : 'var(--color-warning)',
  }

  return (
    <div className="vp-layout">
      {/* Main Content */}
      <div className="vp-main-content">
        {/* Header */}
        <header className="vp-header">
          <div className="vp-header-left">
            <h1 className="vp-greeting">Good Morning, {user?.first_name || 'Admin'} 👋</h1>

            <div className="vp-timestamp">
              Last updated: Today • {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
          <div className="vp-header-right">
            <div className="vp-profile">
              <div className="vp-avatar">
                {user?.first_name?.[0] || 'A'}{user?.last_name?.[0] || ''}
              </div>
            </div>
          </div>
        </header>

        {/* Dashboard Scroll Area */}
        <div className="vp-dashboard-scroll">

          {/* Section 1: KPIs */}
          <section className="vp-section">
            <div className="vp-grid-6">
              <div className="vp-card vp-kpi-card vp-kpi-students">
                <div className="vp-kpi-header">
                  <span className="vp-kpi-label">Students</span>
                  <div className="vp-kpi-icon-wrapper">
                    <GraduationCap className="vp-kpi-icon" style={{ color: 'var(--color-primary)' }} />
                  </div>
                </div>
                <h3 className="vp-kpi-value" style={{ fontSize: '2.5rem', fontWeight: 900 }}>{institution_summary.students}</h3>
                {renderTrend(trends.students)}
              </div>

              <div className="vp-card vp-kpi-card vp-kpi-staff">
                <div className="vp-kpi-header">
                  <span className="vp-kpi-label">Staff</span>
                  <div className="vp-kpi-icon-wrapper">
                    <Users className="vp-kpi-icon" style={{ color: 'var(--color-accent)' }} />
                  </div>
                </div>
                <h3 className="vp-kpi-value" style={{ fontSize: '2.5rem', fontWeight: 900 }}>{institution_summary.teachers}</h3>
                {renderTrend(trends.teachers)}
              </div>

              <div className="vp-card vp-kpi-card vp-kpi-departments">
                <div className="vp-kpi-header">
                  <span className="vp-kpi-label">Departments</span>
                  <div className="vp-kpi-icon-wrapper">
                    <Building2 className="vp-kpi-icon" style={{ color: '#8B5CF6' }} />
                  </div>
                </div>
                <h3 className="vp-kpi-value" style={{ fontSize: '2.5rem', fontWeight: 900 }}>{institution_summary.departments}</h3>
                {renderTrend(trends.departments)}
              </div>

              <div className="vp-card vp-kpi-card vp-kpi-admissions">
                <div className="vp-kpi-header">
                  <span className="vp-kpi-label">Admissions</span>
                  <div className="vp-kpi-icon-wrapper">
                    <CheckCircle className="vp-kpi-icon" style={{ color: 'var(--color-success)' }} />
                  </div>
                </div>
                <h3 className="vp-kpi-value" style={{ fontSize: '2.5rem', fontWeight: 900 }}>{institution_summary.admissions}</h3>
                {renderTrend(trends.admissions)}
              </div>

              <div className="vp-card vp-kpi-card vp-kpi-approvals">
                <div className="vp-kpi-header">
                  <span className="vp-kpi-label">Approvals</span>
                  <div className="vp-kpi-icon-wrapper">
                    <AlertCircle className="vp-kpi-icon" style={{ color: 'var(--color-warning)' }} />
                  </div>
                </div>
                <h3 className="vp-kpi-value" style={{ fontSize: '2.5rem', fontWeight: 900 }}>{institution_summary.pending_approvals}</h3>
                {renderTrend(trends.approvals)}
              </div>

              <div className="vp-card vp-kpi-card vp-kpi-forms">
                <div className="vp-kpi-header">
                  <span className="vp-kpi-label">Forms</span>
                  <div className="vp-kpi-icon-wrapper">
                    <BookOpen className="vp-kpi-icon" style={{ color: '#14B8A6' }} />
                  </div>
                </div>
                <h3 className="vp-kpi-value" style={{ fontSize: '2.5rem', fontWeight: 900 }}>{institution_summary.forms}</h3>
                {renderTrend(trends.forms)}
              </div>
            </div>
          </section>

          {/* Section 2: Institution Health */}
          <section className="vp-section">
            <h2 className="vp-section-title">Institution Health</h2>
            <div className="vp-card">
              <div className="vp-health-grid">

                <div className="vp-health-card">
                  <div className="vp-health-ring-wrapper">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={[{ value: institution_health.enrollment_health }, { value: 100 - institution_health.enrollment_health }]} cx="50%" cy="50%" innerRadius={45} outerRadius={55} dataKey="value" stroke="none">
                          <Cell fill={healthColors.enrollment_health} />
                          <Cell fill="rgba(255,255,255,0.05)" />
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="vp-health-value">{institution_health.enrollment_health}%</div>
                  </div>
                  <span className="vp-health-label">Enrollment Health</span>
                </div>

                <div className="vp-health-card">
                  <div className="vp-health-ring-wrapper">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={[{ value: institution_health.admissions_progress }, { value: 100 - institution_health.admissions_progress }]} cx="50%" cy="50%" innerRadius={45} outerRadius={55} dataKey="value" stroke="none">
                          <Cell fill={healthColors.admissions_progress} />
                          <Cell fill="rgba(255,255,255,0.05)" />
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="vp-health-value">{institution_health.admissions_progress}%</div>
                  </div>
                  <span className="vp-health-label">Admissions Progress</span>
                </div>

                <div className="vp-health-card">
                  <div className="vp-health-ring-wrapper">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={[{ value: institution_health.attendance }, { value: 100 - institution_health.attendance }]} cx="50%" cy="50%" innerRadius={45} outerRadius={55} dataKey="value" stroke="none">
                          <Cell fill={healthColors.attendance} />
                          <Cell fill="rgba(255,255,255,0.05)" />
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="vp-health-value">{institution_health.attendance}%</div>
                  </div>
                  <span className="vp-health-label">Term Attendance</span>
                </div>

                <div className="vp-health-card">
                  <div className="vp-health-ring-wrapper">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={[{ value: institution_health.grading_completion }, { value: 100 - institution_health.grading_completion }]} cx="50%" cy="50%" innerRadius={45} outerRadius={55} dataKey="value" stroke="none">
                          <Cell fill={healthColors.grading_completion} />
                          <Cell fill="rgba(255,255,255,0.05)" />
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="vp-health-value">{institution_health.grading_completion}%</div>
                  </div>
                  <span className="vp-health-label">Grading Completion</span>
                </div>

              </div>
            </div>
          </section>

          {/* Section 3: Analytics */}
          <section className="vp-section">
            <h2 className="vp-section-title">Analytics</h2>
            <div className="vp-grid-3-2">

              <div className="vp-card">
                <h3 className="vp-kpi-label">Students by Department</h3>
                <div className="vp-chart-container">
                  {analytics.students_by_department?.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.students_by_department} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                        <XAxis type="number" hide />
                        <YAxis dataKey="name" type="category" stroke="var(--text-muted)" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} width={100} />
                        <Tooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} contentStyle={{ backgroundColor: 'rgba(16,24,39,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }} />
                        <Bar dataKey="value" fill="var(--color-accent)" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)' }}>
                      <Building2 size={48} opacity={0.5} style={{ marginBottom: '16px', color: 'var(--color-primary)' }} />
                      <h4 style={{ margin: '0 0 8px 0', color: 'var(--text-primary)', fontSize: '1.1rem' }}>No Departments Yet</h4>
                      <p style={{ fontSize: '0.85rem', marginBottom: '16px', textAlign: 'center', maxWidth: '200px' }}>Create your first department to begin organizing students and staff.</p>
                      <button style={{
                        background: 'var(--color-primary)', color: '#fff', border: 'none', borderRadius: '6px',
                        padding: '8px 16px', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer'
                      }}>
                        Create Department
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Section 4: Operational Governance */}
          <section className="vp-section">
            <div style={{ marginBottom: '16px' }}>
              <h2 className="vp-section-title">Operational Governance</h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                Institution Readiness & Assignment Integrity
              </p>
            </div>
            <div className="vp-card">
              <div className="vp-gov-grid">
                {/* 1. Classes Without Class Teacher */}
                {renderGovCheck({
                  icon: Users,
                  title: "Classes Without Class Teacher",
                  items: operational_governance.classes_without_teacher || [],
                  successText: "✓ Every active class has a Class Teacher assigned.",
                  warningText: (count) => `⚠ ${count} ${count === 1 ? 'Class Requires' : 'Classes Require'} a Class Teacher`,
                  getItemText: (item) => item.name
                })}

                {/* 2. Subjects Without Assigned Teacher */}
                {renderGovCheck({
                  icon: BookOpen,
                  title: "Subjects Without Assigned Teacher",
                  items: operational_governance.subjects_without_teacher || [],
                  successText: "✓ Every class subject has an assigned Teacher.",
                  warningText: (count) => `⚠ ${count} Subject ${count === 1 ? 'Assignment' : 'Assignments'} Missing`,
                  getItemText: (item) => `${item.class_name} — ${item.subject_name}`
                })}

                {/* 3. Students Without Class Placement */}
                {renderGovCheck({
                  icon: GraduationCap,
                  title: "Students Without Class Placement",
                  items: operational_governance.students_without_class || [],
                  successText: "✓ All students have been assigned to classes.",
                  warningText: (count) => `⚠ ${count} ${count === 1 ? 'Student Needs' : 'Students Need'} Class Placement`,
                  getItemText: (item) => item.name
                })}

                {/* 4. Teachers Without Department */}
                {renderGovCheck({
                  icon: Building2,
                  title: "Teachers Without Department",
                  items: operational_governance.teachers_without_department || [],
                  successText: "✓ Every Teacher belongs to a Department.",
                  warningText: (count) => `⚠ ${count} ${count === 1 ? 'Teacher Requires' : 'Teachers Require'} Department Assignment`,
                  getItemText: (item) => item.name
                })}

                {/* 5. Teachers Without Teaching Assignment */}
                {renderGovCheck({
                  icon: UserX,
                  title: "Teachers Without Teaching Assignment",
                  items: operational_governance.teachers_without_assignment || [],
                  successText: "✓ Every Teacher has at least one teaching assignment.",
                  warningText: (count) => `⚠ ${count} Teaching ${count === 1 ? 'Assignment' : 'Assignments'} Missing`,
                  getItemText: (item) => item.name
                })}

                {/* 6. Classes Without Timetable */}
                {renderGovCheck({
                  icon: Calendar,
                  title: "Classes Without Timetable",
                  items: operational_governance.classes_without_timetable || [],
                  successText: "✓ Every class has a published timetable.",
                  warningText: (count) => `⚠ ${count} ${count === 1 ? 'Class Requires' : 'Classes Require'} Timetable`,
                  getItemText: (item) => item.name
                })}

                {/* 7. Subjects Without Grading Structure */}
                {renderGovCheck({
                  icon: FileText,
                  title: "Subjects Without Grading Structure",
                  items: operational_governance.subjects_without_grading || [],
                  successText: "✓ Every subject has a grading structure.",
                  warningText: (count) => `⚠ ${count} Assessment ${count === 1 ? 'Configuration' : 'Configurations'} Missing`,
                  getItemText: (item) => `${item.class_name} — ${item.subject_name}`
                })}

                {/* 8. Admissions Awaiting Approval */}
                {renderGovCheck({
                  icon: UserPlus,
                  title: "Admissions Awaiting Approval",
                  items: operational_governance.pending_admissions || [],
                  successText: "✓ No pending admissions.",
                  warningText: (count) => `⚠ ${count} ${count === 1 ? 'Application' : 'Applications'} Awaiting Approval`,
                  getItemText: (item) => item.applicant
                })}
              </div>
            </div>
          </section>

        </div>
      </div>
    </div>
  )
}
