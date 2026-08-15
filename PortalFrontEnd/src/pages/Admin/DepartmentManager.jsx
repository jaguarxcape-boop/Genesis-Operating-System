import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Building2,
  Plus,
  Search,
  RefreshCw,
  GraduationCap,
  Briefcase,
  Users,
  BookOpen,
  AlertTriangle,
  UserCheck,
  Edit2,
  Trash2,
  X,
  Shield,
  ChevronRight,
} from 'lucide-react'
import { apiGet, apiPost, apiPatch, apiDelete } from '../../api/auth/client'
import { useTitle } from '../../hooks/useTitle'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import './DepartmentManager.css'

export default function DepartmentManager() {
  useTitle('Department Management')
  const isMobile = useMediaQuery('(max-width: 768px)')

  const [departments, setDepartments] = useState([])
  const [staffOptions, setStaffOptions] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('')
  const [activeTab, setActiveTab] = useState('ALL') // 'ALL', 'ACADEMIC', 'ADMINISTRATIVE'

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingDept, setEditingDept] = useState(null)
  const [formData, setFormData] = useState({
    name: '',
    category: 'ACADEMIC',
    head_of_department: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState(null)

  // Delete Confirmation State
  const [deletingDept, setDeletingDept] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadData = useCallback(async ({ showRefresh = false } = {}) => {
    if (showRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)

    try {
      const [deptRes, staffRes] = await Promise.all([
        apiGet('/academics/departments/'),
        apiGet('/admin/staff/profiles/').catch(() => []),
      ])

      const deptList = Array.isArray(deptRes) ? deptRes : deptRes?.results || []
      setDepartments(deptList)

      const staffList = Array.isArray(staffRes) ? staffRes : staffRes?.results || []
      setStaffOptions(staffList)
    } catch (err) {
      setError(err?.data?.detail || err?.message || 'Failed to load department records.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleRefresh = () => {
    loadData({ showRefresh: true })
  }

  // Metrics Computation
  const metrics = useMemo(() => {
    const total = departments.length
    const academic = departments.filter((d) => d.category === 'ACADEMIC').length
    const admin = departments.filter((d) => d.category === 'ADMINISTRATIVE').length
    const unassignedHod = departments.filter((d) => !d.head_of_department).length
    return { total, academic, admin, unassignedHod }
  }, [departments])

  // Filtered List
  const filteredDepartments = useMemo(() => {
    return departments.filter((dept) => {
      const query = searchQuery.toLowerCase().trim()
      const matchesSearch =
        !query ||
        dept.name.toLowerCase().includes(query) ||
        (dept.head_of_department_name && dept.head_of_department_name.toLowerCase().includes(query))

      const matchesTab = activeTab === 'ALL' || dept.category === activeTab
      return matchesSearch && matchesTab
    })
  }, [departments, searchQuery, activeTab])

  // Modal Handlers
  const handleOpenCreate = () => {
    setEditingDept(null)
    setFormData({
      name: '',
      category: activeTab === 'ADMINISTRATIVE' ? 'ADMINISTRATIVE' : 'ACADEMIC',
      head_of_department: '',
    })
    setFormError(null)
    setIsModalOpen(true)
  }

  const handleOpenEdit = (dept) => {
    setEditingDept(dept)
    setFormData({
      name: dept.name,
      category: dept.category || 'ACADEMIC',
      head_of_department: dept.head_of_department || '',
    })
    setFormError(null)
    setIsModalOpen(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!formData.name.trim()) {
      setFormError('Department name is required.')
      return
    }

    setSubmitting(true)
    setFormError(null)

    try {
      const payload = {
        name: formData.name.trim(),
        category: formData.category,
        head_of_department: formData.head_of_department || null,
      }

      if (editingDept) {
        await apiPatch(`/academics/departments/${editingDept.id}/`, payload)
      } else {
        await apiPost('/academics/departments/', payload)
      }

      setIsModalOpen(false)
      loadData()
    } catch (err) {
      setFormError(err?.data?.detail || err?.message || 'Unable to save department.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!deletingDept) return
    setDeleting(true)
    try {
      await apiDelete(`/academics/departments/${deletingDept.id}/`)
      setDeletingDept(null)
      loadData()
    } catch (err) {
      setError(err?.data?.detail || err?.message || 'Failed to delete department.')
      setDeletingDept(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="dept-mgr-container fade-in">
      {/* HEADER SECTION */}
      <header className="dept-mgr-header">
        <div className="dept-mgr-header__left">
          <div className="dept-mgr-breadcrumb">
            <Shield size={14} />
            <span>System Setup</span>
            <ChevronRight size={12} />
            <span className="active">Departments</span>
          </div>
          <h1 className="dept-mgr-title">Departments & Divisions</h1>
          <p className="dept-mgr-subtitle">
            Manage academic faculties, curriculum departments, and administrative cost divisions.
          </p>
        </div>

        <div className="dept-mgr-header__actions">
          <button
            className={`dept-mgr-btn-icon ${refreshing ? 'spinning' : ''}`}
            onClick={handleRefresh}
            disabled={loading || refreshing}
            title="Refresh department list"
          >
            <RefreshCw size={16} />
          </button>

          <button className="dept-mgr-btn-primary" onClick={handleOpenCreate}>
            <Plus size={16} />
            <span>Create Department</span>
          </button>
        </div>
      </header>

      {/* METRICS METRIC STRIP */}
      <section className="dept-mgr-metrics">
        <div className="dept-metric-card">
          <div className="dept-metric-icon neutral">
            <Building2 size={18} />
          </div>
          <div className="dept-metric-content">
            {loading ? <div className="animate-pulse" style={{width: '40px', height: '24px', background: 'var(--border-glass)', borderRadius: '4px'}}></div> : <span className="dept-metric-val">{metrics.total}</span>}
            <span className="dept-metric-label">Total Departments</span>
          </div>
        </div>

        <div className="dept-metric-card">
          <div className="dept-metric-icon academic">
            <GraduationCap size={18} />
          </div>
          <div className="dept-metric-content">
            {loading ? <div className="animate-pulse" style={{width: '40px', height: '24px', background: 'var(--border-glass)', borderRadius: '4px'}}></div> : <span className="dept-metric-val">{metrics.academic}</span>}
            <span className="dept-metric-label">Academic & Teaching</span>
          </div>
        </div>

        <div className="dept-metric-card">
          <div className="dept-metric-icon administrative">
            <Briefcase size={18} />
          </div>
          <div className="dept-metric-content">
            {loading ? <div className="animate-pulse" style={{width: '40px', height: '24px', background: 'var(--border-glass)', borderRadius: '4px'}}></div> : <span className="dept-metric-val">{metrics.admin}</span>}
            <span className="dept-metric-label">Administrative</span>
          </div>
        </div>

        <div className="dept-metric-card">
          <div className={`dept-metric-icon ${loading ? 'neutral' : metrics.unassignedHod > 0 ? 'warning' : 'complete'}`}>
            {loading ? <UserCheck size={18} /> : metrics.unassignedHod > 0 ? <AlertTriangle size={18} /> : <UserCheck size={18} />}
          </div>
          <div className="dept-metric-content">
            {loading ? <div className="animate-pulse" style={{width: '40px', height: '24px', background: 'var(--border-glass)', borderRadius: '4px'}}></div> : <span className="dept-metric-val">{metrics.unassignedHod}</span>}
            <span className="dept-metric-label">Unassigned Heads</span>
          </div>
        </div>
      </section>

      {/* FILTER BAR */}
      <div className="dept-mgr-toolbar">
        <div className="dept-mgr-search">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            placeholder="Search departments or heads of department..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button className="clear-search" onClick={() => setSearchQuery('')}>
              <X size={14} />
            </button>
          )}
        </div>

        <div className="dept-mgr-tabs">
          <button
            className={`dept-tab-btn ${activeTab === 'ALL' ? 'active' : ''}`}
            onClick={() => setActiveTab('ALL')}
          >
            All Units ({departments.length})
          </button>
          <button
            className={`dept-tab-btn ${activeTab === 'ACADEMIC' ? 'active' : ''}`}
            onClick={() => setActiveTab('ACADEMIC')}
          >
            <GraduationCap size={14} />
            Academic ({metrics.academic})
          </button>
          <button
            className={`dept-tab-btn ${activeTab === 'ADMINISTRATIVE' ? 'active' : ''}`}
            onClick={() => setActiveTab('ADMINISTRATIVE')}
          >
            <Briefcase size={14} />
            Administrative ({metrics.admin})
          </button>
        </div>
      </div>

      {/* MAIN GRID CONTENT */}
      {loading ? (
        <div className="dept-list-container">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="dept-list-row animate-pulse" style={{ borderBottom: '1px solid var(--border-glass)', background: 'transparent', padding: '16px' }}>
              <div style={{ width: '100%', height: '24px', background: 'var(--border-glass)', borderRadius: '4px' }}></div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="dept-mgr-error">
          <AlertTriangle size={24} />
          <span>{error}</span>
          <button onClick={handleRefresh}>Retry</button>
        </div>
      ) : filteredDepartments.length === 0 ? (
        <div className="dept-mgr-empty">
          <Building2 size={48} className="empty-icon" />
          <h3>No Departments Found</h3>
          <p>
            {searchQuery
              ? `No departments matching "${searchQuery}".`
              : activeTab !== 'ALL'
              ? `No ${activeTab.toLowerCase()} departments registered.`
              : 'No departments have been set up for this school yet.'}
          </p>
          <button className="dept-mgr-btn-primary" onClick={handleOpenCreate}>
            <Plus size={16} /> Create Department
          </button>
        </div>
      ) : (
        <div className="dept-list-container">
          {!isMobile && (
            <div className="dept-list-header">
              <div className="header-cell">Department Name</div>
              <div className="header-cell">Category</div>
              <div className="header-cell">Head of Department</div>
              <div className="header-cell">Staff</div>
              <div className="header-cell">Students/Ops</div>
              <div className="header-cell actions">Actions</div>
            </div>
          )}

          {filteredDepartments.map((dept) => {
            const isAcademic = dept.category === 'ACADEMIC'
            const hasHod = Boolean(dept.head_of_department_name && dept.head_of_department_name !== 'Unassigned')

            if (isMobile) {
              return (
                <div key={dept.id} className="dept-list-row mobile-row">
                  <div className="mobile-row-main">
                    <div className="mobile-row-info">
                      <div className="mobile-title-wrap">
                        <h3 className="dept-name">{dept.name}</h3>
                        <span className={`dept-dot ${isAcademic ? 'dot-academic' : 'dot-admin'}`} title={isAcademic ? 'Academic' : 'Administrative'}></span>
                      </div>
                      <div className="mobile-sub-info">
                        <span className={`hod-badge ${hasHod ? 'has-hod' : 'no-hod'}`}>
                          {hasHod ? <><UserCheck size={12} /> {dept.head_of_department_name}</> : <><AlertTriangle size={12} /> Unassigned</>}
                        </span>
                        <span className="count-badge"><Users size={12} /> {dept.staff_count ?? 0}</span>
                        {isAcademic ? (
                          <span className="count-badge"><BookOpen size={12} /> {dept.student_count ?? 0}</span>
                        ) : (
                          <span className="count-badge"><Briefcase size={12} /> Ops</span>
                        )}
                      </div>
                    </div>
                    <div className="mobile-row-actions">
                      <button className="mobile-action-btn edit" onClick={() => handleOpenEdit(dept)}><Edit2 size={16} /></button>
                      <button className="mobile-action-btn delete" onClick={() => setDeletingDept(dept)}><Trash2 size={16} /></button>
                    </div>
                  </div>
                </div>
              )
            }

            return (
              <div key={dept.id} className="dept-list-row desktop-row">
                <div className="list-cell title-cell">
                  <strong>{dept.name}</strong>
                </div>
                <div className="list-cell category-cell">
                  <span className={`dept-badge ${isAcademic ? 'badge-academic' : 'badge-admin'}`}>
                    {isAcademic ? <GraduationCap size={12} /> : <Briefcase size={12} />}
                    {isAcademic ? 'Academic' : 'Administrative'}
                  </span>
                </div>
                <div className="list-cell hod-cell">
                  <span className={`info-val ${hasHod ? 'has-hod' : 'no-hod'}`}>
                    {hasHod ? <><UserCheck size={13} /> {dept.head_of_department_name}</> : <><AlertTriangle size={13} /> Unassigned</>}
                  </span>
                </div>
                <div className="list-cell count-cell">
                  <div className="stat-pill"><Users size={14} /> <span>{dept.staff_count ?? 0}</span></div>
                </div>
                <div className="list-cell count-cell">
                  {isAcademic ? (
                    <div className="stat-pill"><BookOpen size={14} /> <span>{dept.student_count ?? 0}</span></div>
                  ) : (
                    <div className="stat-pill"><Briefcase size={14} /> <span>Operational</span></div>
                  )}
                </div>
                <div className="list-cell actions-cell">
                  <button className="dept-action-btn" onClick={() => handleOpenEdit(dept)} title="Edit"><Edit2 size={14} /></button>
                  <button className="dept-action-btn dept-action-btn--delete" onClick={() => setDeletingDept(dept)} title="Delete"><Trash2 size={14} /></button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      {isModalOpen && (
        <div className="dept-modal-backdrop fade-in" onClick={() => setIsModalOpen(false)}>
          <div className="dept-modal-card scale-in" onClick={(e) => e.stopPropagation()}>
            <div className="dept-modal-header">
              <h3>{editingDept ? 'Edit Department' : 'Create Department'}</h3>
              <button className="close-modal" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="dept-modal-form">
              {formError && (
                <div className="dept-modal-error">
                  <AlertTriangle size={16} />
                  <span>{formError}</span>
                </div>
              )}

              <div className="form-group">
                <label>Department Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Science & Computing or Finance & Accounts"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label>Department Category *</label>
                <div className="category-selector">
                  <label className={`category-option ${formData.category === 'ACADEMIC' ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="category"
                      value="ACADEMIC"
                      checked={formData.category === 'ACADEMIC'}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    />
                    <GraduationCap size={18} />
                    <div className="option-text">
                      <span className="title">Academic & Teaching</span>
                      <span className="desc">Owns curriculum, classes, and student grading.</span>
                    </div>
                  </label>

                  <label className={`category-option ${formData.category === 'ADMINISTRATIVE' ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="category"
                      value="ADMINISTRATIVE"
                      checked={formData.category === 'ADMINISTRATIVE'}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    />
                    <Briefcase size={18} />
                    <div className="option-text">
                      <span className="title">Administrative & Operational</span>
                      <span className="desc">Manages HR, finance, security, and non-teaching rosters.</span>
                    </div>
                  </label>
                </div>
              </div>

              <div className="form-group">
                <label>Head of Department (Optional)</label>
                <select
                  value={formData.head_of_department}
                  onChange={(e) => setFormData({ ...formData, head_of_department: e.target.value })}
                >
                  <option value="">-- Select Staff Member --</option>
                  {staffOptions.map((staff) => {
                    const name =
                      staff.full_name ||
                      (staff.user?.first_name ? `${staff.user.first_name} ${staff.user.last_name || ''}`.trim() : null) ||
                      (staff.user_first_name ? `${staff.user_first_name} ${staff.user_last_name || ''}`.trim() : null) ||
                      staff.employee_id ||
                      `Staff #${staff.id}`

                    const categoryLabel = staff.staff_category === 'TEACHING' ? 'Teaching' : staff.staff_category === 'NON_TEACHING' ? 'Non-Teaching' : 'Staff'

                    return (
                      <option key={staff.id} value={staff.id}>
                        {name} ({categoryLabel})
                      </option>
                    )
                  })}
                </select>
              </div>

              <div className="dept-modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={submitting}>
                  {submitting ? 'Saving...' : editingDept ? 'Update Department' : 'Create Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deletingDept && (
        <div className="dept-modal-backdrop fade-in" onClick={() => setDeletingDept(null)}>
          <div className="dept-modal-card dept-modal-card--danger scale-in" onClick={(e) => e.stopPropagation()}>
            <div className="dept-modal-header">
              <h3>Delete Department</h3>
              <button className="close-modal" onClick={() => setDeletingDept(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="dept-modal-form">
              <p style={{ color: 'var(--text-secondary, #94a3b8)', lineHeight: 1.6 }}>
                Are you sure you want to delete <strong style={{ color: '#fff' }}>{deletingDept.name}</strong>?
                This action cannot be undone.
              </p>
              <div className="dept-modal-actions" style={{ marginTop: '24px' }}>
                <button type="button" className="btn-secondary" onClick={() => setDeletingDept(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={handleDelete}
                  disabled={deleting}
                >
                  {deleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
