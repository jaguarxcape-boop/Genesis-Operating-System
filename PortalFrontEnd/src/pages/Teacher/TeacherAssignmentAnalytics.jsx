import React, { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { teacherGetAssignmentDetail } from '../../api/teacher/teacher'
import { PATHS } from '../../routes/paths'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell
} from 'recharts'
import {
  ChevronLeft,
  TrendingUp,
  Award,
  Target,
  PieChart as PieChartIcon,
  Search,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react'
import './TeacherAssignmentAnalytics.css'

const GRADE_COLORS = {
  'A1': '#22c55e',
  'B2': '#4ade80',
  'B3': '#86efac',
  'C4': '#fcd34d',
  'C5': '#fbbf24',
  'C6': '#f59e0b',
  'D7': '#fb923c',
  'E8': '#f97316',
  'F9': '#ef4444'
}

export default function TeacherAssignmentAnalytics() {
  const { assignmentId } = useParams()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    async function loadData() {
      try {
        const response = await teacherGetAssignmentDetail(assignmentId)
        setData(response)
      } catch (error) {
        console.error('Failed to load analytics:', error)
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [assignmentId])

  if (loading) {
    return (
      <div className="analytics-loading">
        <div className="pulse-loader"></div>
        <p>Analyzing class performance...</p>
      </div>
    )
  }

  if (!data) return <div>Error loading analytics</div>

  // Prepare chart data
  const chartData = Object.keys(data.analytics.grade_distribution)
    .sort() // Simple alpha sort for A1-F9 spread
    .map(key => ({
      name: key,
      students: data.analytics.grade_distribution[key],
      fill: GRADE_COLORS[key] || '#94a3b8'
    }))

  const filteredStudents = data.students.filter(s =>
    s.name.toLowerCase().includes(search.toLowerCase()) ||
    s.admission_number.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="assignment-analytics">
      <div className="analytics-header">
        <button className="btn-premium-secondary" style={{ padding: '8px 16px', borderRadius: '10px', marginBottom: '16px' }} onClick={() => navigate(PATHS.TEACHER.ASSIGNMENTS)}>
          <ChevronLeft size={20} />
          <span>Assignments</span>
        </button>
        <div className="header-flex">
          <div className="title-area">
            <h1>{data.subject} Analytics</h1>
            <p className="subtitle">{data.form} • {data.term}</p>
          </div>
          <div className="header-actions">
            <button className="btn-premium-cyan" onClick={() => navigate(PATHS.TEACHER.GRADES(assignmentId))}>
              <TrendingUp size={16} /> Update Marks
            </button>
          </div>
        </div>
      </div>

      <div className="metrics-grid">
        <div className="metric-card main">
          <div className="metric-label">Class Average</div>
          <div className="metric-value-large">{data.analytics.overall_average}%</div>
          <div className="metric-footer">
            <span className={data.analytics.overall_average >= 50 ? 'tag-up' : 'tag-down'}>
              {data.analytics.overall_average >= 50 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
              vs target
            </span>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-top">
            <Award size={20} color="#3b82f6" />
            <span className="label">CA Average</span>
          </div>
          <div className="value">{data.analytics.ca_average}</div>
          <div className="progress-bar-small">
            <div className="progress" style={{ width: `${data.analytics.ca_average}%` }}></div>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-top">
            <Target size={20} color="#8b5cf6" />
            <span className="label">Exam Average</span>
          </div>
          <div className="value">{data.analytics.exam_average}</div>
          <div className="progress-bar-small">
            <div className="progress purple" style={{ width: `${data.analytics.exam_average}%` }}></div>
          </div>
        </div>
      </div>

      <div className="analytics-content-grid">
        <div className="chart-card">
          <div className="card-header">
            <h3><PieChartIcon size={18} /> Grade Distribution</h3>
            <p>Number of students per grade bracket</p>
          </div>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="33" vertical={false} stroke="#f1f5f9" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                />
                <Bar dataKey="students" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="performance-card">
          <div className="card-header">
            <div className="header-row">
              <h3>Student Performance</h3>
              <div className="search-box">
                <Search size={12} />
                <input
                  type="text"
                  placeholder="Filter name..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
          </div>
          <div className="student-perf-list">
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Total</th>
                  <th>Grade</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map(student => (
                  <tr key={student.admission_number}>
                    <td>
                      <div className="name-cell">
                        <span className="name">{student.name}</span>
                        <span className="adm">{student.admission_number}</span>
                      </div>
                    </td>
                    <td className="score-cell">{student.total_score || '-'}</td>
                    <td>
                      <span className="grade-pill" style={{ backgroundColor: `${GRADE_COLORS[student.grade]}15`, color: GRADE_COLORS[student.grade] }}>
                        {student.grade || 'N/A'}
                      </span>
                    </td>
                    <td>
                      <span className={`status-dot ${student.status.toLowerCase()}`}></span>
                      <span id='status-dot-text'>
                        {student.status}
                      </span>

                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}

