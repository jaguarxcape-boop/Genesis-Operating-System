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

const DEPT_LABELS = {
  JHS: 'JHS',
  LOWER_PRIMARY: 'Lower Primary',
  UPPER_PRIMARY: 'Upper Primary',
}

function getStatusLabel(status) {
  switch (status) {
    case 'COVERED': return 'Staffed & Active'
    case 'MISSING_ASSIGNMENT': return 'Unassigned (Deficit)'
    case 'INACTIVE_TEACHER': return 'Inactive Faculty'
    default: return status
  }
}

function getStatusClass(status) {
  switch (status) {
    case 'COVERED': return 'covered'
    case 'INACTIVE_TEACHER': return 'inactive'
    case 'MISSING_ASSIGNMENT': return 'missing'
    default: return ''
  }
}

function KpiCard({ icon, value, label, accent }) {
  const KpiIcon = icon
  return (
    <div className="deficit-kpi-card">
      <div className="deficit-kpi-header">
        <div className={`deficit-kpi-icon ${accent}`}>
          <KpiIcon size={18} />
        </div>
      </div>
      <div className="deficit-kpi-body">
        <span className="deficit-kpi-val">{value}</span>
        <span className="deficit-kpi-label">{label}</span>
      </div>
    </div>
  )
}

function CoverageCard({ summary }) {
  const coverage = Number(summary.coverage_pct || 0)
  const isHealthy = coverage >= 95
  const isWarning = coverage >= 80 && coverage < 95
  const badgeClass = isHealthy ? 'healthy' : isWarning ? 'warning' : 'critical'
  const badgeText = isHealthy ? 'Healthy Coverage' : isWarning ? 'Attention Required' : 'Critical Deficit'
  const circumference = 2 * Math.PI * 74
  const strokeDashoffset = circumference - (coverage / 100) * circumference

  return (
    <div className="deficit-health-card">
      <div className="deficit-health-circle">
        <div className="deficit-progress-ring">
          <svg viewBox="0 0 160 160">
            <circle className="deficit-progress-track" cx="80" cy="80" r="74" />
            <circle 
              className={`deficit-progress-fill ${badgeClass}`} 
              cx="80" cy="80" r="74" 
              style={{ strokeDasharray: circumference, strokeDashoffset }} 
            />
          </svg>
          <div className="deficit-health-center">
            <span className="deficit-health-pct">{coverage.toFixed(0)}%</span>
            <span className="deficit-health-label">Staffing Coverage</span>
          </div>
        </div>
        <div className={`deficit-health-badge ${badgeClass}`}>{badgeText}</div>
      </div>
      <div className="deficit-health-stats">
        <div className="deficit-stat-group">
          <span className="deficit-stat-value">{summary.expected}</span>
          <span className="deficit-stat-title">Total Required</span>
        </div>
        <div className="deficit-stat-group">
          <span className="deficit-stat-value">{summary.assigned}</span>
          <span className="deficit-stat-title">Fully Staffed</span>
        </div>
        <div className="deficit-stat-group">
          <span className="deficit-stat-value">{summary.deficit}</span>
          <span className="deficit-stat-title">Unassigned Deficits</span>
        </div>
        <div className="deficit-stat-group">
          <span className="deficit-stat-value">{summary.affected_students}</span>
          <span className="deficit-stat-title">Impacted Students</span>
        </div>
      </div>
    </div>
  )
}

