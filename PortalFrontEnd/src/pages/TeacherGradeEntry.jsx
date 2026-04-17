import React, { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { teacherGetClassStudents, teacherSubmitGrades } from '../api/teacher'
import { 
  ChevronLeft, 
  Save, 
  Search, 
  Loader2, 
  CheckCircle2, 
  AlertCircle
} from 'lucide-react'
import './TeacherGradeEntry.css'

export default function TeacherGradeEntry() {
  const { assignmentId } = useParams()
  const navigate = useNavigate()
  
  const [loading, setLoading] = useState(true)
  const [students, setStudents] = useState([])
  const [criteria, setCriteria] = useState(null)
  const [isLocked, setIsLocked] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [saving, setSaving] = useState(false)
  const [notification, setNotification] = useState(null)

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true)
        const res = await teacherGetClassStudents(assignmentId, 'SUBJECT')
        setStudents(res.students.map(s => ({ ...s, isDirty: false })))
        setIsLocked(res.is_locked)
        if (res.criteria) {
          setCriteria(res.criteria)
        }
      } catch (err) {
        setNotification({ type: 'error', message: 'Failed to load grade sheet.' })
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [assignmentId])

  // Local helper for "Preview" calculations
  // NOTE: Final calculations are done on the server, this is just for UI responsiveness.
  const calculatePreviewTotals = (scores) => {
    if (!criteria) return { caSubtotal: 0, total: 0 }

    const s1 = parseFloat(scores.test_1) || 0
    const s2 = parseFloat(scores.test_2) || 0
    const gw = parseFloat(scores.group_work) || 0
    const pw = parseFloat(scores.project_work) || 0
    const exam = parseFloat(scores.exam_score) || 0
    
    const caSubtotal = s1 + s2 + gw + pw
    const caMax = criteria.test_1_max + criteria.test_2_max + criteria.group_work_max + criteria.project_work_max
    
    // Dynamic weighted logic: (CA / caMax * caWeightage) + (Exam / examMax * examWeightage)
    const caWeighted = (caSubtotal / caMax) * criteria.ca_weightage
    const examWeighted = (exam / criteria.exam_max) * criteria.exam_weightage
    const total = Math.round(caWeighted + examWeighted)
    
    return { caSubtotal, total }
  }

  const handleScoreChange = (studentId, field, value) => {
    if (!criteria) return

    // Dynamic validation: must be number between 0 and dynamic max
    let max = 0
    if (field === 'test_1') max = criteria.test_1_max
    else if (field === 'test_2') max = criteria.test_2_max
    else if (field === 'group_work') max = criteria.group_work_max
    else if (field === 'project_work') max = criteria.project_work_max
    else if (field === 'exam_score') max = criteria.exam_max

    if (value !== '' && (isNaN(value) || value < 0 || value > max)) return

    setStudents(prev => prev.map(s => {
      if (s.id === studentId) {
        const updatedScores = { ...s.scores, [field]: value === '' ? null : value }
        const { caSubtotal, total } = calculatePreviewTotals(updatedScores)
        
        // Check if all components are present for a full total preview
        const isSet = (f) => updatedScores[f] !== null && updatedScores[f] !== undefined && updatedScores[f] !== ''
        const allSet = isSet('test_1') && isSet('test_2') && isSet('group_work') && isSet('project_work') && isSet('exam_score')

        return { 
          ...s, 
          scores: updatedScores, 
          caSubtotal,
          total: allSet ? total : s.total,
          isDirty: true 
        }
      }
      return s
    }))
  }

  const handleSave = async () => {
    const dirtyStudents = students.filter(s => s.isDirty)
    if (dirtyStudents.length === 0) return

    try {
      setSaving(true)
      const payload = dirtyStudents.map(s => ({
        grade_id: s.grade_id,
        scores: s.scores
      }))
      
      const res = await teacherSubmitGrades(payload)
      
      if (res.success) {
        setStudents(prev => prev.map(s => ({ ...s, isDirty: false })))
        setNotification({ 
          type: 'success', 
          message: `Successfully saved grades for ${res.updated_count} students.` 
        })
        setTimeout(() => setNotification(null), 3000)
      } else {
        throw new Error('Server reported failure.')
      }
    } catch (err) {
      setNotification({ type: 'error', message: 'Save failed. Please check your connection.' })
    } finally {
      setSaving(false)
    }
  }

  const filteredStudents = students.filter(s => 
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.admission_number.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const dirtyCount = students.filter(s => s.isDirty).length

  if (loading) {
    return (
      <div className="remarks-loading">
        <Loader2 className="spinner" size={48} />
        <p>Opening official grade sheet...</p>
      </div>
    )
  }

  return (
    <div className="premium-grade-entry">
      {notification && (
        <div className={`notification ${notification.type}`}>
          {notification.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          {notification.message}
        </div>
      )}

      <header className="grade-header">
        <div className="header-left">
          <button className="btn-back-circle" onClick={() => navigate('/teacher/assignments')}>
            <ChevronLeft size={24} />
          </button>
          <div className="title-group">
            <h1>Grade Entry</h1>
            <p>Subject Academic Performance Tracking</p>
          </div>
        </div>

        <div className="header-actions">
           {dirtyCount > 0 && (
             <span className="unsaved-badge">
               {dirtyCount} unsaved changes
             </span>
           )}
           <button 
             className="btn-save-premium" 
             onClick={handleSave}
             disabled={saving || dirtyCount === 0 || isLocked}
           >
             {saving ? <Loader2 className="spinner" size={18} /> : <Save size={18} />}
             <span>{saving ? 'Saving...' : 'Commit All Grades'}</span>
           </button>
        </div>
      </header>

      <section className="grade-tools">
        <div className="search-box-premium">
          <Search size={18} />
          <input 
            type="text" 
            placeholder="Search students..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="tool-stats">
           <span>Class Size: <strong>{students.length}</strong></span>
           <span>Incomplete: <strong>{students.filter(s => !s.total).length}</strong></span>
        </div>
      </section>

      <div className="spreadsheet-wrapper">
        <div className="table-scroll">
          <table className="grade-table-premium">
            <thead>
              <tr>
                <th className="sticky-col">Student Identity</th>
                <th>T1 ({criteria?.test_1_max || 15})</th>
                <th>GW ({criteria?.group_work_max || 15})</th>
                <th>T2 ({criteria?.test_2_max || 15})</th>
                <th>PW ({criteria?.project_work_max || 15})</th>
                <th className="ca-total-cell">CA ({(criteria?.test_1_max || 15) + (criteria?.test_2_max || 15) + (criteria?.group_work_max || 15) + (criteria?.project_work_max || 15)})</th>
                <th>Exam ({criteria?.exam_max || 100})</th>
                <th className="grand-total-cell">Total (100)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.length > 0 ? filteredStudents.map((s, idx) => {
                // Determine current CA subtotal
                const currentCA = s.isDirty ? (s.caSubtotal || 0) : (parseFloat(s.scores.test_1 || 0) + parseFloat(s.scores.test_2 || 0) + parseFloat(s.scores.group_work || 0) + parseFloat(s.scores.project_work || 0))
                
                return (
                  <tr key={s.id} className={`row-entry ${s.isDirty ? 'is-dirty' : ''}`}>
                    <td className="sticky-col">
                      <div className="student-info-mini">
                        <div className="avatar-mini">{s.name.charAt(0)}</div>
                        <div className="name-group">
                          <h4>{s.name}</h4>
                          <code>{s.admission_number}</code>
                        </div>
                      </div>
                    </td>
                    <td className="input-cell">
                      <div className="score-input-container">
                        <input 
                          className={`score-field ${s.isDirty ? 'dirty' : ''}`}
                          type="number" 
                          value={s.scores.test_1 ?? ''} 
                          onChange={(e) => handleScoreChange(s.id, 'test_1', e.target.value)}
                          disabled={isLocked}
                        />
                      </div>
                    </td>
                    <td className="input-cell">
                      <div className="score-input-container">
                        <input 
                          className={`score-field ${s.isDirty ? 'dirty' : ''}`}
                          type="number" 
                          value={s.scores.group_work ?? ''} 
                          onChange={(e) => handleScoreChange(s.id, 'group_work', e.target.value)}
                          disabled={isLocked}
                        />
                      </div>
                    </td>
                    <td className="input-cell">
                      <div className="score-input-container">
                        <input 
                          className={`score-field ${s.isDirty ? 'dirty' : ''}`}
                          type="number" 
                          value={s.scores.test_2 ?? ''} 
                          onChange={(e) => handleScoreChange(s.id, 'test_2', e.target.value)}
                          disabled={isLocked}
                        />
                      </div>
                    </td>
                    <td className="input-cell">
                      <div className="score-input-container">
                        <input 
                          className={`score-field ${s.isDirty ? 'dirty' : ''}`}
                          type="number" 
                          value={s.scores.project_work ?? ''} 
                          onChange={(e) => handleScoreChange(s.id, 'project_work', e.target.value)}
                          disabled={isLocked}
                        />
                      </div>
                    </td>
                    <td className="ca-total-cell">
                      {currentCA.toFixed(1)}
                    </td>
                    <td className="input-cell">
                      <div className="score-input-container">
                        <input 
                          className={`score-field ${s.isDirty ? 'dirty' : ''}`}
                          type="number" 
                          value={s.scores.exam_score ?? ''} 
                          onChange={(e) => handleScoreChange(s.id, 'exam_score', e.target.value)}
                          disabled={isLocked}
                        />
                      </div>
                    </td>
                    <td className="grand-total-cell">
                      {s.total !== undefined ? s.total : '—'}
                    </td>
                    <td>
                      <span className={`badge ${s.status?.toLowerCase() || 'pending'}`}>
                        {s.status || 'Draft'}
                      </span>
                    </td>
                  </tr>
                )
              }) : (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                    No students found matching your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
