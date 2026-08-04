import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Inbox,
  Layers,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react'
import { apiGet } from '../../api/auth/client'
import { useTitle } from '../../hooks/useTitle'
import './AssignmentDeficitMonitor.css'

const EMPTY_DATA = {
  active_year: 'N/A',
  active_term: 'N/A',
  summary: {
    expected: 0,
    assigned: 0,
    deficit: 0,
    missing: 0,
    inactive_teacher: 0,
    coverage_pct: 0,
    affected_students: 0,
  },
  form_tutor_summary: {
    expected: 0,
    assigned: 0,
    deficit: 0,
    missing: 0,
    inactive_teacher: 0,
    coverage_pct: 0,
    affected_students: 0,
  },
  deficits: [],
  form_tutor_deficits: [],
  departments: [],
  forms: [],
  filter_options: {
    departments: [],
    forms: [],
  },
}

function StatusBadge({ status }) {
  if (status === 'STAFFED') {
    return <span className="vp-deficit-badge vp-deficit-badge--staffed"><CheckCircle2 size={12} /> Staffed & Active</span>
  }
  return <span className="vp-deficit-badge vp-deficit-badge--deficit"><AlertCircle size={12} /> Unassigned (Deficit)</span>
}

export default function AssignmentDeficitMonitor() {
  useTitle('Assignment Deficit Monitor')

  const [activeTab, setActiveTab] = useState('subject')
  const [selectedDepartment, setSelectedDepartment] = useState('ALL')
  const [selectedForm, setSelectedForm] = useState('ALL')
  const [selectedStatus, setSelectedStatus] = useState('ALL')
  const [searchQuery, setSearchQuery] = useState('')

  const [data, setData] = useState(EMPTY_DATA)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)

  const loadDeficits = useCallback(async ({ showRefresh = false } = {}) => {
    if (showRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)

    try {
      const response = await apiGet('/admin/assignment-deficits/')
      setData(response || EMPTY_DATA)
    } catch (err) {
      setError(err?.data?.detail || err?.message || 'Unable to load assignment deficits.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadDeficits()
  }, [loadDeficits])

  const handleRefresh = () => {
    loadDeficits({ showRefresh: true })
  }

  const isSubjectTab = activeTab === 'subject'
  const summary = isSubjectTab ? data.summary : data.form_tutor_summary
  const rawList = isSubjectTab ? data.deficits : data.form_tutor_deficits

  const filterableForms = useMemo(() => {
    const options = data.filter_options?.forms || []
    if (selectedDepartment === 'ALL') return options
    return options.filter((form) => String(form.department_id || '') === selectedDepartment)
  }, [data, selectedDepartment])

  const filteredRows = useMemo(() => {
    return (rawList || []).filter((row) => {
      const query = searchQuery.trim().toLowerCase()
      const matchesSearch =
        !query ||
        row.form_name?.toLowerCase().includes(query) ||
        row.subject_name?.toLowerCase().includes(query) ||
        row.assigned_teacher_name?.toLowerCase().includes(query)

      const matchesDept = selectedDepartment === 'ALL' || String(row.department_id || '') === selectedDepartment
      const matchesForm = selectedForm === 'ALL' || String(row.form_id || '') === selectedForm
      const matchesStatus = selectedStatus === 'ALL' || row.status === selectedStatus

      return matchesSearch && matchesDept && matchesForm && matchesStatus
    })
  }, [rawList, searchQuery, selectedDepartment, selectedForm, selectedStatus])

  return (
    <div className="vp-deficit-container fade-in">
      <header className="vp-deficit-header">
        <div className="vp-deficit-header__main">
          <div className="vp-deficit-title-wrap">
            <span className="vp-deficit-eyebrow"><BarChart3 size={14} /> Executive Academic Oversight</span>
            <h1 className="vp-deficit-title">Staff Assignment Deficits</h1>
            <p className="vp-deficit-subtitle">
              {isSubjectTab
                ? 'Track subject-teacher allocations and clear unstaffed subject deficits across all classes.'
                : 'Monitor form tutor placements and resolve unassigned form masters across the institution.'}
            </p>
          </div>

          <div className="vp-deficit-meta">
            <div className="meta-item"><CalendarDays size={14} /> <span>Year: <strong>{data.active_year}</strong></span></div>
            <div className="meta-item"><Layers size={14} /> <span>Term: <strong>{data.active_term}</strong></span></div>
            <button className={`vp-deficit-refresh ${refreshing ? 'spinning' : ''}`} onClick={handleRefresh} disabled={loading || refreshing}>
              <RefreshCw size={14} /> <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="vp-deficit-tabs">
          <button className={`tab-btn ${activeTab === 'subject' ? 'active' : ''}`} onClick={() => setActiveTab('subject')}>
            <ClipboardList size={16} /> <span>Subject Teachers ({data.summary?.deficit || 0} Deficits)</span>
          </button>
          <button className={`tab-btn ${activeTab === 'form' ? 'active' : ''}`} onClick={() => setActiveTab('form')}>
            <Users size={16} /> <span>Form Tutors ({data.form_tutor_summary?.deficit || 0} Deficits)</span>
          </button>
        </div>
      </header>

      {/* METRIC CARDS */}
      <section className="vp-deficit-kpis">
        <div className="kpi-card">
          <span className="kpi-label">Total Required</span>
          <span className="kpi-val">{summary?.expected || 0}</span>
          <span className="kpi-sub">Mandatory positions</span>
        </div>
        <div className="kpi-card success">
          <span className="kpi-label">Fully Staffed</span>
          <span className="kpi-val">{summary?.assigned || 0}</span>
          <span className="kpi-sub">{summary?.coverage_pct || 0}% coverage</span>
        </div>
        <div className="kpi-card warning">
          <span className="kpi-label">Unassigned Deficits</span>
          <span className="kpi-val">{summary?.deficit || 0}</span>
          <span className="kpi-sub">Positions requiring teachers</span>
        </div>
        <div className="kpi-card danger">
          <span className="kpi-label">Impacted Students</span>
          <span className="kpi-val">{summary?.affected_students || 0}</span>
          <span className="kpi-sub">Students without teacher</span>
        </div>
      </section>

      {/* TOOLBAR */}
      <div className="vp-deficit-toolbar">
        <div className="search-wrap">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            placeholder="Search by class form, subject name, or teacher..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="filter-group">
          <select value={selectedDepartment} onChange={(e) => { setSelectedDepartment(e.target.value); setSelectedForm('ALL'); }}>
            <option value="ALL">All Departments</option>
            {(data.filter_options?.departments || []).map((d) => (
              <option key={d.id} value={String(d.id)}>{d.name}</option>
            ))}
          </select>

          <select value={selectedForm} onChange={(e) => setSelectedForm(e.target.value)}>
            <option value="ALL">All Class Forms</option>
            {filterableForms.map((f) => (
              <option key={f.id} value={String(f.id)}>{f.name}</option>
            ))}
          </select>

          <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)}>
            <option value="ALL">All Placement Statuses</option>
            <option value="DEFICIT">Unassigned Deficits</option>
            <option value="STAFFED">Staffed & Active</option>
          </select>
        </div>
      </div>

      {/* TABLE DATA */}
      {loading ? (
        <div className="vp-deficit-loading">
          <div className="vp-spinner" />
          <p>Loading assignment deficit audit...</p>
        </div>
      ) : error ? (
        <div className="vp-deficit-error">
          <AlertCircle size={24} />
          <span>{error}</span>
          <button onClick={handleRefresh}>Retry Audit</button>
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="vp-deficit-empty">
          <Inbox size={48} />
          <h3>No Assignment Deficits Found</h3>
          <p>All positions matching your filter criteria are fully staffed and assigned.</p>
        </div>
      ) : (
        <div className="vp-deficit-table-wrap">
          <table className="vp-deficit-table">
            <thead>
              <tr>
                <th>Class Form</th>
                {isSubjectTab && <th>Subject</th>}
                <th>Department</th>
                <th>Placement Status</th>
                <th>Assigned Teacher</th>
                <th>Students Impacted</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row) => (
                <tr key={row.id}>
                  <td className="cell-highlight">{row.form_name}</td>
                  {isSubjectTab && <td className="cell-subject">{row.subject_name}</td>}
                  <td>{row.department_name}</td>
                  <td><StatusBadge status={row.status} /></td>
                  <td>
                    {row.assigned_teacher_name ? (
                      <span className="teacher-name">{row.assigned_teacher_name}</span>
                    ) : (
                      <span className="no-teacher">Unassigned Teacher</span>
                    )}
                  </td>
                  <td><strong>{row.affected_students || 0}</strong> students</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
