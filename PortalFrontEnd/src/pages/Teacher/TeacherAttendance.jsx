import React, { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { teacherGetClassStudents, teacherSubmitAttendance } from '../../api/teacher/teacher'
import { usePremiumNotification } from '../../context/PremiumNotificationProvider'
import './TeacherAttendance.css'

const STATUS_OPTIONS = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']

export default function TeacherAttendance() {
  const { notify } = usePremiumNotification()
  const { formId } = useParams()
  const [students, setStudents] = useState([])
  const [date, setDate] = useState(new Date().toISOString().split('T')[0])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true)
        // Fetch students for the form (TeacherClassStudentsView handles both SUBJECT and FORM)
        const response = await teacherGetClassStudents(formId, 'FORM')
        
        // Initialize attendance status as PRESENT for all by default if not set
        const initializedStudents = response.students.map(s => ({
          ...s,
          status: 'PRESENT' // Default
        }))
        setStudents(initializedStudents)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [formId])

  const handleStatusChange = (studentId, status) => {
    setStudents(prev => prev.map(s => 
      s.id === studentId ? { ...s, status } : s
    ))
  }

  const handleMarkAll = (status) => {
    setStudents(prev => prev.map(s => ({ ...s, status })))
  }

  const handleSave = async () => {
    try {
      setSaving(true)
      const records = students.map(s => ({
        student_id: s.id,
        status: s.status
      }))
      await teacherSubmitAttendance(formId, date, records)
      notify('Attendance saved successfully!', 'success')
    } catch (err) {
      notify('Save failed: ' + err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="loading">Loading class roster...</div>
  if (error) return <div className="error">Error: {error}</div>

  return (
    <div className="teacher-attendance">
      <header className="page-header">
        <div className="header-main">
          <h1>Class Attendance</h1>
          <button className="btn-text" onClick={() => navigate(-1)}>← Back</button>
        </div>
        <div className="attendance-controls">
          <div className="date-picker-group">
            <label htmlFor="attendance-date">Date:</label>
            <input 
              type="date" 
              id="attendance-date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              max={new Date().toISOString().split('T')[0]}
            />
          </div>
          <div className="bulk-actions">
            <button 
              className="btn-text btn-bulk" 
              onClick={() => handleMarkAll('PRESENT')}
              disabled={saving}
            >
              Mark All Present
            </button>
            <button 
              className="btn-text btn-bulk" 
              onClick={() => handleMarkAll('ABSENT')}
              disabled={saving}
            >
              Mark All Absent
            </button>
          </div>
          <button 
            className="btn-primary" 
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save Attendance'}
          </button>
        </div>
      </header>

      <div className="attendance-list-container">
        {/* Desktop / tablet table view */}
        <table className="attendance-table">
          <thead>
            <tr>
              <th>Adm. No</th>
              <th>Student Name</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {students.map(s => (
              <tr key={s.id}>
                <td>{s.admission_number}</td>
                <td className="name-cell">{s.name}</td>
                <td>
                  <div className="status-options">
                    {STATUS_OPTIONS.map(opt => (
                      <label
                        key={opt}
                        className={`status-pill status-${opt.toLowerCase()} ${s.status === opt ? 'active' : ''}`}
                      >
                        <input 
                          type="radio"
                          name={`status-${s.id}`}
                          value={opt}
                          checked={s.status === opt}
                          onChange={() => handleStatusChange(s.id, opt)}
                        />
                        {opt}
                      </label>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Mobile card list view */}
        <div className="attendance-mobile-list">
          {students.map(s => (
            <div key={s.id} className={`attendance-card status-border-${s.status.toLowerCase()}`}>
              <div className="attendance-card-header">
                <div className="name-meta">
                  <h4>{s.name}</h4>
                  <code>{s.admission_number}</code>
                </div>
              </div>
              <div className="status-options">
                {STATUS_OPTIONS.map(opt => (
                  <label
                    key={opt}
                    className={`status-pill status-${opt.toLowerCase()} ${s.status === opt ? 'active' : ''}`}
                  >
                    <input 
                      type="radio"
                      name={`status-mobile-${s.id}`}
                      value={opt}
                      checked={s.status === opt}
                      onChange={() => handleStatusChange(s.id, opt)}
                    />
                    {opt}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
