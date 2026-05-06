import React, { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { 
  teacherGetClassStudents, 
  teacherGetAssessmentTemplate, 
  teacherImportAssessments 
} from '../../api/teacher/teacher'
import { 
  Users, 
  Phone, 
  User, 
  MessageSquare, 
  ChevronLeft, 
  Search, 
  ExternalLink,
  ShieldAlert,
  Mail,
  Calendar,
  ShieldCheck,
  X,
  FileDown,
  Upload,
  Download,
  CheckCircle2
} from 'lucide-react'
import { PATHS } from '../../routes/paths'
import { usePremiumNotification } from '../../context/PremiumNotificationProvider'
import './TeacherClassOverview.css'

export default function TeacherClassOverview() {
  const { faId } = useParams()
  const navigate = useNavigate()
  const { notify } = usePremiumNotification()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState({ students: [] })
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedStudent, setSelectedStudent] = useState(null)
  const [isExporting, setIsExporting] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [importResult, setImportResult] = useState(null)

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
        <button className="btn-premium-secondary" onClick={() => navigate(PATHS.COMMON.DASHBOARD)}>Back to Dashboard</button>
      </div>
    )
  }

  const handleDownloadTemplate = async () => {
    setIsExporting(true)
    try {
      const filename = `Assessment_${data.form_code}_${new Date().toISOString().split('T')[0]}.xlsx`
      await teacherGetAssessmentTemplate(faId, filename)
    } catch (error) {
      console.error('Download failed:', error)
      notify('Failed to generate assessment template. Please try again.', 'error')
    } finally {
      setIsExporting(false)
    }
  }

  const handleImportExcel = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    setIsImporting(true)
    setImportResult(null)
    
    try {
      const response = await teacherImportAssessments(file)
      setImportResult({
        success: true,
        message: response.summary,
        errors: response.errors
      })
      // Refresh data to show updated statuses
      const updatedData = await teacherGetClassStudents(faId, 'FORM')
      setData(updatedData)
    } catch (error) {
      console.error('Import failed:', error)
      setImportResult({
        success: false,
        message: error.message || 'Failed to process assessment file.'
      })
    } finally {
      setIsImporting(false)
      // Reset input
      e.target.value = ''
    }
  }

  const filteredStudents = data.students.filter(s => 
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    s.admission_number.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const pendingRemarks = data.students.filter(s => !s.remark).length

  return (
    <div className="class-overview">
      <div className="overview-header">
        <button className="btn-premium-secondary" style={{ padding: '8px 16px', borderRadius: '10px', marginBottom: '16px' }} onClick={() => navigate(PATHS.COMMON.DASHBOARD)}>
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
            <button className="btn-premium-cyan" style={{ padding: '6px 12px', borderRadius: '8px', fontSize: '0.75rem', position: 'absolute', right: '24px' }} onClick={() => navigate(PATHS.TEACHER.REMARKS(faId))}>
              Finalize All
            </button>
          )}
        </div>
      </div>

      {/* Imperial Assessment Portal - NEW */}
      <div className="assessment-portal-card glass-panel">
        <div className="portal-header">
          <div className="portal-title">
            <div className="portal-icon">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h3>Imperial Assessment Portal</h3>
              <p>Bulk manage terminal evaluations and narratives via Microsoft Excel</p>
            </div>
          </div>
          <div className="portal-actions">
            <button 
              className="btn-premium-secondary" 
              onClick={handleDownloadTemplate}
              disabled={isExporting}
            >
              <FileDown size={18} />
              <span>{isExporting ? 'Generating...' : 'Export Template'}</span>
            </button>
            <div className="upload-wrapper">
              <input 
                type="file" 
                id="assessment-upload" 
                accept=".xlsx" 
                onChange={handleImportExcel}
                hidden
                disabled={isImporting}
              />
              <label htmlFor="assessment-upload" className={`btn-premium-cyan ${isImporting ? 'disabled' : ''}`}>
                <Upload size={18} />
                <span>{isImporting ? 'Processing...' : 'Import Assessments'}</span>
              </label>
            </div>
          </div>
        </div>

        {importResult && (
          <div className={`import-feedback ${importResult.success ? 'success' : 'error'}`}>
            <div className="feedback-content">
              {importResult.success ? <CheckCircle2 size={18} /> : <ShieldAlert size={18} />}
              <p>{importResult.message}</p>
            </div>
            {importResult.errors?.length > 0 && (
              <div className="error-list">
                {importResult.errors.slice(0, 3).map((err, i) => (
                  <span key={i} className="error-item">• {err}</span>
                ))}
                {importResult.errors.length > 3 && <span>...and {importResult.errors.length - 3} more</span>}
              </div>
            )}
            <button className="close-feedback" onClick={() => setImportResult(null)}>
              <X size={14} />
            </button>
          </div>
        )}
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
                    <button 
                      className="btn-icon" 
                      title="View Profile"
                      onClick={() => setSelectedStudent(student)}
                    >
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

      {/* Student Profile Modal */}
      {selectedStudent && (
        <div className="modal-overlay" onClick={() => setSelectedStudent(null)}>
          <div className="modal-content student-profile-modal" onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelectedStudent(null)}>
              <X size={20} />
            </button>
            
            <div className="profile-header">
              <div className="profile-avatar large">
                {selectedStudent.name.charAt(0)}
              </div>
              <div className="profile-identity">
                <h2>{selectedStudent.name}</h2>
                <span className="profile-badge">Student · {selectedStudent.admission_number}</span>
              </div>
            </div>

            <div className="profile-details-grid">
              <div className="detail-section">
                <h3><User size={16} /> Personal Information</h3>
                <div className="detail-row">
                  <span className="label">Status</span>
                  <span className="value status-active">Active Enrollment</span>
                </div>
                <div className="detail-row">
                  <span className="label">Admission Number</span>
                  <span className="value">{selectedStudent.admission_number}</span>
                </div>
              </div>

              <div className="detail-section">
                <h3><Phone size={16} /> Emergency Contact</h3>
                <div className="detail-row">
                  <span className="label">Guardian</span>
                  <span className="value">{selectedStudent.guardian_name || 'Not Provided'}</span>
                </div>
                <div className="detail-row">
                  <span className="label">Phone</span>
                  <span className="value">{selectedStudent.guardian_phone || 'Not Provided'}</span>
                </div>
              </div>

              <div className="detail-section">
                <h3><ShieldCheck size={16} /> Academic Standing</h3>
                <div className="detail-row">
                  <span className="label">Remark Status</span>
                  <span className="value">
                    {selectedStudent.remark ? 'Drafted' : 'Pending Review'}
                  </span>
                </div>
                <div className="detail-row">
                  <span className="label">Conduct</span>
                  <span className="value">{selectedStudent.conduct || 'N/A'}</span>
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn-premium-secondary" onClick={() => setSelectedStudent(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

