import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useTitle } from '../../hooks/useTitle'
import { getDashboard } from '../../api/common/dashboard'
import { PATHS } from '../../routes/paths'
import SessionInactive from '../Common/SessionInactive'
import { ChevronRight } from 'lucide-react'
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
      <main className="teacher-dashboard error-state-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '70vh' }}>
        <div className="glass-card error-card-premium" style={{ borderColor: isLifecycleClosed ? 'var(--border-glass)' : 'rgba(239, 68, 68, 0.3)' }}>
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

  const isClassTeacher = form_tutor_assignments && form_tutor_assignments.length > 0
  const totalClasses = form_tutor_assignments.length
  
  const totalPendingMarks = form_tutor_assignments.reduce((sum, fa) => {
    return sum + (fa.marks_stats?.pending || 0)
  }, 0)

  const attendancePending = form_tutor_assignments.some(fa => !fa.today_attendance_marked && fa.active_students > 0)

  const isArchived = session_status === 'archived' || session_status === 'TERM_INACTIVE' || !term_active

  const totalStudents = data.students_count || 0

  const toggleDropdown = (id) => {
    setOpenDropdowns(prev => ({
      ...prev,
      [id]: !prev[id]
    }))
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
      <header className="hero-header" style={{ backgroundImage: `url('/assets/teacher-hero-bg.jpg')` }}>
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

      {/* Class Teacher Hub - Re-imagined Compact UI */}
      {isClassTeacher && (
        <section className="class-hub-section">
          <div className="section-tag-premium">Class Management Hub</div>
          
          <div className="class-hub-list">
            {form_tutor_assignments.map((fa, index) => {
              const totalMarks = (fa.marks_stats?.finalized || 0) + (fa.marks_stats?.draft || 0) + (fa.marks_stats?.pending || 0);
              const progress = totalMarks > 0 ? Math.round(((fa.marks_stats?.finalized || 0) / totalMarks) * 100) : 0;

              return (
                <div key={fa.id} className="class-row-premium glass-card" style={{ animationDelay: `${index * 0.1}s` }}>
                  <div className="row-main">
                    <div className="class-info">
                      <h3>{fa.name}</h3>
                      <div className="class-meta-pills">
                        <span className="meta-pill">{fa.active_students || 0} Students</span>
                        <span className={`meta-pill ${fa.marks_stats?.pending > 0 ? 'warning' : 'success'}`}>
                          {fa.marks_stats?.pending || 0} Pending Marks
                        </span>
                        {!fa.today_attendance_marked && fa.active_students > 0 && (
                          <span className="meta-pill danger">Attendance Pending</span>
                        )}
                      </div>
                    </div>
                    
                    <div className="row-actions">
                      <div className="progress-mini">
                        <div className="progress-bar-inner" style={{ width: `${progress}%` }}></div>
                        <span>{progress}%</span>
                      </div>
                      <button 
                        className="btn-manage-class"
                        onClick={() => navigate(PATHS.TEACHER.CLASS_OVERVIEW(fa.id))}
                      >
                        Manage <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Subject Assignments */}
      {subject_assignments.length > 0 && (
        <section className="subject-section">
          <div className="section-tag-premium">Subjects Assigned</div>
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


