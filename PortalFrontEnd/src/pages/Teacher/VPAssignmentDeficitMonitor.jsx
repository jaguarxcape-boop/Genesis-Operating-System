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
import './VPAssignmentDeficitMonitor.css'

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
  deficits: [],
  departments: [],
  forms: [],
  filter_options: {
    departments: [],
    forms: [],
  },
}

const DEPT_LABELS = {
  JHS: 'JHS',
  LOWER_PRIMARY: 'Lower Primary',
  UPPER_PRIMARY: 'Upper Primary',
}

function getStatusLabel(status) {
  switch (status) {
    case 'COVERED':
      return 'Covered'
    case 'MISSING_ASSIGNMENT':
      return 'Missing'
    case 'INACTIVE_TEACHER':
      return 'Inactive Teacher'
    default:
      return status
  }
}

function getStatusClass(status) {
  switch (status) {
    case 'COVERED':
      return 'badge--complete'
    case 'INACTIVE_TEACHER':
      return 'badge--progress'
    case 'MISSING_ASSIGNMENT':
      return 'badge--empty'
    default:
      return ''
  }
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

function CoverageCard({ summary }) {
  const coverage = Number(summary.coverage_pct || 0)
  const assignedWidth = summary.expected ? (summary.assigned / summary.expected) * 100 : 0
  const deficitWidth = summary.expected ? (summary.deficit / summary.expected) * 100 : 0

  return (
    <div className="progress-card">
      <div className="progress-card__left">
        <span className="progress-pct">
          {coverage.toFixed(1)}<span className="progress-pct__sym">%</span>
        </span>
        <span className="progress-card__label">Coverage</span>
      </div>
      <div className="progress-card__right">
        <div className="progress-track">
          <div className="progress-fill progress-fill--complete" style={{ width: `${assignedWidth}%` }} />
          <div className="progress-fill progress-fill--progress" style={{ width: `${deficitWidth}%` }} />
        </div>
        <div className="progress-legend">
          <span className="legend-dot legend-dot--complete" />
          <span className="legend-text">{summary.assigned} Covered Assignments</span>
          <span className="legend-dot legend-dot--progress" />
          <span className="legend-text">{summary.deficit} Missing Assignments</span>
          <span className="legend-dot legend-dot--empty" />
          <span className="legend-text">{summary.affected_students} Affected Students</span>
        </div>
      </div>
    </div>
  )
}

function StatusBadge({ status }) {
  return <span className={`status-badge ${getStatusClass(status)}`}>{getStatusLabel(status)}</span>
}

function TableSkeleton() {
  return (
    <div className="skeleton-wrapper">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="skeleton-row">
          <div className="skeleton-block skeleton-block--wide" />
          <div className="skeleton-block skeleton-block--medium" />
          <div className="skeleton-block skeleton-block--small" />
          <div className="skeleton-block skeleton-block--small" />
        </div>
      ))}
    </div>
  )
}

