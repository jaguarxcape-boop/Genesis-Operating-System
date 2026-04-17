import React, { useState, useEffect } from 'react'
import { useAuth } from '../hooks/useAuth'
import { getDashboard } from '../api/dashboard'
import { useNavigate } from 'react-router-dom'
import './StudentDashboard.css'

export default function StudentDashboard() {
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
    return (
      <div className="dashboard-error-outer">
        <div className="error-card">
          <h2>Oops! Connection Error</h2>
          <p>{error || "We couldn't retrieve your dashboard data right now."}</p>
          <button onClick={() => window.location.reload()} className="btn-retry">Try Again</button>
        </div>
      </div>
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
  } = data


  return (
    <div className="student-dashboard">
      {/* Hero Section */}
      <div className="dashboard-hero">
        <div className="hero-content">
          <div className="welcome-tag">Academic Excellence</div>
          <h1>Welcome back, {user?.full_name?.split(' ')[0] || 'Student'}!</h1>
          <p className="term-status">
            <span className="pulse-icon"></span>
            {active_term} of {active_year} is currently active
          </p>
        </div>
        <div className="hero-placement">
          <div className="placement-card">
            <div className="card-label">CURRENT PLACEMENT</div>
            <div className="form-name">{current_form}</div>
            <div className="class-level">{academic_level}</div>
            <div className="teacher-info">
              <div className="teacher-avatar">
                {form_teacher?.charAt(0) || 'T'}
              </div>
              <div className="teacher-text">
                <span className="label">Class Teacher</span>
                <span className="name">{form_teacher}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon subjects"></div>
          <div className="stat-info">
            <div className="stat-value">{subjects_completed} / {subjects_total}</div>
            <div className="stat-label">Subjects This Term</div>
            <div className="stat-subtext">Completed results</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon average"></div>
          <div className="stat-info">
            <div className="stat-value">{avg_grade !== undefined && avg_grade !== 0 ? avg_grade.toFixed(1) : '—'}</div>
            <div className="stat-label">Current Average</div>
            <div className="stat-subtext">Based on released scores</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon attendance"></div>
          <div className="stat-info">
            <div className="stat-value">{attendance_percentage !== undefined ? attendance_percentage.toFixed(0) + '%' : '—'}</div>
            <div className="stat-label">Attendance Rate</div>
            <div className="stat-subtext">Current term record</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon progress"></div>
          <div className="stat-info">
            <div className="stat-value">{work_in_progress_count || 0}</div>
            <div className="stat-label">Work in Progress</div>
            <div className="stat-subtext">Pending finalization</div>
          </div>
        </div>
      </div>

      {/* Lower Section */}
      <div className="dashboard-lower">
        <div className="snapshot-panel">
          <div className="panel-header">
            <h3>Current Term Snapshot</h3>
            <button className="text-btn">View Details</button>
          </div>
          <div className="snapshot-content">
            <div className="snapshot-item">
              <span className="label">Academic Year</span>
              <span className="value">{active_year}</span>
            </div>
            <div className="snapshot-item">
              <span className="label">Current Term</span>
              <span className="value">{active_term}</span>
            </div>
            <div className="snapshot-item">
              <span className="label">Status</span>
              <span className="value status-active">In Progress</span>
            </div>
            
            <div className="snapshot-actions">
              <button 
                className="btn-primary-full"
                onClick={() => navigate('/student/report-card/active')}
              >
                View Report Card
              </button>
            </div>
          </div>
        </div>

        <div className="teacher-note-panel">
          <div className="panel-header">
            <h3>Class Teacher's Note</h3>
          </div>
          <div className="note-card">
            <div className="quote-mark">"</div>
            <p className="note-text">
              {term_remark || "No narrative remarks have been recorded for this term yet. Once your class teacher submits a final term report, it will appear here."}
            </p>
            <div className="note-footer">
              — {form_teacher || 'Awaiting teacher assignment'}
            </div>
          </div>
        </div>
      </div>

      {recent_grades && recent_grades.length > 0 && (
        <section className="recent-grades-section">
          <div className="panel-header">
            <h3>Recent Grades</h3>
          </div>
          <div className="grades-table-wrapper">
            <table className="modern-table">
              <thead>
                <tr>
                  <th>SUBJECT</th>
                  <th>SCORE</th>
                  <th>TERM</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {recent_grades.map((grade, idx) => (
                  <tr key={idx}>
                    <td className="subject-cell">{grade.subject}</td>
                    <td className="score-cell"><span className="score-badge">{grade.score}</span></td>
                    <td>{grade.term}</td>
                    <td><span className={`status-pill ${grade.score >= 50 ? 'pass' : 'alert'}`}>{grade.score >= 50 ? 'Released' : 'Flagged'}</span></td>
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


