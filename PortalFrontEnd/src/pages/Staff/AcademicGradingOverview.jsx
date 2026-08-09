import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  RefreshCw,
  Search,
  CheckCircle2,
  Clock3,
  AlertCircle,
  Layers,
  BarChart3,
  Users,
  BookOpen,
  CalendarDays,
  Inbox,
  Shield
} from 'lucide-react'
import { useTitle } from '../../hooks/useTitle'
import { apiGet } from '../../api/auth/client'
import './AcademicGradingOverview.css'

const EMPTY_DATA = {
  active_year: 'N/A',
  active_term: 'N/A',
  summary: {
    total: 0,
    complete: 0,
    in_progress: 0,
    empty: 0,
    completion_pct: 0,
  },
  teachers: [],
  departments: [],
  forms: [],
}

const DEPT_LABELS = {
  JHS: 'JHS',
  LOWER_PRIMARY: 'Lower Primary',
  UPPER_PRIMARY: 'Upper Primary',
}

function getStatusLabel(status) {
  switch (status) {
    case 'COMPLETE':
      return 'Complete'
    case 'IN_PROGRESS':
      return 'In Progress'
    case 'EMPTY':
      return 'Not Started'
    default:
      return status || 'Pending'
  }
}

export default function AcademicGradingOverview() {
  useTitle('Academic Grading Oversight')

  const [selectedDepartment, setSelectedDepartment] = useState('ALL')
  const [selectedStatus, setSelectedStatus] = useState('ALL')
  const [selectedForm, setSelectedForm] = useState('ALL')
  const [searchQuery, setSearchQuery] = useState('')

  const [data, setData] = useState(EMPTY_DATA)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)

  const loadData = useCallback(async ({ showRefresh = false } = {}) => {
    if (showRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)

    try {
      const response = await apiGet('/admin/grading-overview/')
      setData({
        active_year: response.active_year || 'N/A',
        active_term: response.active_term || 'N/A',
        summary: response.summary || EMPTY_DATA.summary,
        teachers: response.teachers || [],
        departments: response.departments || [],
        forms: response.forms || [],
      })
    } catch (err) {
      setError(err?.data?.detail || err?.message || 'Failed to load grading overview.')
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

  const departments = useMemo(() => {
    return [...new Set(data.teachers.map((teacher) => teacher.department))]
  }, [data])

  const forms = useMemo(() => {
    return [...new Set(data.teachers.map((teacher) => teacher.form))]
  }, [data])

  const filteredTeachers = useMemo(() => {
    return data.teachers.filter((teacher) => {
      const query = searchQuery.trim().toLowerCase()
      const matchesSearch =
        !query ||
        teacher.name.toLowerCase().includes(query) ||
        teacher.subject.toLowerCase().includes(query) ||
        teacher.form.toLowerCase().includes(query)

      const matchesDept = selectedDepartment === 'ALL' || teacher.department === selectedDepartment
      const matchesStatus = selectedStatus === 'ALL' || teacher.status === selectedStatus
      const matchesForm = selectedForm === 'ALL' || teacher.form === selectedForm

      return matchesSearch && matchesDept && matchesStatus && matchesForm
    })
  }, [data, searchQuery, selectedDepartment, selectedStatus, selectedForm])

  return (
    <div className="vp-grading-container fade-in">
      <header className="vp-grading-header">
        <div className="vp-grading-title-group">
          <span className="vp-grading-badge"><Shield size={14} /> Executive Academic Oversight</span>
          <h1 className="vp-grading-title">School-wide Grading Completeness</h1>
          <p className="vp-grading-subtitle">
            Real-time term grade entry progress, teacher markbook submissions, and completion tracking.
          </p>
        </div>

        <div className="vp-grading-meta">
          <div className="meta-pill"><CalendarDays size={14} /> <span>Session: <strong>{data.active_year}</strong></span></div>
          <div className="meta-pill"><Layers size={14} /> <span>Term: <strong>{data.active_term}</strong></span></div>
          <button className={`vp-refresh-btn ${refreshing ? 'spinning' : ''}`} onClick={handleRefresh} disabled={loading || refreshing}>
            <RefreshCw size={14} /> <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* KPIS */}
      <section className="vp-grading-kpis">
        <div className="kpi-card">
          <span className="kpi-label">Total Assignments</span>
          <span className="kpi-val">{data.summary.total}</span>
          <span className="kpi-sub">Subject-class pairings</span>
        </div>
        <div className="kpi-card success">
          <span className="kpi-label">Fully Completed</span>
          <span className="kpi-val">{data.summary.complete}</span>
          <span className="kpi-sub">{data.summary.completion_pct}% completion</span>
        </div>
        <div className="kpi-card warning">
          <span className="kpi-label">In Progress</span>
          <span className="kpi-val">{data.summary.in_progress}</span>
          <span className="kpi-sub">Draft markbooks</span>
        </div>
        <div className="kpi-card danger">
          <span className="kpi-label">Not Started</span>
          <span className="kpi-val">{data.summary.empty}</span>
          <span className="kpi-sub">Pending entry</span>
        </div>
      </section>

      {/* FILTERS */}
      <div className="vp-grading-toolbar">
        <div className="search-box">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            placeholder="Search by teacher name, subject, or class form..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="filter-box">
          <select value={selectedDepartment} onChange={(e) => setSelectedDepartment(e.target.value)}>
            <option value="ALL">All Departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>{DEPT_LABELS[dept] || dept}</option>
            ))}
          </select>

          <select value={selectedForm} onChange={(e) => setSelectedForm(e.target.value)}>
            <option value="ALL">All Classes</option>
            {forms.map((form) => (
              <option key={form} value={form}>{form}</option>
            ))}
          </select>

          <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)}>
            <option value="ALL">All Statuses</option>
            <option value="COMPLETE">Complete</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="EMPTY">Not Started</option>
          </select>
        </div>
      </div>

      {/* TABLE */}
      {loading ? (
        <div className="vp-grading-loading">
          <div className="vp-spinner" />
          <p>Loading grading progress...</p>
        </div>
      ) : error ? (
        <div className="vp-grading-error">
          <AlertCircle size={24} />
          <span>{error}</span>
          <button onClick={handleRefresh}>Retry</button>
        </div>
      ) : filteredTeachers.length === 0 ? (
        <div className="vp-grading-empty">
          <Inbox size={48} />
          <h3>No Records Found</h3>
          <p>No teacher markbook entries matching your filter criteria.</p>
        </div>
      ) : (
        <div className="vp-grading-table-wrap">
          <table className="vp-grading-table">
            <thead>
              <tr>
                <th>Teacher</th>
                <th>Subject</th>
                <th>Class Form</th>
                <th>Department</th>
                <th>Status</th>
                <th>Completion Progress</th>
              </tr>
            </thead>
            <tbody>
              {filteredTeachers.map((t) => (
                <tr key={t.id}>
                  <td className="cell-bold">{t.name}</td>
                  <td className="cell-subject">{t.subject}</td>
                  <td>{t.form}</td>
                  <td><span className="dept-tag">{DEPT_LABELS[t.department] || t.department}</span></td>
                  <td>
                    <span className={`status-badge status-${t.status?.toLowerCase()}`}>
                      {getStatusLabel(t.status)}
                    </span>
                  </td>
                  <td>
                    <div className="progress-bar-wrap">
                      <div className="progress-bar-fill" style={{ width: `${t.completion_pct || 0}%` }} />
                      <span className="progress-pct">{t.completion_pct || 0}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
