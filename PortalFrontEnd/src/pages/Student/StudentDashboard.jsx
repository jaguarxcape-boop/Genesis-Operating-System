import React, { useState, useEffect } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useTitle } from '../../hooks/useTitle'
import { getDashboard } from '../../api/common/dashboard'
import { useNavigate } from 'react-router-dom'
import { PATHS } from '../../routes/paths'
import { 
  BookOpen, 
  Calendar, 
  Clock, 
  ChevronRight,
  MessagesSquare,
  TrendingUp,
  UserCheck,
  Award,
  AlertCircle,
  TrendingDown,
  Minus,
  CreditCard
} from 'lucide-react'
import SessionInactive from '../Common/SessionInactive'
import './StudentDashboard.css'

export default function StudentDashboard() {
  useTitle('Student Portal')
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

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
      <div className="dashboard-loading-outer">
        <div className="modern-spinner"></div>
        <p>Syncing your academic records...</p>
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
      <main className="student-dashboard premium-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '70vh' }}>
        <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center', maxWidth: '460px', width: '100%', borderColor: isLifecycleClosed ? 'var(--border-glass)' : 'rgba(239, 68, 68, 0.3)' }}>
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
          <button className={isLifecycleClosed ? "btn-glass" : "btn-retry"} onClick={() => window.location.reload()}>
            {isLifecycleClosed ? 'Refresh Status' : 'Try Again'}
          </button>
        </div>
      </main>
    )
  }

  const {
    active_year,
    active_term,
    current_form,
    academic_level,
    form_teacher,
    avg_grade,
    attendance_percentage,
    subjects_completed,
    subjects_total,
    work_in_progress_count,
    recent_grades,
    term_remark,
    performance_trend,
    is_term_locked,
    attendance_summary,
    ledger_balance,
    session_status,
    term_active
  } = data

  const isArchived = session_status === 'TERM_INACTIVE';


  return (
    <div className={`student-dashboard premium-container ${isArchived ? 'is-archived' : ''}`}>
      {isArchived && (
        <div className="archive-banner animate-slide-down">
          <div className="banner-content-premium">
            <Clock size={16} />
            <span>Institutional Archive View: No active term detected. You are viewing historical records.</span>
          </div>
        </div>
      )}
      {/* Hero Section - Re-engineered for Visual Impact */}
      <div className="dashboard-hero-premium glass-panel">
        <div className="hero-shimmer"></div>
        <div className="hero-content">
          <div className="welcome-tag-premium">
            <Award size={14} />
            <span>Academic Excellence Portfolio</span>
          </div>
          <h1>Welcome back, <span className="text-gradient">{user?.full_name?.split(' ')[0] || 'Student'}</span>!</h1>
          <p className="term-status-premium">
            <span className={`pulse-dot ${is_term_locked ? 'locked' : ''}`}></span>
            {active_term} | Academic Session {active_year}
          </p>
          
          <div className="hero-actions">
            <button className="btn-glass" onClick={() => navigate(PATHS.STUDENT.PROFILE)}>
              View Profile Detail
            </button>
          </div>
        </div>
        
        <div className="hero-placement-premium">
          <div className="placement-card-premium glass-panel">
            <div className="placement-decoration"></div>
            <div className="card-label-premium">CURRENT PLACEMENT</div>
            <div className="form-name-premium">{current_form}</div>
            <div className="class-level-premium">{academic_level}</div>
            
            <div className="form-teacher-box">
              <div className="teacher-avatar-premium">
                {form_teacher?.avatar ? (
                  <img src={form_teacher.avatar} alt={form_teacher.name} className="teacher-img-mini" />
                ) : (
                  form_teacher?.name?.charAt(0) || 'T'
                )}
              </div>
              <div className="teacher-meta">
                <span className="meta-label">Class Teacher</span>
                <span className="meta-name">{form_teacher?.name || 'Not Assigned'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Stats Grid - Unified Glass Design */}
      <div className="stats-grid-premium">
        <div className="stat-card-premium glass-panel clickable" onClick={() => navigate(PATHS.STUDENT.SUBJECTS)}>
          <div className="stat-icon-wrapper subjects">
            <BookOpen size={24} />
          </div>
          <div className="stat-content">
            <div className="stat-value">{subjects_completed || 0} / {subjects_total || 0}</div>
            <div className="stat-label">Academic Subjects</div>
            <div className="stat-progress-bar">
               <div 
                 className="progress-fill" 
                 style={{ width: `${subjects_total > 0 ? (subjects_completed / subjects_total) * 100 : 0}%` }}
               ></div>
            </div>
          </div>
        </div>
        
        <div className="stat-card-premium glass-panel clickable" onClick={() => navigate(PATHS.STUDENT.GRADES)}>
          <div className="stat-icon-wrapper average">
            <TrendingUp size={24} />
          </div>
          <div className="stat-content">
            <div className="stat-value">{(avg_grade !== null && avg_grade !== undefined) ? avg_grade.toFixed(1) : '—'}</div>
            <div className="stat-label">Current Average</div>
            {performance_trend !== null && performance_trend !== undefined ? (
              <div className={`stat-trend ${performance_trend >= 0 ? 'positive' : 'negative'}`}>
                {performance_trend >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                <span>{Math.abs(performance_trend).toFixed(1)}% vs last term</span>
              </div>
            ) : (
              <div className="stat-trend neutral">
                <Minus size={12} />
                <span>Stable vs last term</span>
              </div>
            )}
          </div>
        </div>
        
        <div className="stat-card-premium glass-panel clickable" onClick={() => navigate(PATHS.STUDENT.ATTENDANCE)}>
          <div className="stat-icon-wrapper attendance">
            <UserCheck size={24} />
          </div>
          <div className="stat-content">
            <div className="stat-value">{attendance_percentage !== undefined ? attendance_percentage.toFixed(0) + '%' : '—'}</div>
            <div className="stat-label">Attendance Rate</div>
            <div className="stat-subtext">{attendance_summary?.present || 0} Days Present</div>
          </div>
        </div>
        
        <div className="stat-card-premium glass-panel clickable" onClick={() => navigate(PATHS.STUDENT.FINANCE)}>
          <div className="stat-icon-wrapper finance">
            <CreditCard size={24} />
          </div>
          <div className="stat-content">
            <div className={`stat-value ${ledger_balance < 0 ? 'u-text-danger' : 'u-text-success'}`}>
              GH₵ {Math.abs(ledger_balance || 0).toFixed(2)}
            </div>
            <div className="stat-label">{ledger_balance < 0 ? 'Pending Debt' : 'Account Credit'}</div>
            <div className="stat-subtext">Click to Settlement Hub</div>
          </div>
        </div>
      </div>

      {/* Dashboard Lower Domain */}
      <div className="dashboard-lower-grid">
        <section className="snapshot-section glass-panel">
          <div className="panel-header-premium">
            <div className="header-title">
              <Calendar size={18} className="icon-gold" />
              <h3>Term Logistics</h3>
            </div>
          </div>
          <div className="snapshot-body">
            <div className="logistics-item">
              <span className="l-label">Term Status</span>
              <span className={`status-badge-premium ${is_term_locked ? 'locked' : 'active'}`}>
                {is_term_locked ? 'Term Finalized' : 'Active Session'}
              </span>
            </div>
            <div className="logistics-item">
              <span className="l-label">Current Form</span>
              <span className="l-value">{current_form}</span>
            </div>
            <div className="logistics-item">
              <span className="l-label">Academic Category</span>
              <span className="l-value">{academic_level}</span>
            </div>
            
            <button 
              className={`btn-premium-action ${isArchived ? 'disabled' : ''}`}
              onClick={() => !isArchived && navigate(PATHS.STUDENT.REPORT_CARD_ACTIVE)}
              disabled={isArchived}
            >
              <span>{isArchived ? 'Terminal Locked' : 'Access Assessment Terminal'}</span>
              <ChevronRight size={16} />
            </button>
          </div>
        </section>

        <section className="teacher-note-section glass-panel">
          <div className="panel-header-premium">
            <div className="header-title">
              <MessagesSquare size={18} className="icon-cyan" />
              <h3>Teacher's Narrative</h3>
            </div>
          </div>
          <div className="note-card-premium">
            <div className="quote-icon">"</div>
            <p className="note-body-text">
              {term_remark || "Official terminal remarks are currently pending final verification by your Class Teacher. Please check back during the examination finalization period."}
            </p>
            <div className="note-attribution">
              <div className="attribution-line"></div>
              <span>{form_teacher?.name || 'Class Teacher'}</span>
            </div>
          </div>
        </section>
      </div>

      {recent_grades && recent_grades.length > 0 && (
        <section className="recent-activity-section glass-panel">
          <div className="panel-header-premium">
            <div className="header-title">
              <TrendingUp size={18} className="icon-green" />
              <h3>Snapshot of Performance</h3>
            </div>
          </div>
          <div className="activity-table-container">
            <table className="premium-table">
              <thead>
                <tr>
                  <th>Subject Module</th>
                  <th>Released Score</th>
                  <th>Term Reference</th>
                  <th>Status Verification</th>
                </tr>
              </thead>
              <tbody>
                {recent_grades.map((grade, idx) => (
                  <tr key={idx}>
                    <td className="subject-name-cell">{grade.subject}</td>
                    <td className="score-cell">
                      <div className="score-viz">
                        <span className="score-text">{grade.score}</span>
                        <div className="score-bar-mini">
                          <div className="score-bar-fill" style={{ width: `${grade.score}%` }}></div>
                        </div>
                      </div>
                    </td>
                    <td className="term-cell">{grade.term}</td>
                    <td>
                      <span className={`verif-badge ${grade.score >= 50 ? 'verified' : (is_term_locked ? 'locked' : 'pending')}`}>
                        {grade.score >= 50 ? 'Released' : (is_term_locked ? 'Verified' : 'Pending')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}



