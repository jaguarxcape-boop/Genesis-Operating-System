import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { teacherGetAuditLog } from '../api/teacher'
import { 
  History, 
  Search, 
  ChevronLeft, 
  Clock, 
  User, 
  BookOpen, 
  Activity 
} from 'lucide-react'
import './TeacherAuditLog.css'

export default function TeacherAuditLog() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [logs, setLogs] = useState([])
  const [searchTerm, setSearchTerm] = useState('')

  useEffect(() => {
    async function fetchLogs() {
      try {
        const response = await teacherGetAuditLog()
        setLogs(response.logs)
      } catch (error) {
        console.error('Failed to fetch audit logs:', error)
      } finally {
        setLoading(false)
      }
    }
    fetchLogs()
  }, [])

  const filteredLogs = logs.filter(log => 
    log.student_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.field.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const formatDate = (dateStr) => {
    const d = new Date(dateStr)
    return d.toLocaleString('en-GB', { 
      day: '2-digit', 
      month: 'short', 
      hour: '2-digit', 
      minute: '2-digit' 
    })
  }

  if (loading) {
    return <div className="profile-loading-container">
      <div className="spinner"></div>
      <p>Loading activity history...</p>
    </div>
  }

  return (
    <div className="profile-container">
      <div className="profile-header">
        <div className="header-flex">
           <button className="btn-icon" onClick={() => navigate('/dashboard')}>
             <ChevronLeft size={24} />
           </button>
           <div className="header-text">
             <h1>Teacher Audit Log</h1>
             <p>Transparency and tracking for every grade change you make.</p>
           </div>
        </div>
      </div>
      
      <div className="profile-card">
        <div className="audit-log-controls">
           <div className="audit-log-search">
              <Search size={16} />
              <input 
                type="text" 
                placeholder="Search students or subjects..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
           </div>
           <div className="audit-log-summary">
              Showing {filteredLogs.length} recent changes
           </div>
        </div>

        <div className="logs-table-wrapper">
          <table className="audit-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Student</th>
                <th>Activity</th>
                <th>IP Address</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map(log => (
                <tr key={log.id} className="log-row">
                  <td>
                    <div className="log-time">
                       <Clock size={14} /> {formatDate(log.changed_at)}
                    </div>
                  </td>
                  <td>
                    <div className="student-info-mini">
                       <span className="student-name">{log.student_name}</span>
                       <span className="subject-tag">{log.subject}</span>
                    </div>
                  </td>
                  <td>
                    <div className="activity-text">
                       Updated <strong>{log.field.replace('_', ' ')}</strong>
                       <div className="value-change">
                          <span className="old-value">{log.old_value ?? 'None'}</span>
                          <span className="arrow">→</span>
                          <span className="new-value">{log.new_value}</span>
                       </div>
                    </div>
                  </td>
                  <td className="ip-address">
                    {log.ip}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredLogs.length === 0 && (
          <div className="empty-logs">
            <Activity size={40} />
            <p>No activity records found matching your search.</p>
          </div>
        )}
        
        <div className="profile-actions">
           <button className="btn-outline" onClick={() => navigate('/dashboard')}>Back to Dashboard</button>
        </div>
      </div>
    </div>
  )
}
