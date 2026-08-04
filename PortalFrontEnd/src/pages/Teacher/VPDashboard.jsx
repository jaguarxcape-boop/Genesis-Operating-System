import React, { useEffect, useState } from 'react'
import { useTitle } from '../../hooks/useTitle'
import { Link } from 'react-router-dom'
import { apiGet } from '../../api/auth/client'
import { PATHS } from '../../routes/paths'
import { useAuthStore } from '../../store/authStore'
import './VPDashboard.css'

export default function VPDashboard() {
  useTitle('Vice Principal Dashboard')
  const { user, hasPermission } = useAuthStore()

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
        <p>Loading oversight dashboard...</p>
      </div>
    )
  }

  if (error || !data) {
    return (
      <main className="vp-dashboard vp-error-state">
        <div className="glass-card vp-error-card">
          <h2>Unable to load Oversight Center</h2>
          <p className="vp-error-detail">{error || 'No data received.'}</p>
        </div>
      </main>
    )
  }

  const institution = data.institution_summary || {}
  const departmentOverview = data.department_overview || []
  const gradingHealth = data.grading_health || {}
  const staffOverview = data.staff_overview || {}
  const attendanceSummary = data.attendance_summary || {}
  const unassignedTeachers = data.unassigned_teachers || []

  const completionPct = gradingHealth.completion_pct ?? 0
  const completionTone =
    completionPct >= 75 ? 'success' : completionPct >= 40 ? 'warning' : 'danger'
  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser
  const hasPerm = (key) => isSuperOrAdmin || hasPermission(key)

  const admissionLinks = [
    (hasPerm('accounts.manage_users_roles') || hasPerm('students.manage_student_records')) && {
      label: 'Pending approvals',
      to: `${PATHS.STAFF.VP_ADMISSIONS}?tab=approvals`,
      count: data.pending_approvals ?? null
    },
    hasPerm('students.manage_student_records') && {
      label: 'Students',
      to: `${PATHS.STAFF.VP_ADMISSIONS}?tab=students`,
      count: institution.students ?? 0
    },
    hasPerm('staff.manage_staff_records') && {
      label: 'Teachers',
      to: `${PATHS.STAFF.VP_ADMISSIONS}?tab=staff`,
      count: institution.teachers ?? 0
    },
    (hasPerm('academics.manage_curriculum') || hasPerm('academics.manage_academic_calendar')) && {
      label: 'Grading monitor',
      to: PATHS.STAFF.VP_GRADING,
      count: gradingHealth.complete ?? 0
    },
    (hasPerm('academics.manage_curriculum') || hasPerm('academics.manage_academic_calendar')) && {
      label: 'Assignment deficits',
      to: PATHS.STAFF.VP_ASSIGNMENT_DEFICITS,
      count: data?.assignment_deficits_summary?.deficit ?? null
    }
  ].filter(Boolean)

  return (
    <main className="vp-dashboard">
      <section className="vp-hero">
        <div className="vp-hero-left">
          <h1 className="vp-title">Oversight Center</h1>
          <div className="vp-subtitle">
            Institution-wide visibility • {data.active_year} • {data.active_term}
          </div>
        </div>
        <div className="vp-hero-right">
          <Link to={PATHS.STAFF.VP_ADMISSIONS} className="vp-cta-link">
            Admissions Hub
          </Link>
          {admissionLinks.length > 0 && (
            <div className="vp-live-actions" aria-label="Live admissions actions">
              {admissionLinks.map((item) => (
                <Link key={item.to} to={item.to} className="vp-live-action">
                  <span>{item.label}</span>
                  {item.count !== null && <b>{item.count}</b>}
                </Link>
              ))}
            </div>
          )}
          <div className={`vp-pill ${completionTone}`}>
            Grading Completion: <b>{completionPct}%</b>
          </div>
          <div className="vp-meta">Generated: {data.generated_at ? new Date(data.generated_at).toLocaleString() : '—'}</div>
        </div>
      </section>

      <section className="vp-grid vp-kpis">
        <div className="glass-card vp-kpi-card">
          <div className="vp-kpi-label">Departments</div>
          <div className="vp-kpi-value">{institution.departments ?? 0}</div>
        </div>
        {hasPerm('staff.manage_staff_records') ? (
          <Link to={`${PATHS.STAFF.VP_ADMISSIONS}?tab=staff`} className="glass-card vp-kpi-card vp-clickable-card">
            <div className="vp-kpi-label">Teachers</div>
            <div className="vp-kpi-value">{institution.teachers ?? 0}</div>
            <div className="vp-card-action">Open staff admissions</div>
          </Link>
        ) : (
          <div className="glass-card vp-kpi-card">
            <div className="vp-kpi-label">Teachers</div>
            <div className="vp-kpi-value">{institution.teachers ?? 0}</div>
          </div>
        )}
        {hasPerm('students.manage_student_records') ? (
          <Link to={`${PATHS.STAFF.VP_ADMISSIONS}?tab=students`} className="glass-card vp-kpi-card vp-clickable-card">
            <div className="vp-kpi-label">Students</div>
            <div className="vp-kpi-value">{institution.students ?? 0}</div>
            <div className="vp-card-action">Open student admissions</div>
          </Link>
        ) : (
          <div className="glass-card vp-kpi-card">
            <div className="vp-kpi-label">Students</div>
            <div className="vp-kpi-value">{institution.students ?? 0}</div>
          </div>
        )}
        <div className="glass-card vp-kpi-card">
          <div className="vp-kpi-label">Forms</div>
          <div className="vp-kpi-value">{institution.forms ?? 0}</div>
        </div>
      </section>

      <section className="vp-grid vp-columns">
        <div className="glass-card vp-section">
          <div className="vp-section-header">
            <h2>Department Overview</h2>
            <div className="vp-section-note">HOD • Teachers • Students • Progress</div>
          </div>

          <div className="vp-dept-list">
            {departmentOverview.length === 0 ? (
              <div className="vp-empty">No department data available.</div>
            ) : (
              departmentOverview.map((d) => (
                <div key={d.department_id} className="vp-dept-card">
                  <div className="vp-dept-top">
                    <div className="vp-dept-name">{d.department_name}</div>
                    <div className="vp-dept-hod">HOD: {d.hod_name || 'N/A'}</div>
                  </div>

                  <div className="vp-dept-stats">
                    <div className="vp-small-stat">
                      <span className="vp-small-label">Teachers</span>
                      <b>{d.teacher_count ?? 0}</b>
                    </div>
                    <div className="vp-small-stat">
                      <span className="vp-small-label">Students</span>
                      <b>{d.student_count ?? 0}</b>
                    </div>
                    <div className="vp-small-stat">
                      <span className="vp-small-label">Forms</span>
                      <b>{d.forms_count ?? 0}</b>
                    </div>
                  </div>

                  <div className="vp-progress">
                    <div className="vp-progress-row">
                      <span className="vp-progress-label">Completion</span>
                      <span className="vp-progress-value">{d.grading_progress?.completion_pct ?? 0}%</span>
                    </div>
                    <div className="vp-progress-bar">
                      <div
                        className="vp-progress-fill"
                        style={{ width: `${d.grading_progress?.completion_pct ?? 0}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="vp-right-col">
          <div className="glass-card vp-section">
            <div className="vp-section-header">
              <h2>Grading Health</h2>
              {(hasPerm('academics.manage_curriculum') || hasPerm('academics.manage_academic_calendar')) && (
                <Link to={PATHS.STAFF.VP_GRADING} className="vp-section-link">
                  Open monitor
                </Link>
              )}
            </div>

            <div className="vp-metric-row">
              <span>Total</span>
              <b>{gradingHealth.total ?? 0}</b>
            </div>
            <div className="vp-metric-row">
              <span>Complete</span>
              <b>{gradingHealth.complete ?? 0}</b>
            </div>
            <div className="vp-metric-row">
              <span>In Progress</span>
              <b>{gradingHealth.in_progress ?? 0}</b>
            </div>
            <div className="vp-metric-row">
              <span>Empty</span>
              <b>{gradingHealth.empty ?? 0}</b>
            </div>

            <div className="vp-progress vp-progress-lg">
              <div className="vp-progress-row">
                <span className="vp-progress-label">Completion</span>
                <span className="vp-progress-value">{completionPct}%</span>
              </div>
              <div className="vp-progress-bar">
                <div className={`vp-progress-fill ${completionTone}`} style={{ width: `${completionPct}%` }} />
              </div>
            </div>
          </div>

          <div className="glass-card vp-section">
            <div className="vp-section-header">
              <h2>Staff Monitoring</h2>
              {hasPerm('staff.manage_staff_records') && (
                <Link to={`${PATHS.STAFF.VP_ADMISSIONS}?tab=staff`} className="vp-section-link">
                  Manage staff
                </Link>
              )}
            </div>

            <div className="vp-metric-row">
              <span>Active</span>
              <b>{staffOverview.active ?? 0}</b>
            </div>
            <div className="vp-metric-row">
              <span>On Leave</span>
              <b>{staffOverview.on_leave ?? 0}</b>
            </div>
            <div className="vp-metric-row">
              <span>Resigned</span>
              <b>{staffOverview.resigned ?? 0}</b>
            </div>

            <div className="vp-divider" />

            <div className="vp-subsection-title">Unassigned teachers</div>
            {unassignedTeachers.length === 0 ? (
              <div className="vp-empty">All teachers are assigned.</div>
            ) : (
              <div className="vp-unassigned-list">
                {unassignedTeachers.map((t) => (
                  <div key={t.id} className="vp-unassigned-item">
                    <div className="vp-unassigned-name">{t.name}</div>
                    <div className="vp-unassigned-dept">{t.department}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-card vp-section">
            <div className="vp-section-header">
              <h2>Attendance Command</h2>
            </div>

            <div className="vp-metric-row">
              <span>Today</span>
              <b>{attendanceSummary.today || '—'}</b>
            </div>
            <div className="vp-metric-row">
              <span>Submitted</span>
              <b>{attendanceSummary.submitted ?? 0}</b>
            </div>
            <div className="vp-metric-row">
              <span>Pending</span>
              <b>{attendanceSummary.pending ?? 0}</b>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