function StatusBadge({ status }) {
  return (
    <div className={`deficit-status-badge ${getStatusClass(status)}`}>
      <div className="deficit-status-dot" />
      {getStatusLabel(status)}
    </div>
  )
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

function EmptyState({ viewMode }) {
  return (
    <div className="deficit-empty-state">
      <div className="deficit-empty-icon">
        <CheckCircle2 size={40} />
      </div>
      <h3 className="deficit-empty-title">Full Staffing Coverage Achieved</h3>
      <p className="deficit-empty-desc">
        {viewMode === 'TUTORS'
          ? 'All active classes for this academic term have been assigned a designated Form Tutor.'
          : 'All active subjects across every form have verified, active faculty assignments for this term.'}
      </p>
    </div>
  )
}

function DepartmentPanel({ departments }) {
  if (!departments || departments.length === 0) return null;

  // Sort by lowest coverage first
  const sortedDepts = [...departments].sort((a, b) => {
    const covA = Number(a.coverage_pct || 0);
    const covB = Number(b.coverage_pct || 0);
    return covA - covB;
  });

  return (
    <div className="deficit-dept-list">
      {sortedDepts.map((dept) => {
        const coverage = Number(dept.coverage_pct || 0);
        const fillClass = coverage >= 95 ? 'healthy' : coverage >= 80 ? 'warning' : 'critical';

        return (
          <div key={dept.name} className="deficit-dept-row">
            <div className="deficit-dept-top">
              <span className="deficit-dept-name">{DEPT_LABELS[dept.name] || dept.name}</span>
              <span className="deficit-dept-pct">{coverage.toFixed(0)}%</span>
            </div>
            <div className="deficit-dept-track">
              <div className={`deficit-dept-fill ${fillClass}`} style={{ width: `${coverage}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  )
}

function InsightsPanel({ summary, departments, viewMode }) {
  const missing = summary.deficit || 0;
  const inactive = summary.inactive_teacher || 0;
  const deptsUnder90 = departments.filter(d => Number(d.coverage_pct || 0) < 90).length;

  return (
    <div className="deficit-insights">
      {missing === 0 && inactive === 0 && deptsUnder90 === 0 ? (
        <div className="deficit-insight-row healthy">
          <CheckCircle2 size={20} className="u-text-healthy" />
          <span className="u-text-primary" style={{ color: 'var(--text-primary)' }}>
            All active departments are operating at optimal staffing coverage with zero outstanding deficits.
          </span>
        </div>
      ) : (
        <>
          {missing > 0 && (
            <div className="deficit-insight-row warning">
              <AlertCircle size={20} className="u-text-warning" />
              <span className="u-text-primary" style={{ color: 'var(--text-primary)' }}>
                {missing} required {viewMode === 'TUTORS' ? 'class tutor placement' : 'subject teaching assignment'}{missing > 1 ? 's are' : ' is'} currently unassigned or missing.
              </span>
            </div>
          )}
          {inactive > 0 && (
            <div className="deficit-insight-row warning">
              <AlertCircle size={20} className="u-text-warning" />
              <span className="u-text-primary" style={{ color: 'var(--text-primary)' }}>
                {inactive} {inactive === 1 ? 'assignment is' : 'assignments are'} linked to staff currently marked as inactive or on leave.
              </span>
            </div>
          )}
          {deptsUnder90 > 0 && (
            <div className="deficit-insight-row warning">
              <AlertCircle size={20} className="u-text-warning" />
              <span className="u-text-primary" style={{ color: 'var(--text-primary)' }}>
                {deptsUnder90} academic {deptsUnder90 === 1 ? 'department is' : 'departments are'} operating below the 90% coverage threshold.
              </span>
            </div>
          )}
        </>
      )}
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
  const [viewMode, setViewMode] = useState('SUBJECTS')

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
      const response = await apiGet(`/admin/assignment-deficits/${query ? `?${query}` : ''}`)

      // Guard against unexpected server shapes to avoid rendering "partial" tables.
      const serverSummary = response?.summary || {}
      const serverTutorSummary = response?.form_tutor_summary || {}

      setData({
        ...EMPTY_DATA,
        ...response,
        summary: {
          ...EMPTY_DATA.summary,
          ...serverSummary,
        },
        form_tutor_summary: {
          ...EMPTY_DATA.form_tutor_summary,
          ...serverTutorSummary,
        },
        deficits: response?.deficits || [],
        form_tutor_deficits: response?.form_tutor_deficits || [],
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
    const rawData = viewMode === 'TUTORS' ? data?.form_tutor_deficits : data?.deficits;
    if (!rawData) return []
    return rawData.filter((row) => {
      const query = searchQuery.toLowerCase()
      const teacherName = row.teacher?.name || ''
      const matchesSearch =
        !query ||
        (row.subject && row.subject.toLowerCase().includes(query)) ||
        (row.subject_code && row.subject_code.toLowerCase().includes(query)) ||
        row.form?.toLowerCase().includes(query) ||
        teacherName.toLowerCase().includes(query)
      const matchesDept = selectedDepartment === 'ALL' || String(row.department_id || '') === selectedDepartment
      const matchesStatus =
        selectedStatus === 'ALL' ||
        (selectedStatus === 'DEFICIT' && row.status !== 'COVERED') ||
        row.status === selectedStatus

      return matchesSearch && matchesDept && matchesStatus
    })
  }, [data, searchQuery, selectedDepartment, selectedStatus, viewMode])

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
    <div className="vp-deficit-dashboard fade-in">
      {/* HERO SECTION */}
      <header className="deficit-hero">
        <div className="deficit-hero__titles">
          <span className="deficit-hero__label">Assignment Health & Operational Oversight</span>
          <h1 className="deficit-hero__title">Assignment Deficits</h1>
          <p className="deficit-hero__subtitle">
            {viewMode === 'TUTORS' 
              ? 'Form Tutor Placement & Class Allocation Health Across All Departments'
              : 'Subject-Teacher Assignment Coverage & Operational Deficit Monitor'}
          </p>
        </div>
        <div className="deficit-hero__meta">
          <div className="deficit-view-toggle">
            <button
              className={`deficit-view-btn ${viewMode === 'SUBJECTS' ? 'active' : ''}`}
              onClick={() => setViewMode('SUBJECTS')}
            >
              Subject Teachers
            </button>
            <button
              className={`deficit-view-btn ${viewMode === 'TUTORS' ? 'active' : ''}`}
              onClick={() => setViewMode('TUTORS')}
            >
              Class Teachers
            </button>
          </div>
          <div className="deficit-term-pill">
            <CalendarDays size={14} />
            {data.active_year} &bull; {data.active_term}
          </div>
          <button
            className={`deficit-refresh ${refreshing ? 'deficit-refresh--spinning' : ''}`}
            onClick={handleRefresh}
            title="Refresh data"
            disabled={loading || refreshing}
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
      </header>

      {/* HEALTH SUMMARY */}
      <CoverageCard summary={viewMode === 'TUTORS' ? data.form_tutor_summary : data.summary} />

      {/* KPI GRID */}
      <section className="deficit-kpi-grid">
        <KpiCard icon={Layers} value={viewMode === 'TUTORS' ? data.form_tutor_summary.expected : data.summary.expected} label={viewMode === 'TUTORS' ? "Required Class Tutors" : "Required Subject Assignments"} accent="neutral" />
        <KpiCard icon={CheckCircle2} value={viewMode === 'TUTORS' ? data.form_tutor_summary.assigned : data.summary.assigned} label={viewMode === 'TUTORS' ? "Staffed Class Tutors" : "Staffed Subject Assignments"} accent="complete" />
        <KpiCard icon={AlertCircle} value={viewMode === 'TUTORS' ? data.form_tutor_summary.deficit : data.summary.deficit} label={viewMode === 'TUTORS' ? "Unassigned Form Tutors" : "Unassigned Subject Deficits"} accent="progress" />
        <KpiCard icon={Users} value={viewMode === 'TUTORS' ? data.form_tutor_summary.affected_students : data.summary.affected_students} label="Impacted Enrolled Students" accent="empty" />
      </section>

      {/* INSIGHTS */}
      <InsightsPanel summary={viewMode === 'TUTORS' ? data.form_tutor_summary : data.summary} departments={data.departments} viewMode={viewMode} />

      {/* STICKY TOOLBAR */}
      <div className="deficit-toolbar">
        <div className="deficit-search">
          <Search size={16} className="deficit-search-icon" />
          <input
            className="deficit-search-input"
            type="text"
            placeholder="Search subjects, teachers, forms or departments..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
        </div>

        <select className="deficit-select" value={selectedDepartment} onChange={handleDepartmentChange}>
          <option value="ALL">All Departments</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {DEPT_LABELS[department.name] || department.name}
            </option>
          ))}
        </select>

        <select className="deficit-select" value={selectedForm} onChange={(event) => setSelectedForm(event.target.value)}>
          <option value="ALL">All Forms</option>
          {formOptions.map((form) => (
            <option key={form.id} value={form.id}>
              {form.name}
            </option>
          ))}
        </select>

        <div className="deficit-seg-control">
          {statusButtons.map((button) => (
            <button
              key={button.value}
              type="button"
              className={`deficit-seg-btn ${selectedStatus === button.value ? 'active' : ''}`}
              onClick={() => setSelectedStatus(button.value)}
            >
              {button.label}
            </button>
          ))}
        </div>
      </div>

      {/* MAIN CONTENT */}
      <div className="deficit-table-container">
        <div className="deficit-table-header">
          <Users size={20} />
          <span>{viewMode === 'TUTORS' ? 'Class Teacher Deficits' : 'Subject Assignment Deficits'}</span>
        </div>

        {loading ? (
          <TableSkeleton />
        ) : error ? (
          <div style={{ padding: '40px' }}><div className="deficit-insight-row warning">Failed to load data: {error}</div></div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="deficit-table">
              <thead>
                <tr>
                  {viewMode === 'SUBJECTS' && <th>Subject & Code</th>}
                  <th>Assigned Faculty</th>
                  <th>Department</th>
                  <th>Class / Form</th>
                  <th>Assignment Status</th>
                  <th>Enrolled Students</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={viewMode === 'SUBJECTS' ? 6 : 5} style={{ padding: 0 }}>
                      <EmptyState viewMode={viewMode} />
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => (
                    <tr key={row.id}>
                      {viewMode === 'SUBJECTS' && (
                        <td>
                          <span className="deficit-td-main">{row.subject}</span>
                          <span className="deficit-td-sub">{row.subject_code}</span>
                        </td>
                      )}
                      <td>
                        {row.teacher ? (
                          <>
                            <span className="deficit-td-main">{row.teacher.name}</span>
                            <span className="deficit-td-sub">{row.teacher.employee_id || row.teacher.status}</span>
                          </>
                        ) : (
                          <span className="deficit-td-sub">Unassigned (Action Required)</span>
                        )}
                      </td>
                      <td>
                        <span className="deficit-td-main">{DEPT_LABELS[row.department] || row.department}</span>
                      </td>
                      <td>
                        <span className="deficit-td-main">{row.form}</span>
                      </td>
                      <td>
                        <StatusBadge status={row.status} />
                      </td>
                      <td>
                        <span className="deficit-td-main">{row.student_count} enrolled</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* DEPARTMENT BREAKDOWN */}
      <DepartmentPanel departments={data.departments} />
    </div>
  )
}
