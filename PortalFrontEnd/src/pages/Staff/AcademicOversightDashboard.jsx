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
  UserX, UserPlus, Award, Shield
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

export default function AcademicOversightDashboard() {
  useTitle('Academic Oversight Center')
  const { user } = useAuthStore()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true)
        setError(null)
        const res = await apiGet('/staff/vp-dashboard/')
        setData(res)
      } catch (e) {
        setError(e.message || 'Failed to load academic oversight center')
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
        <p>Loading Academic Oversight Center...</p>
      </div>
    )
  }

  if (error || !data) {
    return (
      <main className="vp-layout">
        <div className="vp-main-content">
          <div className="vp-dashboard-scroll">
            <div className="vp-card vp-error-card">
              <h2>Unable to load Academic Oversight Center</h2>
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

        <p className="vp-gov-status-text">
          {isComplete ? successText : warningText(count)}
        </p>

        {!isComplete && (
          <ul className="vp-gov-list">
            {items.map((item, idx) => (
              <li key={idx} className="vp-gov-list-item">
                <AlertCircle size={14} className="vp-text-amber" />
                <span>{getItemText(item)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="vp-layout">
      <main className="vp-main-content">
        <header className="vp-topbar">
          <div className="vp-topbar-left">
            <div className="vp-greeting-group">
              <span className="vp-greeting-badge">
                <Shield size={12} /> Academic Executive Oversight
              </span>
              <h1 className="vp-page-title">
                Welcome back, {user?.first_name ? `${user.first_name} ${user.last_name || ''}` : user?.username || 'Administrator'}
              </h1>
            </div>
          </div>

          <div className="vp-topbar-right">
            <Link to={PATHS.STAFF.ASSIGNMENT_DEFICITS} className="vp-quick-action-btn">
              <AlertCircle size={16} /> <span>Assignment Deficits</span>
            </Link>
            <Link to={PATHS.STAFF.GRADING_OVERVIEW} className="vp-quick-action-btn primary">
              <BarChart size={16} /> <span>Grading Oversight</span>
            </Link>
          </div>
        </header>

        <div className="vp-dashboard-scroll">
          {/* Top KPI Cards */}
          <section className="vp-kpi-grid">
            <div className="vp-card vp-kpi-card">
              <div className="vp-kpi-header">
                <span className="vp-kpi-label">Active Students</span>
                <div className="vp-kpi-icon-wrap blue"><GraduationCap size={18} /></div>
              </div>
              <div className="vp-kpi-val">{institution_summary.students ?? 0}</div>
              {renderTrend(trends.students)}
            </div>

            <div className="vp-card vp-kpi-card">
              <div className="vp-kpi-header">
                <span className="vp-kpi-label">Faculty Staff</span>
                <div className="vp-kpi-icon-wrap amber"><Users size={18} /></div>
              </div>
              <div className="vp-kpi-val">{institution_summary.teachers ?? 0}</div>
              {renderTrend(trends.teachers)}
            </div>

            <div className="vp-card vp-kpi-card">
              <div className="vp-kpi-header">
                <span className="vp-kpi-label">Class Forms</span>
                <div className="vp-kpi-icon-wrap emerald"><Building2 size={18} /></div>
              </div>
              <div className="vp-kpi-val">{institution_summary.forms ?? 0}</div>
              {renderTrend(trends.forms)}
            </div>

            <div className="vp-card vp-kpi-card">
              <div className="vp-kpi-header">
                <span className="vp-kpi-label">Academic Health</span>
                <div className="vp-kpi-icon-wrap purple"><Activity size={18} /></div>
              </div>
              <div className="vp-kpi-val">{institution_health.score ?? 100}%</div>
              {renderTrend(trends.health)}
            </div>
          </section>

          {/* Operational Governance Panel */}
          <section className="vp-section">
            <div className="vp-section-header">
              <h3>Academic Operational Governance</h3>
              <p className="vp-text-muted">Real-time validation of academic assignments and curriculum integrity</p>
            </div>

            <div className="vp-gov-grid">
              {renderGovCheck({
                icon: Users,
                title: 'Form Tutor Placements',
                items: operational_governance.unassigned_forms || [],
                successText: 'All class forms have designated form tutors assigned.',
                warningText: (c) => `${c} form(s) currently lack a form tutor.`,
                getItemText: (f) => `${f.name} (Form ID: ${f.id}) - Form tutor unassigned`
              })}

              {renderGovCheck({
                icon: BookOpen,
                title: 'Subject Staffing Deficits',
                items: operational_governance.unassigned_subjects || [],
                successText: 'All registered subjects have assigned teachers this term.',
                warningText: (c) => `${c} subject assignment deficit(s) detected.`,
                getItemText: (s) => `${s.subject_name} (${s.form_name}) - Unassigned teacher`
              })}
            </div>
          </section>

          {/* Analytics & Distribution */}
          <section className="vp-section vp-grid-2">
            <div className="vp-card">
              <div className="vp-card-header">
                <h4>Enrollment Distribution</h4>
              </div>
              <div className="vp-chart-container">
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={analytics.enrollment_by_form || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="form_name" stroke="#64748b" />
                    <YAxis stroke="#64748b" />
                    <Tooltip contentStyle={{ background: '#0f172a', borderColor: 'rgba(255,255,255,0.1)' }} />
                    <Bar dataKey="students" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="vp-card">
              <div className="vp-card-header">
                <h4>Grading Completeness Progress</h4>
              </div>
              <div className="vp-chart-container">
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie
                      data={analytics.grading_progress || [
                        { name: 'Complete', value: 75 },
                        { name: 'Pending', value: 25 }
                      ]}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={90}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {COLORS.map((color, index) => (
                        <Cell key={`cell-${index}`} fill={color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ background: '#0f172a', borderColor: 'rgba(255,255,255,0.1)' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
