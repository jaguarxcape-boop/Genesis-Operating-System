import React, { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { teacherGetClassStudents } from '../api/teacher'
import { 
  Users, 
  Phone, 
  User, 
  MessageSquare, 
  ChevronLeft, 
  Search, 
  ExternalLink,
  ShieldAlert
} from 'lucide-react'
import './TeacherClassOverview.css'

export default function TeacherClassOverview() {
  const { faId } = useParams()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)
  const [searchTerm, setSearchTerm] = useState('')

  useEffect(() => {
    async function loadData() {
      try {
        const response = await teacherGetClassStudents(faId, 'FORM')
        setData(response)
      } catch (error) {
        console.error('Failed to load class overview:', error)
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [faId])

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loader"></div>
        <p>Gathering class roster...</p>
      </div>
    )
  }

  if (!data || !data.students) {
    return (
      <div className="error-container">
        <ShieldAlert size={48} color="#e53e3e" />
        <h2>Class Not Found</h2>
        <p>We couldn't find the roster for this class assignment.</p>
        <button className="btn-primary" onClick={() => navigate('/dashboard')}>Back to Dashboard</button>
      </div>
    )
  }

  const filteredStudents = data.students.filter(s => 
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    s.admission_number.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const pendingRemarks = data.students.filter(s => !s.remark).length

  return (
    <div className="class-overview">
      <div className="overview-header">
        <button className="btn-back" onClick={() => navigate('/dashboard')}>
          <ChevronLeft size={20} />
          <span>Dashboard</span>
        </button>
        <div className="header-content">
          <div className="title-section">
            <h1>Class Roster Overview</h1>
            <p>Managing {data.students.length} students in your form class</p>
          </div>
          <div className="status-badge">
            {data.is_locked ? (
              <span className="badge locked"><ShieldAlert size={14} /> Term Locked</span>
            ) : (
              <span className="badge active">Term Active</span>
            )}
          </div>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon students">
            <Users size={24} />
          </div>
          <div className="stat-info">
            <label>Total Enrolled</label>
            <span className="value">{data.students.length}</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon remarks">
            <MessageSquare size={24} />
          </div>
          <div className="stat-info">
            <label>Remarks Pending</label>
            <span className="value">{pendingRemarks}</span>
          </div>
          {pendingRemarks > 0 && (
            <button className="stat-action" onClick={() => navigate(`/teacher/remarks/${faId}`)}>
              Finalize All
            </button>
          )}
        </div>
      </div>

      <div className="roster-container">
        <div className="roster-controls">
          <div className="search-wrapper">
            <Search size={18} />
            <input 
              type="text" 
              placeholder="Search by name or admission number..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="roster-actions">
             {/* Future Export feature? */}
          </div>
        </div>

        <div className="roster-table-wrapper">
          <table className="roster-table">
            <thead>
              <tr>
                <th>Student info</th>
                <th>Admission #</th>
                <th>Guardian Contact</th>
                <th>Remark Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.map(student => (
                <tr key={student.id}>
                  <td>
                    <div className="student-cell">
                      <div className="avatar">
                        {student.name.charAt(0)}
                      </div>
                      <div className="info">
                        <span className="name">{student.name}</span>
                        <span className="gender">Student</span>
                      </div>
                    </div>
                  </td>
                  <td><code className="adm-code">{student.admission_number}</code></td>
                  <td>
                    <div className="guardian-cell">
                      {student.guardian_name ? (
                        <>
                          <span className="g-name"><User size={12} /> {student.guardian_name}</span>
                          <span className="g-phone"><Phone size={12} /> {student.guardian_phone}</span>
                        </>
                      ) : (
                        <span className="missing">No contact info</span>
                      )}
                    </div>
                  </td>
                  <td>
                    {student.remark ? (
                      <span className="status-tag completed">Drafted</span>
                    ) : (
                      <span className="status-tag pending">Required</span>
                    )}
                  </td>
                  <td className="text-right">
                    <button className="btn-icon" title="View Profile">
                      <ExternalLink size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filteredStudents.length === 0 && (
          <div className="empty-state">
            <p>No students found matching "{searchTerm}"</p>
          </div>
        )}
      </div>
    </div>
  )
}
