import React, { useState, useEffect } from 'react'
import { apiGet, apiPost, apiPatch } from '../../api/auth/client'
import { 
  Settings, 
  Plus, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Save
} from 'lucide-react'
import PremiumButton from '../../components/Common/PremiumButton';

import './AdminCommon.css';
import './AdminGradingSettings.css';

// API Helpers using the centralized client
const fetchCriteria = async () => {
    return apiGet('/admin/grading-criteria/')
}

const createCriteria = async (data) => {
    return apiPost('/admin/grading-criteria/', data)
}

const performAction = async (criteriaId, action, payload = {}) => {
    return apiPatch('/admin/grading-criteria/', { 
        criteria_id: criteriaId, 
        action, 
        ...payload
    })
}

export default function AdminGradingSettings() {
  const [loading, setLoading] = useState(true)
  const [criteriaList, setCriteriaList] = useState([])
  const [showAddModal, setShowAddModal] = useState(false)
  const [notification, setNotification] = useState(null)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [fieldAliases, setFieldAliases] = useState({
      test_1_max: 'Test 1',
      test_2_max: 'Test 2',
      group_work_max: 'Group Work',
      project_work_max: 'Project Work',
      exam_max: 'Exam'
  })
  
 
  const [formData, setFormData] = useState({
    name: '',
    test_1_max: 15,
    test_2_max: 15,
    group_work_max: 15,
    project_work_max: 15,
    exam_max: 100,
    ca_weightage: 50,
    exam_weightage: 50,
    pass_mark: 50,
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

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = { ...formData, field_aliases: fieldAliases }
      let res;
      if (editingId) {
        res = await performAction(editingId, 'update', payload)
      } else {
        res = await createCriteria(payload)
      }

      if (res.success) {
        setNotification({ type: 'success', message: `Grading criteria ${editingId ? 'updated' : 'created'} successfully.` })
        setShowAddModal(false)
        setEditingId(null)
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
            pass_mark: 50,
            is_active: false
        })
        setFieldAliases({
            test_1_max: 'Test 1',
            test_2_max: 'Test 2',
            group_work_max: 'Group Work',
            project_work_max: 'Project Work',
            exam_max: 'Exam'
        })
      } else {
        setNotification({ type: 'error', message: res.error || 'Operation failed.' })
      }
    } catch (err) {
      setNotification({ type: 'error', message: 'Failed to save criteria.' })
    } finally {
        setSaving(false)
    }
  }

  const handleEdit = (c) => {
    setEditingId(c.id)
    setFormData({
        name: c.name,
        test_1_max: c.test_1_max,
        test_2_max: c.test_2_max,
        group_work_max: c.group_work_max,
        project_work_max: c.project_work_max,
        exam_max: c.exam_max,
        ca_weightage: c.ca_weightage,
        exam_weightage: c.exam_weightage,
        pass_mark: c.pass_mark !== undefined ? c.pass_mark : 50,
        is_active: c.is_active
    })
    setFieldAliases(c.field_aliases || {
        test_1_max: 'Test 1',
        test_2_max: 'Test 2',
        group_work_max: 'Group Work',
        project_work_max: 'Project Work',
        exam_max: 'Exam'
    })
    setShowAddModal(true)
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
                  <span>{c.field_aliases?.test_1_max || 'T1'}: {c.test_1_max}</span>
                  <span>{c.field_aliases?.test_2_max || 'T2'}: {c.test_2_max}</span>
                  <span>{c.field_aliases?.group_work_max || 'GW'}: {c.group_work_max}</span>
                  <span>{c.field_aliases?.project_work_max || 'PW'}: {c.project_work_max}</span>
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

              <div className="exam-max" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                 <span>{c.field_aliases?.exam_max || 'Exam'} Max: <strong>{c.exam_max}</strong></span>
                 <span style={{ color: '#ef4444', fontWeight: 600 }}>Pass Mark: {c.pass_mark !== undefined ? c.pass_mark : 50}%</span>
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
              <button 
                className="btn-edit-criteria" 
                onClick={() => handleEdit(c)}
                title="Edit Configuration"
              >
                <Settings size={18} />
              </button>
            </div>
          </div>
        ))}
      </div>

      

      {showAddModal && (
        <div className="modal-overlay">
          <div className="modal-content glass">
            <header>
              <h2>{editingId ? "Refine Grading Structure" : "New Grading Configuration"}</h2>
              <button className="btn-close" onClick={() => { setShowAddModal(false); setEditingId(null); }}>&times;</button>
            </header>
            <form onSubmit={handleSubmit}>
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

              <div className="form-section">
                <h3 className="section-header-mini">Scoring Architecture & Aliases</h3>
                <div className="alias-config-header">
                    <span>Internal Component</span>
                    <span>Max Points</span>
                    <span>Custom Display Label</span>
                </div>
                
                {[
                    { key: 'test_1_max', def: 'Test 1' },
                    { key: 'test_2_max', def: 'Test 2' },
                    { key: 'group_work_max', def: 'Group Work' },
                    { key: 'project_work_max', def: 'Project Work' },
                    { key: 'exam_max', def: 'Exam' }
                ].map(comp => (
                    <div className="alias-config-row" key={comp.key}>
                        <span className="alias-internal-name">{comp.def}</span>
                        <div className="input-group mini">
                            <input 
                                type="number" 
                                step="0.5" 
                                min="0" 
                                value={formData[comp.key]} 
                                onChange={e => setFormData({...formData, [comp.key]: Math.max(0, e.target.value)})} 
                            />
                        </div>
                        <div className="input-group alias">
                            <input 
                                type="text" 
                                placeholder={comp.def}
                                value={fieldAliases[comp.key]}
                                onChange={(e) => setFieldAliases(prev => ({ ...prev, [comp.key]: e.target.value }))}
                            />
                        </div>
                    </div>
                ))}
              </div>

              <div className="weight-config">
                <h3>Weightage Distribution & Thresholds</h3>
                <div className="form-row">
                  <div className="form-section">
                    <label>CA Weight (%)</label>
                    <input 
                        type="number" 
                        min="0" 
                        max="100" 
                        value={formData.ca_weightage} 
                        onChange={e => {
                            const val = Math.min(100, Math.max(0, Number(e.target.value)));
                            setFormData({...formData, ca_weightage: val, exam_weightage: 100 - val});
                        }} 
                    />
                  </div>
                  <div className="form-section">
                    <label>Exam Weight (%)</label>
                    <input 
                        type="number" 
                        min="0" 
                        max="100" 
                        value={formData.exam_weightage} 
                        onChange={e => {
                            const val = Math.min(100, Math.max(0, Number(e.target.value)));
                            setFormData({...formData, exam_weightage: val, ca_weightage: 100 - val});
                        }} 
                    />
                  </div>
                  <div className="form-section">
                    <label>Pass Mark (%)</label>
                    <input 
                        type="number" 
                        min="0" 
                        max="100" 
                        value={formData.pass_mark} 
                        onChange={e => {
                            const val = Math.min(100, Math.max(0, Number(e.target.value)));
                            setFormData({...formData, pass_mark: val});
                        }} 
                    />
                  </div>
                </div>
              </div>

              <div className="form-footer">
                <button type="button" className="btn-cancel" onClick={() => setShowAddModal(false)}>Cancel</button>
                <PremiumButton 
                    variant="primary" 
                    type="submit" 
                    loading={saving}
                >
                  <Save size={18} className="mgr-xs" />
                  Save Configuration
                </PremiumButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

