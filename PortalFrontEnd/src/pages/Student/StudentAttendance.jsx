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
  
  const [filterWeek, setFilterWeek] = useState('All')
  const [showAbsencesOnly, setShowAbsencesOnly] = useState(false)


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

  // Derive weeks for the selected term
  const weeksForTerm = useMemo(() => {
    if (filterTerm === 'All') return [];
    
    // Get all dates for this term
    const dates = attendance
      .filter(a => a.term === filterTerm && a.date)
      .map(a => new Date(a.date).getTime())
      .sort((a, b) => a - b);
      
    if (dates.length === 0) return [];
    
    // Group by calendar week (starting Monday)
    const weekMap = new Map();
    let weekCounter = 1;
    
    dates.forEach(timestamp => {
      const d = new Date(timestamp);
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1); 
      const monday = new Date(new Date(d).setDate(diff));
      monday.setHours(0,0,0,0);
      
      const mondayTime = monday.getTime();
      if (!weekMap.has(mondayTime)) {
        weekMap.set(mondayTime, weekCounter++);
      }
    });
    
    // Assign week number to each attendance record
    attendance.forEach(a => {
      if (a.term === filterTerm && a.date) {
        const d = new Date(a.date);
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1); 
        const monday = new Date(new Date(d).setDate(diff));
        monday.setHours(0,0,0,0);
        a.week_number = weekMap.get(monday.getTime());
      } else {
        a.week_number = null;
      }
    });
    
    return Array.from(weekMap.values()).sort((a, b) => a - b);
  }, [attendance, filterTerm]);


  // Reset week when term changes
  useEffect(() => {
    setFilterWeek('All');
  }, [filterTerm]);

  const summaryStats = useMemo(() => {
    const relevantData = filterTerm === 'All' 
      ? attendance 
      : attendance.filter(a => a.term === filterTerm)

    let present = 0, absent = 0, late = 0;
    relevantData.forEach(item => {
      const s = getStatusClass(item.status);
      if (s === 'present') present++;
      else if (s === 'absent') absent++;
      else if (s === 'late') late++;
    });

    const total = present + absent + late;
    const percentage = total > 0 ? Math.round((present / total) * 100) : 0;

    return { total, present, absent, late, percentage };
  }, [attendance, filterTerm]);



  // Process data (Filter -> Sort)
  const processedData = useMemo(() => {
    let result = [...attendance]

    if (filterStatus !== 'All') {
      result = result.filter(item => item.status && item.status.toLowerCase() === filterStatus.toLowerCase())
    }

    
    if (filterTerm !== 'All') {
      result = result.filter(item => item.term === filterTerm)
    }


    if (filterWeek !== 'All' && filterTerm !== 'All') {
      result = result.filter(item => item.week_number === parseInt(filterWeek));
    }

    if (showAbsencesOnly) {
      result = result.filter(item => getStatusClass(item.status) !== 'present');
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

  const getOrdinalNum = (n) => {
    return n + (n > 0 ? ['th', 'st', 'nd', 'rd'][(n > 3 && n < 21) || n % 10 > 3 ? 0 : n % 10] : '');
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'Unknown Date'
    try {
      const date = new Date(dateString)
      const dayName = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(date)
      const dayNum = date.getDate()
      const monthName = new Intl.DateTimeFormat('en-US', { month: 'long' }).format(date)
      const year = date.getFullYear()
      return `${dayName}, ${getOrdinalNum(dayNum)} ${monthName} ${year}`
    } catch (e) {
      return dateString
    }
  }

  function getStatusClass(status) {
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
        <div className="attendance-neu-card">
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

      {attendance.length > 0 && (
        <div className="attendance-summary-grid">
          <div className={`summary-card-neu ${summaryStats.percentage < 90 ? 'warning' : 'good'}`}>
            <div className="summary-card-label">Attendance Score</div>
            <div className="summary-card-value">{summaryStats.percentage}%</div>
          </div>
          
          <div className="summary-card-neu">
            <div className="summary-card-label">Days Present</div>
            <div className="summary-card-value text-success">{summaryStats.present}</div>
          </div>

          <div className="summary-card-neu">
            <div className="summary-card-label">Days Absent</div>
            <div className="summary-card-value text-danger">{summaryStats.absent}</div>
          </div>

          <div className="summary-card-neu">
            <div className="summary-card-label">Days Late</div>
            <div className="summary-card-value text-warning">{summaryStats.late}</div>
          </div>
        </div>
      )}

      <div className="attendance-neu-card">

        
        {/* Toolbar */}
        {attendance.length > 0 && (
          <div className="attendance-toolbar">
            <div className="attendance-filters">
              <div className="neu-card--inset" style={{display:"flex", alignItems:"center", padding:"0.25rem 0.75rem", gap:"0.5rem", borderRadius:"var(--neu-radius-sm)"}}>
                <Filter className="filter-icon" />
                <select 
                  className="neu-input"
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
                <div className="neu-card--inset" style={{display:"flex", alignItems:"center", padding:"0.25rem 0.75rem", gap:"0.5rem", borderRadius:"var(--neu-radius-sm)"}}>
                  <Filter className="filter-icon" />
                  <select 
                    className="neu-input"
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


              {filterTerm !== 'All' && weeksForTerm.length > 0 && (
                <div className="neu-card--inset" style={{display:"flex", alignItems:"center", padding:"0.25rem 0.75rem", gap:"0.5rem", borderRadius:"var(--neu-radius-sm)"}}>
                  <Filter className="filter-icon" />
                  <select 
                    className="neu-input"
                    value={filterWeek}
                    onChange={(e) => setFilterWeek(e.target.value)}
                  >
                    <option value="All">All Weeks</option>
                    {weeksForTerm.map(w => (
                      <option key={w} value={w}>Week {w}</option>
                    ))}
                  </select>
                </div>
              )}

              <button 
                className={`neu-button ${showAbsencesOnly ? 'neu-button--danger active' : 'neu-button--ghost'}`}
                onClick={() => setShowAbsencesOnly(!showAbsencesOnly)}
                style={{marginLeft: 'auto', alignSelf: 'center'}}
              >
                {showAbsencesOnly ? 'Clear Absent Filter' : 'Show Absences Only'}
              </button>


            </div>

            <button 
              className="neu-button neu-button--ghost"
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
            
            <div className="neu-list" style={{display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.5rem'}}>
              <div className="neu-section-title" style={{padding: '0 1rem', display: 'flex', justifyContent: 'space-between', opacity: 0.6}}>
                 <span style={{flex: 2}}>Date</span>
                 <span style={{flex: 1, textAlign: 'center'}}>Term</span>
                 <span style={{flex: 1, textAlign: 'right'}}>Status</span>
              </div>
              {paginatedData.map((rec, idx) => (
                <div className="neu-list-item" key={idx}>
                  <div className="neu-list-item__icon" style={{background: 'var(--neu-surface-inset)', color: 'var(--color-primary)'}}>
                     <span style={{fontSize: '1.2rem'}}>📅</span>
                  </div>
                  <div className="neu-list-item__content" style={{flex: 2}}>
                    <div className="neu-list-item__title">{formatDate(rec.date)} {rec.week_number ? `(Week ${rec.week_number})` : ''}</div>
                  </div>
                  
                  <div className="neu-list-item__content" style={{flex: 1, textAlign: 'center', alignItems: 'center'}}>
                    <div className="neu-list-item__title">{rec.term || 'N/A'}</div>
                  </div>
                  
                  <div className="neu-list-item__trailing" style={{flex: 1, display: 'flex', justifyContent: 'flex-end'}}>
                     <span className="neu-chip" style={{
                        background: getStatusClass(rec.status) === 'present' ? 'var(--color-success)' : 
                                  (getStatusClass(rec.status) === 'late' ? 'var(--color-warning)' : 'var(--color-danger)'),
                        color: 'white',
                        opacity: 0.9,
                        padding: '0.25rem 0.75rem',
                        borderRadius: 'var(--neu-radius-sm)',
                        fontWeight: 'bold',
                        fontSize: '0.75rem',
                        textTransform: 'uppercase'
                     }}>
                       {rec.status || 'Unknown'}
                     </span>
                  </div>
                </div>
              ))}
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

