import React, { useEffect, useState, useMemo } from 'react'
import { studentGetAttendance } from '../../api/student/student'
import GenesisLoader from '../../components/Common/GenesisLoader'
import Pagination from '../../components/Common/Pagination'
import { Filter, ArrowUpDown } from 'lucide-react'
import './StudentAttendance.css'

export default function StudentAttendance() {
  const [attendance, setAttendance] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Filtering, Sorting, Pagination States
  const [filterStatus, setFilterStatus] = useState('All')
  const [filterTerm, setFilterTerm] = useState('All')
  const [sortOrder, setSortOrder] = useState('desc') // desc = newest first
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10

  useEffect(() => {
    studentGetAttendance()
      .then(data => setAttendance(data.attendance || []))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  // Extract unique terms for filter
  const terms = useMemo(() => {
    const uniqueTerms = new Set(attendance.map(a => a.term).filter(Boolean))
    return Array.from(uniqueTerms)
  }, [attendance])

  // Process data (Filter -> Sort)
  const processedData = useMemo(() => {
    let result = [...attendance]

    if (filterStatus !== 'All') {
      result = result.filter(item => item.status && item.status.toLowerCase() === filterStatus.toLowerCase())
    }

    if (filterTerm !== 'All') {
      result = result.filter(item => item.term === filterTerm)
    }

    result.sort((a, b) => {
      const dateA = new Date(a.date).getTime()
      const dateB = new Date(b.date).getTime()
      return sortOrder === 'desc' ? dateB - dateA : dateA - dateB
    })

    return result
  }, [attendance, filterStatus, filterTerm, sortOrder])

  // Paginate data
  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage
    return processedData.slice(startIndex, startIndex + itemsPerPage)
  }, [processedData, currentPage])

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [filterStatus, filterTerm, sortOrder])

  const formatDate = (dateString) => {
    if (!dateString) return 'Unknown Date'
    try {
      const date = new Date(dateString)
      return new Intl.DateTimeFormat('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric'
      }).format(date)
    } catch (e) {
      return dateString
    }
  }

  const getStatusClass = (status) => {
    if (!status) return 'unknown'
    const s = status.toLowerCase()
    if (s.includes('present')) return 'present'
    if (s.includes('absent')) return 'absent'
    if (s.includes('late')) return 'late'
    return 'unknown'
  }

  if (loading) {
    return (
      <div className="attendance-page-wrapper">
        <GenesisLoader text="Loading Attendance Records..." />
      </div>
    )
  }

  if (error) {
    return (
      <div className="attendance-page-wrapper">
        <div className="attendance-glass-panel">
          <div className="attendance-empty-state">
            <div className="empty-icon">⚠️</div>
            <div className="empty-text u-text-danger">Failed to load attendance: {error}</div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="attendance-page-wrapper">
      <div className="attendance-header">
        <h1 className="attendance-title">My Attendance</h1>
        <p className="attendance-subtitle">View your daily attendance and check-in records</p>
      </div>

      <div className="attendance-glass-panel">
        
        {/* Toolbar */}
        {attendance.length > 0 && (
          <div className="attendance-toolbar">
            <div className="attendance-filters">
              <div className="filter-group">
                <Filter className="filter-icon" />
                <select 
                  className="filter-select"
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                >
                  <option value="All">All Statuses</option>
                  <option value="Present">Present</option>
                  <option value="Absent">Absent</option>
                  <option value="Late">Late</option>
                </select>
              </div>

              {terms.length > 0 && (
                <div className="filter-group">
                  <Filter className="filter-icon" />
                  <select 
                    className="filter-select"
                    value={filterTerm}
                    onChange={(e) => setFilterTerm(e.target.value)}
                  >
                    <option value="All">All Terms</option>
                    {terms.map(term => (
                      <option key={term} value={term}>{term}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <button 
              className="sort-button"
              onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
            >
              <ArrowUpDown size={16} />
              Sort: {sortOrder === 'desc' ? 'Newest' : 'Oldest'}
            </button>
          </div>
        )}

        {processedData.length === 0 ? (
          <div className="attendance-empty-state">
            <div className="empty-icon">📅</div>
            <div className="empty-text">No attendance records found.</div>
          </div>
        ) : (
          <>
            <div className="attendance-table-container">
              <table className="attendance-premium-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Term</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedData.map((rec, idx) => (
                    <tr key={idx}>
                      <td className="date-cell">{formatDate(rec.date)}</td>
                      <td className="term-cell">{rec.term || 'N/A'}</td>
                      <td>
                        <span className={`attendance-status-badge ${getStatusClass(rec.status)}`}>
                          {rec.status || 'Unknown'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination 
              currentPage={currentPage}
              totalItems={processedData.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </div>
    </div>
  )
}

