import React, { useState, useEffect } from 'react'
import { teacherGetClassStudents } from '../api/teacher' // We'll need a way to fetch terms, maybe adding to admin.js
import { 
  Settings, 
  Plus, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Save, 
  LayoutGrid,
  History
} from 'lucide-react'
import './AdminGradingSettings.css'

// We'll define these API helpers here or move to a new api/admin.js if it grows
const fetchCriteria = async () => {
    const res = await fetch('/api/admin/grading-criteria/', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
    })
    return res.json()
}

const createCriteria = async (data) => {
    const res = await fetch('/api/admin/grading-criteria/', {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}` 
        },
        body: JSON.stringify(data)
    })
    return res.json()
}

const performAction = async (criteriaId, action, termId = null) => {
    const res = await fetch('/api/admin/grading-criteria/', {
        method: 'PATCH',
        headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}` 
        },
        body: JSON.stringify({ criteria_id: criteriaId, action, term_id: termId })
    })
    return res.json()
}

export default function AdminGradingSettings() {
  const [loading, setLoading] = useState(true)
  const [criteriaList, setCriteriaList] = useState([])
  const [showAddModal, setShowAddModal] = useState(false)
  const [notification, setNotification] = useState(null)
  
  const [formData, setFormData] = useState({
    name: '',
    test_1_max: 15,
    test_2_max: 15,
    group_work_max: 15,
    project_work_max: 15,
    exam_max: 100,
    ca_weightage: 50,
    exam_weightage: 50,
    is_active: false
  })

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      setLoading(true)
      const res = await fetchCriteria()
      if (res.criteria) {
        setCriteriaList(res.criteria)
      }
    } catch (err) {
      setNotification({ type: 'error', message: 'Failed to load grading configurations.' })
    } finally {
      setLoading(false)
    }
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    try {
      const res = await createCriteria(formData)
      if (res.success) {
        setNotification({ type: 'success', message: 'Grading criteria created successfully.' })
        setShowAddModal(false)
        loadData()
        setFormData({
            name: '',
            test_1_max: 15,
            test_2_max: 15,
            group_work_max: 15,
            project_work_max: 15,
            exam_max: 100,
            ca_weightage: 50,
            exam_weightage: 50,
            is_active: false
        })
      }
    } catch (err) {
      setNotification({ type: 'error', message: 'Failed to create criteria.' })
    }
  }

  const handleActivate = async (id) => {
    try {
      const res = await performAction(id, 'activate')
      if (res.success) {
        setNotification({ type: 'success', message: 'Criteria activated globally.' })
        loadData()
      }
    } catch (err) {
      setNotification({ type: 'error', message: 'Failed to activate.' })
    }
  }

  if (loading) {
    return (
      <div className="admin-loading">
        <Loader2 className="spinner" size={48} />
        <p>Loading school configurations...</p>
      </div>
    )
  }

  return (
    <div className="admin-grading-container">
      {notification && (
        <div className={`notification ${notification.type}`}>
          {notification.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          {notification.message}
        </div>
      )}

      <header className="admin-header-premium">
        <div className="header-info">
          <div className="icon-wrapper">
            <Settings size={28} />
          </div>
          <div className="text-wrapper">
            <h1>Grading Infrastructure</h1>
            <p>Define how academic performance is weighted and calculated school-wide.</p>
          </div>
        </div>
        <button className="btn-add-criteria" onClick={() => setShowAddModal(true)}>
          <Plus size={20} />
          <span>New Configuration</span>
        </button>
      </header>

      <div className="criteria-grid">
        {criteriaList.map((c) => (
          <div key={c.id} className={`criteria-card ${c.is_active ? 'active' : ''}`}>
            {c.is_active && <div className="active-ribbon">Currently Active</div>}
            <div className="card-header">
              <h3>{c.name}</h3>
              <span className="date">{new Date(c.created_at).toLocaleDateString()}</span>
            </div>
            
            <div className="card-body">
              <div className="stat-group">
                <label>CA Components</label>
                <div className="component-badges">
                  <span>T1: {c.test_1_max}</span>
                  <span>T2: {c.test_2_max}</span>
                  <span>GW: {c.group_work_max}</span>
                  <span>PW: {c.project_work_max}</span>
                </div>
              </div>
              
              <div className="weight-group">
                <div className="weight-item">
                   <span className="label">CA Weight</span>
                   <span className="value">{c.ca_weightage}%</span>
                </div>
                <div className="weight-divider"></div>
                <div className="weight-item">
                   <span className="label">Exam Weight</span>
                   <span className="value">{c.exam_weightage}%</span>
                </div>
              </div>

              <div className="exam-max">
                 Exam Max Score: <strong>{c.exam_max}</strong>
              </div>
            </div>

            <div className="card-actions">
              {!c.is_active && (
                <button className="btn-activate" onClick={() => handleActivate(c.id)}>
                   Set as Global Default
                </button>
              )}
              {c.is_active && (
                <div className="active-indicator">
                  <CheckCircle2 size={16} />
                  Default Scheme
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {showAddModal && (
        <div className="modal-overlay">
          <div className="modal-content glass">
            <header>
              <h2>New Grading Configuration</h2>
              <button className="btn-close" onClick={() => setShowAddModal(false)}>&times;</button>
            </header>
            <form onSubmit={handleCreate}>
              <div className="form-section">
                <label>Scheme Name</label>
                <input 
                  type="text" 
                  placeholder="e.g. 2026 Standard JHS" 
                  required
                  value={formData.name}
                  onChange={e => setFormData({...formData, name: e.target.value})}
                />
              </div>

              <div className="form-row">
                <div className="form-section">
                  <label>Test 1 Max</label>
                  <input type="number" step="0.5" value={formData.test_1_max} onChange={e => setFormData({...formData, test_1_max: e.target.value})} />
                </div>
                <div className="form-section">
                  <label>Test 2 Max</label>
                  <input type="number" step="0.5" value={formData.test_2_max} onChange={e => setFormData({...formData, test_2_max: e.target.value})} />
                </div>
              </div>

              <div className="form-row">
                <div className="form-section">
                  <label>Group Work Max</label>
                  <input type="number" step="0.5" value={formData.group_work_max} onChange={e => setFormData({...formData, group_work_max: e.target.value})} />
                </div>
                <div className="form-section">
                  <label>Project Work Max</label>
                  <input type="number" step="0.5" value={formData.project_work_max} onChange={e => setFormData({...formData, project_work_max: e.target.value})} />
                </div>
              </div>

              <div className="form-row">
                <div className="form-section">
                  <label>Exam Max Score</label>
                  <input type="number" value={formData.exam_max} onChange={e => setFormData({...formData, exam_max: e.target.value})} />
                </div>
              </div>

              <div className="weight-config">
                <h3>Weightage Distribution</h3>
                <div className="form-row">
                  <div className="form-section">
                    <label>CA Weight (%)</label>
                    <input type="number" value={formData.ca_weightage} onChange={e => setFormData({...formData, ca_weightage: e.target.value, exam_weightage: 100 - e.target.value})} />
                  </div>
                  <div className="form-section">
                    <label>Exam Weight (%)</label>
                    <input type="number" value={formData.exam_weightage} onChange={e => setFormData({...formData, exam_weightage: e.target.value, ca_weightage: 100 - e.target.value})} />
                  </div>
                </div>
              </div>

              <div className="form-footer">
                <button type="button" className="btn-cancel" onClick={() => setShowAddModal(false)}>Cancel</button>
                <button type="submit" className="btn-save">
                  <Save size={18} />
                  <span>Save Configuration</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
