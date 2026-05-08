import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { teacherGetAssignments } from '../../api/teacher/teacher'
import { PATHS } from '../../routes/paths'
import { Inbox } from 'lucide-react'
import './TeacherAssignments.css'

export default function TeacherAssignments() {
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
        <div className="header-left">
          <h1>Assignments</h1>
          <p className="subtitle">Classes ready for grading</p>
        </div>
        <div className="active-term-display">
          <span>{data?.term || 'Current Term'}</span>
          <strong>{data?.academic_year || ''}</strong>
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
                <h2>Subject Teacher Assignments</h2>
                <span className="count-pill">{data.subjects.length} Assignments</span>
              </div>
              <div className="assignment-grid">
                {data.subjects.map(s => (
                  <div key={s.id} className="assignment-item">
                    <div className="item-info">
                      <h3>{s.subject_name}</h3>
                      <p>{s.form_name} | {s.student_count} Students</p>
                    </div>
                    <button className="btn-premium-cyan" onClick={() => navigate(PATHS.TEACHER.GRADES(s.id))}>
                      Manage Grades
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {hasForms && (
            <section className="assignment-section">
               <div className="section-title-bar">
                <h2>Form Tutor Roles</h2>
                <span className="count-pill">{data.forms.length} Classes</span>
              </div>
              <div className="assignment-grid">
                {data.forms.map(f => (
                  <div key={f.id} className="assignment-item tutor">
                    <div className="item-info">
                      <h3>{f.form_name}</h3>
                      <p>{f.student_count} Students | Form Tutor</p>
                    </div>
                    <div className="item-actions">
                      <button className="btn-premium-cyan" onClick={() => navigate(PATHS.TEACHER.ATTENDANCE(f.id))}>Attendance</button>
                      <button className="btn-premium-cyan" onClick={() => navigate(PATHS.TEACHER.REMARKS(f.id))}>Remarks</button>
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

