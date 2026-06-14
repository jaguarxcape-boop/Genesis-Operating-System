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
} from 'lucide-react'
import { useTitle } from '../../hooks/useTitle'
import { apiGet } from '../../api/auth/client'
import './VPGradingOverview.css'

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
    case 'NOT_STARTED':
      return 'Not Started'
    default:
      return status
  }
}

function getStatusClass(status) {
  switch (status) {
    case 'COMPLETE':
      return 'badge--complete'
    case 'IN_PROGRESS':
      return 'badge--progress'
    case 'NOT_STARTED':
      return 'badge--empty'
    default:
      return ''
  }
}

function calculateCompletion(complete, total) {
  if (!total) return 0
  return Math.round((complete / total) * 100)
}

function getInitials(name) {
  return name
    .split(' ')
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()
}

function formatDate(iso) {
  if (!iso) return '-'
  const date = new Date(iso)
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function formatTime(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

function KpiCard({ icon, value, label, accent }) {
  const KpiIcon = icon

  return (
    <div className={`kpi-card kpi-card--${accent}`}>
      <div className="kpi-card__icon">
        <KpiIcon size={18} />
      </div>
      <div className="kpi-card__body">
        <span className="kpi-card__value">{value}</span>
        <span className="kpi-card__label">{label}</span>
      </div>
    </div>
  )
}

function ProgressCard({ summary }) {
  const { total, complete, in_progress, empty, completion_pct } = summary
  const completeWidth = total ? (complete / total) * 100 : 0
  const progressWidth = total ? (in_progress / total) * 100 : 0
  const formattedPct = Number(completion_pct || 0).toFixed(1)

  return (
    <div className="progress-card">
      <div className="progress-card__left">
        <span className="progress-pct">
          {formattedPct}<span className="progress-pct__sym">%</span>
        </span>
        <span className="progress-card__label">Overall Completion</span>
      </div>
      <div className="progress-card__right">
        <div className="progress-track">
          <div className="progress-fill progress-fill--complete" style={{ width: `${completeWidth}%` }} />
          <div className="progress-fill progress-fill--progress" style={{ width: `${progressWidth}%` }} />
        </div>
        <div className="progress-legend">
          <span className="legend-dot legend-dot--complete" />
          <span className="legend-text">{complete} Complete</span>
          <span className="legend-dot legend-dot--progress" />
          <span className="legend-text">{in_progress} In Progress</span>
          <span className="legend-dot legend-dot--empty" />
          <span className="legend-text">{empty} Not Started</span>
        </div>
      </div>
    </div>
  )
}

function StatusBadge({ status }) {
  return <span className={`status-badge ${getStatusClass(status)}`}>{getStatusLabel(status)}</span>
}

function AvatarCell({ name, employeeId }) {
  return (
    <div className="teacher-cell">
      <div className="teacher-avatar">{getInitials(name)}</div>
      <div className="teacher-meta">
        <span className="teacher-name">{name}</span>
        <span className="teacher-id">{employeeId}</span>
      </div>
    </div>
  )
}

function TableSkeleton() {
  return (
    <div className="skeleton-wrapper">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="skeleton-row">
          <div className="skeleton-block skeleton-block--avatar" />
          <div className="skeleton-block skeleton-block--wide" />
          <div className="skeleton-block skeleton-block--medium" />
          <div className="skeleton-block skeleton-block--small" />
          <div className="skeleton-block skeleton-block--small" />
        </div>
      ))}
    </div>
  )
}

function EmptyState({ message = 'No teachers match the current filters.' }) {
  return (
    <div className="empty-state">
      <Inbox size={32} className="empty-state__icon" />
      <p className="empty-state__text">{message}</p>
    </div>
  )
}

