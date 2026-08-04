import React from 'react'
import { Link } from 'react-router-dom'
import {
  Building2,
  Briefcase,
  Users,
  Shield,
  CalendarDays,
  Layers,
  User,
  HelpCircle,
  Clock,
  CheckCircle2,
  ChevronRight,
  ArrowUpRight,
  Bell,
  FileText,
} from 'lucide-react'
import { PATHS } from '../../routes/paths'
import './NonTeachingStaffDashboard.css'

export default function NonTeachingStaffDashboard({ data }) {
  const profile = data?.profile || {}
  const department = data?.department || {}
  const institution = data?.institution || {}
  const quickActions = data?.quick_actions || []

  return (
    <div className="admin-staff-dashboard fade-in">
      {/* HERO BANNER */}
      <header className="admin-hero">
        <div className="admin-hero__content">
          <div className="admin-hero__badge">
            <Briefcase size={14} />
            <span>Administrative & Operational Workspace</span>
          </div>
          <h1 className="admin-hero__title">
            Welcome back, {profile.full_name || 'Staff Member'}
          </h1>
          <p className="admin-hero__subtitle">
            {data.primary_role_label || 'Administrative Staff'} • {department.name || 'General Administration'} Division
          </p>
        </div>

        <div className="admin-hero__session">
          <div className="session-pill">
            <CalendarDays size={14} />
            <span>Session: <strong>{institution.active_year || 'N/A'}</strong></span>
          </div>
          <div className="session-pill">
            <Layers size={14} />
            <span>Term: <strong>{institution.active_term || 'N/A'}</strong></span>
          </div>
        </div>
      </header>

      {/* METRIC CARDS */}
      <section className="admin-metrics-grid">
        <div className="admin-metric-card">
          <div className="admin-metric-icon dept">
            <Building2 size={20} />
          </div>
          <div className="admin-metric-info">
            <span className="val">{department.name || 'General Admin'}</span>
            <span className="lbl">Assigned Department</span>
            <span className="sub">Category: {department.category_display || 'Administrative'}</span>
          </div>
        </div>

        <div className="admin-metric-card">
          <div className="admin-metric-icon supervisor">
            <Shield size={20} />
          </div>
          <div className="admin-metric-info">
            <span className="val">{department.head_of_department_name || 'Unassigned'}</span>
            <span className="lbl">Department Head / Supervisor</span>
            <span className="sub">Line Manager</span>
          </div>
        </div>

        <div className="admin-metric-card">
          <div className="admin-metric-icon staff">
            <Users size={20} />
          </div>
          <div className="admin-metric-info">
            <span className="val">{institution.department_staff_count ?? 1}</span>
            <span className="lbl">Department Roster</span>
            <span className="sub">Colleagues in Division</span>
          </div>
        </div>

        <div className="admin-metric-card">
          <div className="admin-metric-icon inst">
            <Users size={20} />
          </div>
          <div className="admin-metric-info">
            <span className="val">{institution.student_count ?? 0}</span>
            <span className="lbl">Total Enrolled Students</span>
            <span className="sub">{institution.school_name || 'Institution'}</span>
          </div>
        </div>
      </section>

      {/* QUICK ACTIONS & WORKSPACE PANELS */}
      <div className="admin-grid-2">
        {/* Department Workspace Info Card */}
        <div className="admin-panel-card">
          <div className="admin-panel-header">
            <div className="title-wrap">
              <Building2 size={18} className="panel-icon" />
              <h3>Department Workspace</h3>
            </div>
            <span className="status-badge active">
              <CheckCircle2 size={12} /> Active Unit
            </span>
          </div>

          <div className="admin-panel-body">
            <div className="dept-detail-row">
              <span className="label">Department Name:</span>
              <span className="value font-bold">{department.name || 'General Administration'}</span>
            </div>
            <div className="dept-detail-row">
              <span className="label">Operational Type:</span>
              <span className="value">{department.category_display || 'Administrative / Operational'}</span>
            </div>
            <div className="dept-detail-row">
              <span className="label">Head of Department:</span>
              <span className="value">{department.head_of_department_name || 'Unassigned'}</span>
            </div>
            <div className="dept-detail-row">
              <span className="label">Employee ID:</span>
              <span className="value code">{profile.employee_id || 'N/A'}</span>
            </div>
            <div className="dept-detail-row">
              <span className="label">Work Email:</span>
              <span className="value">{profile.email || 'N/A'}</span>
            </div>
          </div>
        </div>

        {/* Administrative Quick Actions */}
        <div className="admin-panel-card">
          <div className="admin-panel-header">
            <div className="title-wrap">
              <Briefcase size={18} className="panel-icon" />
              <h3>Administrative Shortcuts</h3>
            </div>
          </div>

          <div className="admin-actions-grid">
            <Link to={PATHS.STAFF.PROFILE} className="action-tile">
              <div className="action-icon">
                <User size={20} />
              </div>
              <div className="action-info">
                <span className="title">My Staff Profile</span>
                <span className="desc">View employment record & credentials</span>
              </div>
              <ChevronRight size={16} className="arrow" />
            </Link>

            <Link to={PATHS.STAFF.HELP} className="action-tile">
              <div className="action-icon help">
                <HelpCircle size={20} />
              </div>
              <div className="action-info">
                <span className="title">Help Hub & FAQ</span>
                <span className="desc">Institutional policies & system guides</span>
              </div>
              <ChevronRight size={16} className="arrow" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