function EmptyState({ message = 'No assignment rows match the current filters.' }) {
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
          <span>Department Coverage</span>
        </div>
        <EmptyState message="No department data available." />
      </div>
    )
  }

  return (
    <div className="dept-panel">
      <div className="panel-header">
        <BarChart3 size={16} />
        <span>Department Coverage</span>
      </div>
      <div className="dept-list">
        {departments.map((dept) => {
          const coverage = Number(dept.coverage_pct || 0)

          return (
            <div key={dept.name} className="dept-row">
              <div className="dept-row__top">
                <span className="dept-name">{DEPT_LABELS[dept.name] || dept.name}</span>
                <span className="dept-pct">{coverage.toFixed(0)}%</span>
              </div>
              <div className="dept-row__sub">
                {dept.assigned}/{dept.expected} covered
              </div>
              <div className="dept-track">
                <div className="dept-fill" style={{ width: `${coverage}%` }} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function VPAssignmentDeficitMonitor() {
  useTitle('Assignment Deficits')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [data, setData] = useState(EMPTY_DATA)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDepartment, setSelectedDepartment] = useState('ALL')
  const [selectedStatus, setSelectedStatus] = useState('DEFICIT')
  const [selectedForm, setSelectedForm] = useState('ALL')
  const [refreshing, setRefreshing] = useState(false)

  const loadAssignmentDeficits = useCallback(async ({ showRefresh = false } = {}) => {
    if (showRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)

    try {
      const params = new URLSearchParams()
      if (selectedDepartment !== 'ALL') params.set('department_id', selectedDepartment)
      if (selectedForm !== 'ALL') params.set('form_id', selectedForm)
      const query = params.toString()
      const response = await apiGet(`/teacher/vp-assignment-deficits/${query ? `?${query}` : ''}`)

      // Guard against unexpected server shapes to avoid rendering "partial" tables.
      const serverSummary = response?.summary || {}

      setData({
        ...EMPTY_DATA,
        ...response,
        summary: {
          ...EMPTY_DATA.summary,
          ...serverSummary,
        },
        deficits: response?.deficits || [],
        departments: response?.departments || [],
        forms: response?.forms || [],
        filter_options: {
          ...EMPTY_DATA.filter_options,
          ...(response?.filter_options || {}),
        },
      })
    } catch (err) {
      setError(err?.data?.detail || err?.message || 'Unable to load assignment deficits.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [selectedDepartment, selectedForm])

  useEffect(() => {
    loadAssignmentDeficits()
  }, [loadAssignmentDeficits])

  const departments = useMemo(() => {
    return data.filter_options?.departments || []
  }, [data])

  const formOptions = useMemo(() => {
    const options = data.filter_options?.forms || []
    if (selectedDepartment === 'ALL') return options
    return options.filter((form) => String(form.department_id || '') === selectedDepartment)
  }, [data, selectedDepartment])

  const filteredRows = useMemo(() => {
    if (!data?.deficits) return []
    return data.deficits.filter((row) => {
      const query = searchQuery.toLowerCase()
      const teacherName = row.teacher?.name || ''
      const matchesSearch =
        !query ||
        row.subject?.toLowerCase().includes(query) ||
        row.subject_code?.toLowerCase().includes(query) ||
        row.form?.toLowerCase().includes(query) ||
        teacherName.toLowerCase().includes(query)
      const matchesDept = selectedDepartment === 'ALL' || String(row.department_id || '') === selectedDepartment
      const matchesStatus =
        selectedStatus === 'ALL' ||
        (selectedStatus === 'DEFICIT' && row.status !== 'COVERED') ||
        row.status === selectedStatus

      return matchesSearch && matchesDept && matchesStatus
    })
  }, [data, searchQuery, selectedDepartment, selectedStatus])

  function handleDepartmentChange(event) {
    setSelectedDepartment(event.target.value)
    setSelectedForm('ALL')
  }

  function handleRefresh() {
    loadAssignmentDeficits({ showRefresh: true })
  }

  const statusButtons = [
    { value: 'DEFICIT', label: 'Deficits' },
    { value: 'MISSING_ASSIGNMENT', label: 'Missing' },
    { value: 'INACTIVE_TEACHER', label: 'Inactive' },
    { value: 'ALL', label: 'All' },
  ]

  return (
    <div className="vp-grading-page">
      <header className="vp-header">
        <div className="vp-header__left">
          <div className="vp-header__title-group">
            <h1 className="vp-header__title">
              <ClipboardList size={22} className="vp-header__title-icon" />
              Assignment Deficits
            </h1>
            <p className="vp-header__subtitle">Track subject-class combinations that still need active teacher coverage.</p>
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
        <KpiCard icon={Layers} value={data.summary.expected} label="Expected Assignments" accent="neutral" />
        <KpiCard icon={CheckCircle2} value={data.summary.assigned} label="Covered Assignments" accent="complete" />
        <KpiCard icon={AlertCircle} value={data.summary.deficit} label="Missing Assignments" accent="progress" />
        <KpiCard icon={Users} value={data.summary.affected_students} label="Affected Students" accent="empty" />
      </section>

      <CoverageCard summary={data.summary} />

      <div className="filters-row">
        <div className="filter-search">
          <Search size={14} className="filter-search__icon" />
          <input
            className="filter-search__input"
            type="text"
            placeholder="Search subject, form, or teacher..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
        </div>

        <select className="filter-select" value={selectedDepartment} onChange={handleDepartmentChange}>
          <option value="ALL">All Departments</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {DEPT_LABELS[department.name] || department.name}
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
          {formOptions.map((form) => (
            <option key={form.id} value={form.id}>
              {form.name}
            </option>
          ))}
        </select>
      </div>

      <div className="main-content">
        <div className="table-card">
          <div className="table-card__header">
            <Users size={15} />
            <span>Subject Assignment Coverage</span>
            <span className="table-count">
              {filteredRows.length} of {data.deficits.length}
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
                    <th>Department</th>
                    <th>Form</th>
                    <th>Subject</th>
                    <th className="col-num">Enrolled</th>
                    <th>Assigned Teacher</th>
                    <th>Status</th>
                    <th className="col-num">Qualified Teachers</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="td-empty">
                        <EmptyState />
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => (
                      <tr key={row.id} className="table-row">
                        <td>
                          <span className="dept-tag">{DEPT_LABELS[row.department] || row.department}</span>
                        </td>
                        <td>
                          <div className="tag-list">
                            <span className="mini-tag">{row.form}</span>
                          </div>
                        </td>
                        <td>
                          <div className="teacher-meta">
                            <span className="teacher-name">{row.subject}</span>
                            <span className="teacher-id">{row.subject_code}</span>
                          </div>
                        </td>
                        <td className="col-num">
                          <span className="num">{row.student_count}</span>
                        </td>
                        <td>
                          {row.teacher ? (
                            <div className="teacher-meta">
                              <span className="teacher-name">{row.teacher.name}</span>
                              <span className="teacher-id">{row.teacher.employee_id || row.teacher.status}</span>
                            </div>
                          ) : (
                            <span className="mini-tag">Unassigned</span>
                          )}
                        </td>
                        <td>
                          <StatusBadge status={row.status} />
                        </td>
                        <td className="col-num">
                          <span className="num">{row.eligible_teacher_count}</span>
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