function DepartmentPanel({ departments }) {
  if (!departments || departments.length === 0) {
    return (
      <div className="dept-panel">
        <div className="panel-header">
          <BarChart3 size={16} />
          <span>Department Breakdown</span>
        </div>
        <EmptyState message="No department data available." />
      </div>
    )
  }

  return (
    <div className="dept-panel">
      <div className="panel-header">
        <BarChart3 size={16} />
        <span>Department Breakdown</span>
      </div>
      <div className="dept-list">
        {departments.map((dept) => {
          const completion = dept.completion_pct ?? calculateCompletion(dept.complete, dept.total)

          return (
            <div key={dept.name} className="dept-row">
              <div className="dept-row__top">
                <span className="dept-name">{DEPT_LABELS[dept.name] || dept.name}</span>
                <span className="dept-pct">{completion.toFixed(0)}%</span>
              </div>
              <div className="dept-row__sub">
                {dept.complete}/{dept.total} sheets
              </div>
              <div className="dept-track">
                <div className="dept-fill" style={{ width: `${completion}%` }} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function VPGradingOverview() {
  useTitle('Grading Monitor')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [data, setData] = useState(EMPTY_DATA)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDepartment, setSelectedDepartment] = useState('ALL')
  const [selectedStatus, setSelectedStatus] = useState('ALL')
  const [selectedForm, setSelectedForm] = useState('ALL')
  const [refreshing, setRefreshing] = useState(false)

  const loadGradingMonitor = useCallback(async ({ showRefresh = false } = {}) => {
    if (showRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)

    try {
      const response = await apiGet('/teacher/vp-grading-monitor/')
      setData({
        ...EMPTY_DATA,
        ...response,
        summary: {
          ...EMPTY_DATA.summary,
          ...(response.summary || {}),
        },
        teachers: response.teachers || [],
        departments: response.departments || [],
        forms: response.forms || [],
      })
    } catch (err) {
      setError(err.data?.detail || err.message || 'Unable to load grading monitor.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadGradingMonitor()
  }, [loadGradingMonitor])

  const departments = useMemo(() => {
    if (!data?.teachers) return []
    return [...new Set(data.teachers.map((teacher) => teacher.department))]
  }, [data])

  const filteredTeachers = useMemo(() => {
    if (!data?.teachers) return []
    return data.teachers.filter((teacher) => {
      const query = searchQuery.trim().toLowerCase()
      const subjects = teacher.subjects || []
      const forms = teacher.forms || []
      const matchesSearch =
        !query ||
        teacher.name?.toLowerCase().includes(query) ||
        [...subjects, teacher.employee_id].some(val => val?.toLowerCase().includes(query))
        
      const matchesDept = selectedDepartment === 'ALL' || teacher.department === selectedDepartment
      const matchesStatus = selectedStatus === 'ALL' || teacher.status === selectedStatus
      const matchesForm = selectedForm === 'ALL' || forms.includes(selectedForm)
      return matchesSearch && matchesDept && matchesStatus && matchesForm
    })
  }, [data, searchQuery, selectedDepartment, selectedStatus, selectedForm])

  function handleRefresh() {
    loadGradingMonitor({ showRefresh: true })
  }

  const statusButtons = [
    { value: 'ALL', label: 'All' },
    { value: 'COMPLETE', label: 'Complete' },
    { value: 'IN_PROGRESS', label: 'In Progress' },
    { value: 'NOT_STARTED', label: 'Not Started' },
  ]

  return (
    <div className="vp-grading-page">
      <header className="vp-header">
        <div className="vp-header__left">
          <div className="vp-header__title-group">
            <h1 className="vp-header__title">
              <BookOpen size={22} className="vp-header__title-icon" />
              Grading Monitor
            </h1>
            <p className="vp-header__subtitle">Track teacher grade submissions for the active academic term.</p>
          </div>
        </div>
        <div className="vp-header__right">
          <div className="term-pill">
            <CalendarDays size={13} />
            <span className="term-pill__year">{data.active_year}</span>
            <span className="term-pill__sep">.</span>
            <span className="term-pill__term">{data.active_term}</span>
          </div>
          <button
            className={`refresh-btn ${refreshing ? 'refresh-btn--spinning' : ''}`}
            onClick={handleRefresh}
            title="Refresh data"
            disabled={loading || refreshing}
          >
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <section className="kpi-row">
        <KpiCard icon={Layers} value={data.summary.total} label="Total Sheets" accent="neutral" />
        <KpiCard icon={CheckCircle2} value={data.summary.complete} label="Complete" accent="complete" />
        <KpiCard icon={Clock3} value={data.summary.in_progress} label="In Progress" accent="progress" />
        <KpiCard icon={AlertCircle} value={data.summary.empty} label="Not Started" accent="empty" />
      </section>

      <ProgressCard summary={data.summary} />

      <div className="filters-row">
        <div className="filter-search">
          <Search size={14} className="filter-search__icon" />
          <input
            className="filter-search__input"
            type="text"
            placeholder="Search teacher, ID, or subject..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
        </div>

        <select className="filter-select" value={selectedDepartment} onChange={(event) => setSelectedDepartment(event.target.value)}>
          <option value="ALL">All Departments</option>
          {departments.map((department) => (
            <option key={department} value={department}>
              {DEPT_LABELS[department] || department}
            </option>
          ))}
        </select>

        <div className="segmented-control">
          {statusButtons.map((button) => (
            <button
              key={button.value}
              type="button"
              className={`seg-btn ${selectedStatus === button.value ? 'seg-btn--active' : ''}`}
              onClick={() => setSelectedStatus(button.value)}
            >
              {button.label}
            </button>
          ))}
        </div>

        <select className="filter-select" value={selectedForm} onChange={(event) => setSelectedForm(event.target.value)}>
          <option value="ALL">All Forms</option>
          {data.forms.map((form) => (
            <option key={form} value={form}>
              {form}
            </option>
          ))}
        </select>
      </div>

      <div className="main-content">
        <div className="table-card">
          <div className="table-card__header">
            <Users size={15} />
            <span>Teacher Submissions</span>
            <span className="table-count">
              {filteredTeachers.length} of {data.teachers.length}
            </span>
          </div>

          {loading ? (
            <TableSkeleton />
          ) : error ? (
            <EmptyState message={`Failed to load data: ${error}`} />
          ) : (
            <div className="table-scroll">
              <table className="submission-table">
                <thead>
                  <tr>
                    <th>Teacher</th>
                    <th>Department</th>
                    <th>Classes</th>
                    <th>Subjects</th>
                    <th className="col-num">Complete</th>
                    <th className="col-num">In Progress</th>
                    <th className="col-num">Not Started</th>
                    <th>Last Submission</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTeachers.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="td-empty">
                        <EmptyState />
                      </td>
                    </tr>
                  ) : (
                    filteredTeachers.map((teacher) => (
                      <tr key={teacher.uuid} className="table-row">
                        <td>
                          <AvatarCell name={teacher.name} employeeId={teacher.employee_id} />
                        </td>
                        <td>
                          <span className="dept-tag">{DEPT_LABELS[teacher.department] || teacher.department}</span>
                        </td>
                        <td>
                          <div className="tag-list">
                            {(teacher.forms || []).map((form) => (
                              <span key={form} className="mini-tag">
                                {form}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>
                          <div className="tag-list">
                            {(teacher.subjects || []).map((subject) => (
                              <span key={subject} className="mini-tag mini-tag--subject">
                                {subject}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="col-num">
                          <span className="num num--complete">{teacher.complete}</span>
                        </td>
                        <td className="col-num">
                          <span className="num num--progress">{teacher.in_progress}</span>
                        </td>
                        <td className="col-num">
                          <span className="num num--empty">{teacher.empty}</span>
                        </td>
                        <td>
                          <div className="date-cell">
                            <span className="date-cell__date">{formatDate(teacher.last_submitted_at)}</span>
                            {teacher.last_submitted_at && <span className="date-cell__time">{formatTime(teacher.last_submitted_at)}</span>}
                          </div>
                        </td>
                        <td>
                          <StatusBadge status={teacher.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <DepartmentPanel departments={data.departments} />
      </div>
    </div>
  )
}
