import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { teacherGetAssignments } from '../../api/staff/teacher'
import { PATHS } from '../../routes/paths'
import { Inbox } from 'lucide-react'
import './StaffAssignments.css'

export default function StaffAssignments() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    const fetchAssignments = async () => {
      try {
        setLoading(true)
        const response = await teacherGetAssignments()
        setData(response)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    fetchAssignments()
  }, [])

  if (loading) return (
    <div className="loading-screen">
      <div className="spinner"></div>
      <p>Loading assignments...</p>
    </div>
  )

  if (error) return (
    <div className="error-screen">
      <h2>Error loading assignments</h2>
      <p>{error}</p>
      <button className="btn-primary" onClick={() => window.location.reload()}>Retry</button>
    </div>
  )

  const hasSubjects = data?.subjects && data.subjects.length > 0
  const hasForms = data?.forms && data.forms.length > 0

  return (
    <div className="teacher-assignments">
      <header className="assignments-header">
        <div className="header-right">
          <div className="temporal-badge-premium">
            <span className="term-text">{data?.term || 'Current Term'} </span>
            <span className="year-text">{data?.academic_year || ''}</span>
          </div>
        </div>
      </header>

      {!hasSubjects && !hasForms ? (
        <div className="empty-state-card glass-panel">
          <div className="empty-state-content">
            <div className="empty-icon-glow">
              <Inbox size={48} className="empty-icon-premium" />
            </div>
            <h2>No Active Assignments Found</h2>
            <p>You haven't been assigned any subjects or form tutor roles for the current term yet.</p>
            <p className="helper-text">Contact the school administration for updates.</p>
            <button className="btn-premium-cyan" onClick={() => navigate(PATHS.COMMON.DASHBOARD)}>Return to Dashboard</button>
          </div>
        </div>
      ) : (
        <div className="assignments-container">
          {hasSubjects && (
            <section className="assignment-section">
              <div className="section-title-bar">
                <span className="count-pill">{data.subjects.length} Assignment{data.subjects.length !== 1 ? 's' : ''}</span>
              </div>
              <div className="assignment-grid">
                {data.subjects.map(s => (
                  <div key={s.id} className="assignment-item">
                    <div className="item-info">
                      <h3>{s.subject_name}</h3>
                      <p>{s.form_name} | {s.student_count} Student{s.student_count !== 1 ? 's' : ''}</p>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button className="btn-premium-cyan" onClick={() => navigate(PATHS.STAFF.GRADES(s.id))}>
                        Manage Grades
                      </button>
                      <button
                        className="btn-premium-cyan"
                        style={{ background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.15), rgba(168, 85, 247, 0.15))', border: '1px solid rgba(99, 102, 241, 0.3)', color: 'var(--color-text-primary)' }}
                        onClick={() => navigate(`${PATHS.STAFF.GRADES(s.id)}?tab=daily`)}
                      >
                        ⚡ Daily Tests
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {hasForms && (
            <section className="assignment-section">
              <div className="section-title-bar">
                <h2>Form Tutor Roles</h2>
                <span className="count-pill">{data.forms.length} Class{data.forms.length !== 1 ? 'es' : ''}</span>
              </div>
              <div className="assignment-grid">
                {data.forms.map(f => (
                  <div key={f.id} className="assignment-item tutor">
                    <div className="item-info">
                      <h3>{f.form_name}</h3>
                      <p>{f.student_count} Student{f.student_count !== 1 ? 's' : ''} | Form Tutor</p>
                    </div>
                    <div className="item-actions">
                      <button className="btn-premium-cyan" onClick={() => navigate(PATHS.STAFF.ATTENDANCE(f.id))}>Attendance</button>
                      <button className="btn-premium-cyan" onClick={() => navigate(PATHS.STAFF.REMARKS(f.id))}>Remarks</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

