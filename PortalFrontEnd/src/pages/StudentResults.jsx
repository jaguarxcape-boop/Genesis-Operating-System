import { getResults } from '../api/results'
import { useNavigate } from 'react-router-dom'
import './StudentResults.css'
import { useState,useEffect } from 'react'

export default function StudentResults() {
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    const fetchResults = async () => {
      try {
        setLoading(true)
        const response = await getResults()
        setData(response)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    fetchResults()
  }, [])

  if (loading) {
    return (
      <div className="results-loading-container">
        <div className="modern-spinner"></div>
        <p>Retrieving your academic history...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="results-error-container">
        <div className="error-card">
          <h2>Archive Error</h2>
          <p>{error}</p>
          <button onClick={() => window.location.reload()} className="btn-retry">Retry Load</button>
        </div>
      </div>
    )
  }

  const academicYears = data?.years || []

  // Calculate total subjects (unique subjects across all years/terms)
  const totalUniqueSubjects = new Set();
  academicYears.forEach(y => y.terms.forEach(t => t.results.forEach(r => totalUniqueSubjects.add(r.subject))));

  return (
    <div className="student-results">
      {/* Hero Section */}
      <div className="results-hero">
        <div className="hero-content">
          <div className="summary-tag">ACADEMIC SUMMARY</div>
          <h1>My Results Archive</h1>
          <p className="hero-subtext">
            Consolidated results for every term with completed scores.
          </p>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="results-stats">
        <div className="results-stat-card">
          <div className="stat-label">TOTAL SUBJECTS TAKEN</div>
          <div className="stat-value">{totalUniqueSubjects.size}</div>
          <p className="stat-desc">Unique subjects studied across all years.</p>
        </div>
        <div className="results-stat-card">
          <div className="stat-label">YEARS ON RECORD</div>
          <div className="stat-value">{academicYears.length}</div>
          <p className="stat-desc">Academic history from enrollment to date.</p>
        </div>
      </div>

      {academicYears.map((yearGroup, yIdx) => (
        <div key={yIdx} className="academic-year-group">
          <h2 className="year-header">
            <span className="year-dot"></span>
            {yearGroup.year} Academic Year
          </h2>
          
          <div className="year-content">
            {yearGroup.terms.map((termGroup, tIdx) => (
              <section key={tIdx} className="results-detail-panel">
                <div className="panel-header">
                  <div className="term-info">
                    <h3>{termGroup.term_name}</h3>
                    <p>{termGroup.summary}</p>
                  </div>
                  <button 
                    className="btn-report-card"
                    onClick={() => navigate(`/student/report-card/${termGroup.term_id}`)}
                  >
                    <span className="icon">📄</span> View Report Card
                  </button>
                </div>

                <div className="table-responsive">
                  <table className="results-table">
                    <thead>
                      <tr>
                        <th>Subject</th>
                        <th>Teacher</th>
                        <th>Total</th>
                        <th>Grade</th>
                      </tr>
                    </thead>
                    <tbody>
                      {termGroup.results.map((res, rIdx) => (
                        <tr key={rIdx}>
                          <td className="subject-name">{res.subject}</td>
                          <td className="teacher-name">{res.teacher}</td>
                          <td className="total-score">{res.total.toFixed(2)}</td>
                          <td className="grade-cell">
                            <span className={`grade-badge grade-${res.grade.charAt(0).toLowerCase()}`}>
                              {res.grade}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
