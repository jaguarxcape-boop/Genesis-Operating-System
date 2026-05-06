import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useTitle } from '../../hooks/useTitle'
import { getDashboard } from '../../api/common/dashboard'
import { PATHS } from '../../routes/paths'
import SessionInactive from '../Common/SessionInactive'
import './TeacherDashboard.css'

export default function TeacherDashboard() {
  useTitle('Teacher Portal')
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [openDropdowns, setOpenDropdowns] = useState({})
  const navigate = useNavigate()

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        setLoading(true)
        const response = await getDashboard()
        setData(response)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    fetchDashboard()
  }, [])

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner"></div>
        <p>Loading teacher dashboard...</p>
      </div>
    )
  }

  if (error || !data) {
    const errorMessage = error || "We couldn't retrieve your dashboard data right now.";
    
    // Lifecycle Closed State (Term Sealed or Year Inactive)
    const isLifecycleClosed = errorMessage.toLowerCase().includes('term') || 
                              errorMessage.toLowerCase().includes('year is inactive') || 
                              errorMessage.toLowerCase().includes('restricted');

    return (
      <main className="teacher-dashboard" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '70vh' }}>
        <div className="glass-card" style={{ padding: '3rem', textAlign: 'center', maxWidth: '460px', width: '100%', borderColor: isLifecycleClosed ? 'var(--border-glass)' : 'rgba(239, 68, 68, 0.3)' }}>
          <div style={{ 
            margin: '0 auto 1.5rem', 
            width: '72px', 
            height: '72px', 
            borderRadius: '50%', 
            background: isLifecycleClosed ? 'rgba(56, 189, 248, 0.1)' : 'rgba(239, 68, 68, 0.1)', 
            color: isLifecycleClosed ? 'var(--primary-accent)' : 'var(--color-danger)', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            fontSize: '2rem' 
          }}>
            {isLifecycleClosed ? '⏳' : '⚠️'}
          </div>
          <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem', color: 'var(--color-text-primary)', fontWeight: '700' }}>
            {isLifecycleClosed ? 'Session Transition' : 'System Error'}
          </h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: '2rem', lineHeight: '1.6' }}>
            {isLifecycleClosed 
              ? "The academic session is currently sealed for term-end processing. Your dashboard will automatically unlock once administration initializes the next cycle." 
              : errorMessage}
          </p>
          <button className={isLifecycleClosed ? "btn-premium-cyan" : "btn-premium-secondary"} onClick={() => window.location.reload()}>
            {isLifecycleClosed ? 'Refresh Status' : 'Retry Connection'}
          </button>
        </div>
      </main>
    )
  }

  if (!data) {
    return (
      <div className="empty-state">
        <h2>No dashboard data available</h2>
        <p>Contact administrator if this persists.</p>
      </div>
    )
  }

  const { 
    active_year, 
    active_term, 
    form_tutor_assignments = [],
    subject_assignments = [],
    session_status,
    term_active
  } = data

  const isArchived = session_status === 'TERM_INACTIVE';

  // Aggregate stats for hero section
  // Aggregate stats for hero section from backend metadata
  const totalClasses = data.classes_count || 0
  const totalStudents = data.students_count || 0
  const totalPendingMarks = data.pending_corrections || 0
  const attendancePending = data.attendance_pending_count > 0 || form_tutor_assignments.some(fa => (fa.active_students > 0 && !fa.today_attendance_marked))

  // Toggle dropdown
  const toggleDropdown = (id) => {
    setOpenDropdowns(prev => ({ ...prev, [id]: !prev[id] }))
  }

  // Progress Bar Component
  const ProgressBar = ({ finalized, draft, pending, total }) => {
    const completion = total > 0 ? (finalized / total * 100) : 0
    return (
      <div className="progress-container">
        <div className="progress-bar">
          <div 
            className="progress-fill" 
            style={{ width: `${completion}%` }}
            role="progressbar"
            aria-valuenow={Math.round(completion)}
            aria-valuemin="0"
            aria-valuemax="100"
          ></div>
        </div>
        <div className="progress-labels">
          <span>{finalized}/{total} Finalized</span>
          <span>{Math.round(completion)}%</span>
        </div>
      </div>
    )
  }

  return (
    <main className={`teacher-dashboard ${isArchived ? 'is-archived' : ''}`}>
      {isArchived && (
        <div className="archive-banner animate-slide-down">
          <div className="banner-content">
            <Clock size={16} />
            <span>Archive Mode: Viewing historical records for the previous term. Grade modifications are disabled.</span>
          </div>
        </div>
      )}
      {/* Hero Header */}
      <header className="hero-header">
        <div className="hero-content">
          <div className="hero-text">
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <h1 className="hero-title" style={{ margin: 0, marginBottom: user?.teacher_profile?.is_hod ? 'var(--spacing-sm)' : 0 }}>
                Welcome Back, {user?.full_name || 'Teacher'}
              </h1>
              {user?.teacher_profile?.is_hod && <span className="hod-tag">HOD</span>}
            </div>
            <p className="hero-subtitle">
              Active Term: <strong>{active_term} ({active_year})</strong>
            </p>
            <div className="hero-actions">
              <button className="btn-premium-secondary" style={{ padding: '8px 16px', borderRadius: '10px' }} onClick={() => navigate(PATHS.TEACHER.AUDIT_LOG)}>
                📋 View Activity Log
              </button>
            </div>
          </div>
          <div className="hero-stats">
            <div className="stat-card">
              <div className="stat-icon students">👥</div>
              <div>
                <div className="stat-number">{totalStudents}</div>
                <div className="stat-label">Active Students</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon classes">🏫</div>
              <div>
                <div className="stat-number">{totalClasses}</div>
                <div className="stat-label">Classes</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon pending">⏳</div>
              <div>
                <div className="stat-number">{totalPendingMarks}</div>
                <div className="stat-label">Pending Marks</div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Prominent Class Teacher Banner */}
      {totalClasses >1 && (
        <div className="class-teacher-banner">
          <div className="banner-content">
            <span className="banner-icon">👑</span>
            <div className="banner-text">
              <h3>CLASS TEACHER</h3>
            
              <p>{totalClasses} class{totalClasses > 1 ? 'es' : ''} this term</p>
            </div>
            <button 
              className="btn-premium-cyan"
              onClick={() => navigate(PATHS.TEACHER.CLASS_OVERVIEW(form_tutor_assignments[0]?.id))}
            >
              Open First Class →
            </button>
          </div>
        </div>
      )}

      {/* Class Teacher Responsibilities */}
      <section className="responsibility-section">

        <div className="section-header glass">
          <div className="title-group">
            <h2>Class Teacher Responsibilities</h2>
            <p className="section-description">
              {totalClasses > 0 && (
                <h5>
                  You are the class teacher for {
                    form_tutor_assignments.length === 1 
                      ? <span className="highlight-text">{form_tutor_assignments[0].name} </span>
                      : form_tutor_assignments.slice(0, -1).map(fa => fa.name).join(', ') + 
                        (form_tutor_assignments.length > 2 ? ', and ' : ' and ') + 
                        form_tutor_assignments[form_tutor_assignments.length - 1].name
                  }
                </h5>
              )}
              You are class teacher for {totalClasses} class{totalClasses !== 1 ? 'es' : ''} this term.
            </p>
          </div>
          <div className="badge-group">
            <span className="badge warning">{totalPendingMarks} pending marks</span>
            <span className={`badge ${attendancePending ? 'warning' : 'success'}`}>
              {attendancePending ? 'Attendance pending' : "Attendance current"}
            </span>
          </div>
        </div>

        <div className="responsibility-grid">
          {form_tutor_assignments.map((fa, index) => {
            const totalMarks = (fa.marks_stats?.finalized || 0) + (fa.marks_stats?.draft || 0) + (fa.marks_stats?.pending || 0)
            return (
              <article key={fa.id} className="responsibility-card glass-card" style={{ animationDelay: `${index * 0.1}s` }}>
                {/* Card Header */}
                <div className="card-header">
                  <div className="class-identity">
                    <h3>{fa.name}</h3>
                    <p>{fa.department} • {active_term} ({active_year})</p>
                  </div>
                  <span className="role-badge">Class Teacher</span>
                </div>

                {/* Metrics */}
                <div className="metrics-grid">
                  <div className="metric-item">
                    <svg className="metric-icon" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
                    </svg>
                    <span className="metric-label">Active Students</span>
                    <span className="metric-value">{fa.active_students || 0}</span>
                  </div>
                  <div className="metric-item">
                    <svg className="metric-icon" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 14H4V8l8 5 8-5v10zm-8-7L4 6v2l8 5 8-5V6l-8 5z"/>
                    </svg>
                    <span className="metric-label">Subjects</span>
                    <span className="metric-value">{fa.subjects_this_term || 0}</span>
                  </div>
                  <div className="metric-item success">
                    <span className="metric-label">Finalized</span>
                    <span className="metric-value">{fa.marks_stats?.finalized || 0}</span>
                  </div>
                  <div className="metric-item warning">
                    <span className="metric-label">Draft</span>
                    <span className="metric-value">{fa.marks_stats?.draft || 0}</span>
                  </div>
                  <div className="metric-item danger">
                    <span className="metric-label">Pending</span>
                    <span className="metric-value">{fa.marks_stats?.pending || 0}</span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="progress-section">
                  <label>Marks Completion</label>
                  <ProgressBar 
                    finalized={fa.marks_stats?.finalized || 0}
                    draft={fa.marks_stats?.draft || 0}
                    pending={fa.marks_stats?.pending || 0}
                    total={totalMarks}
                  />
                </div>

                {/* Attendance & Footer */}
                <div className="card-footer">
                  <div className="attendance-box">
                    <div>
                      <label>Today's Attendance</label>
                      {fa.active_students === 0 ? (
                        <p className="muted">No active students</p>
                      ) : fa.today_attendance_marked ? (
                        <p className="success-text">✅ Marked today</p>
                      ) : (
                        <p className="warning-text">⚠️ Mark today</p>
                      )}
                    </div>
                    <span className={`attendance-badge ${fa.today_attendance_marked || fa.active_students === 0 ? 'success' : 'warning'}`}>
                      {fa.today_attendance_marked || fa.active_students === 0 ? 'OK' : 'PENDING'}
                    </span>
                  </div>
                  <div className="card-actions">
                    <div className="quick-actions">
                      <button 
                        className="quick-toggle" 
                        onClick={() => toggleDropdown(fa.id)}
                        aria-expanded={openDropdowns[fa.id]}
                      >
                        Actions <span className={`arrow ${openDropdowns[fa.id] ? 'up' : ''}`}>▼</span>
                      </button>
                      {openDropdowns[fa.id] && (
                        <div className="dropdown-menu">
                          <button onClick={() => !isArchived && navigate(PATHS.TEACHER.ATTENDANCE(fa.id))} disabled={isArchived}>Take Attendance</button>
                          <button onClick={() => !isArchived && navigate(PATHS.TEACHER.REMARKS(fa.id))} disabled={isArchived}>Student Remarks</button>
                          <button onClick={() => navigate(PATHS.TEACHER.GRADES_FORM(fa.id))}>View All Marks</button>
                        </div>
                      )}
                    </div>
                    <button className="btn-premium-cyan" onClick={() => navigate(PATHS.TEACHER.CLASS_OVERVIEW(fa.id))}>
                      Open Class
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      {/* Subject Assignments */}
      {subject_assignments.length > 0 && (
        <section className="subject-section">
          <div className="section-header glass">
            <div>
              <h2>Subject Teaching Assignments</h2>
              <p>Grade entry for your subjects this term</p>
            </div>
          </div>
          <div className="subject-grid">
            {subject_assignments.map((sa, index) => (
              <div key={sa.id} className="subject-card glass-card" style={{ animationDelay: `${0.2 + index * 0.05}s` }}>
                <div className="subject-header">
                  <h4>{sa.subject}</h4>
                  <span className="subject-form">{sa.form}</span>
                </div>
                <div className="subject-actions">
                  <button className={`btn-premium-cyan ${isArchived ? 'disabled' : ''}`} onClick={() => !isArchived && navigate(PATHS.TEACHER.GRADES(sa.id))} disabled={isArchived}>
                    {isArchived ? 'Record Locked' : 'Enter Marks →'}
                  </button>
                  <button className="btn-analytics-icon" title="View Analytics" onClick={() => navigate(PATHS.TEACHER.ANALYTICS(sa.id))}>
                    📊
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  )
}


