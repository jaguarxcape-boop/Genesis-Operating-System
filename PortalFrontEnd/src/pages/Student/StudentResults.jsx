import { studentGetResults } from '../../api/student/student'
import { Link, useNavigate } from 'react-router-dom'
import { PATHS } from '../../routes/paths'
import { BookOpen, Calendar, FileText, ChevronRight, Lock, ShieldCheck, Wallet, ArrowRight } from 'lucide-react'
import './StudentResults.css'
import { useState, useEffect } from 'react'

export default function StudentResults() {
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [withheldData, setWithheldData] = useState(null)

  useEffect(() => {
    const fetchResults = async () => {
      try {
        setLoading(true)
        const response = await studentGetResults()
        setData(response)
      } catch (err) {
        if (err.status === 403 && err.data?.withheld) {
          setWithheldData(err.data)
        } else {
          setError(err.message)
        }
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

  if (error || withheldData) {
    return (
      <div className="results-error-container">
        {withheldData ? (
          <div className="access-restricted-mobile-view">
            <div className="restricted-glow-header">
              <div className="restricted-icon-shield">
                <Lock className="lock-icon-minimal" />
              </div>
            </div>
            
            <h1 className="restricted-title-main">Access Restricted</h1>
            
            <div className="restricted-message-box">
              <p className="restricted-body-text">
                {withheldData.message || "Your results are withheld due to outstanding fee arrears. Please settle your account to view your report card."}
              </p>
              
              {withheldData.balance && (
                <div className="restricted-arrears-stack">
                  <span className="arrears-label-text">Current Arrears:</span>
                  <span className="arrears-amount-text">GH₵{Math.abs(withheldData.balance).toFixed(2)}</span>
                </div>
              )}

              <div className="restricted-actions">
                <Link to={PATHS.STUDENT.FINANCE} className="btn-restricted-primary">
                  <Wallet size={18} />
                  <span>Go to Fees &amp; Clear Arrears</span>
                  <ArrowRight size={18} />
                </Link>
                <p className="restricted-contact-hint">
                  Payments made online are verified instantly — your archive unlocks automatically once your account is settled.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="error-card">
            <h2>Archive Access</h2>
            <p>{error.includes('restricted') ? 'The portal is currently in rollover mode, but you can still view your historical archives.' : error}</p>
            <button onClick={() => window.location.reload()} className="btn-retry">Retry Load</button>
          </div>
        )}
      </div>
    )
  }

  const academicYears = data?.years || []
  const summary = data?.summary || { total_subjects: 0, years_on_record: 0 }

  return (
    <div className="student-results">
      {/* Hero Section */}
      <div className="results-hero">
        <div className="hero-content">
          <p className="summary-tag">Academic Summary</p>
          <h1>Results Archive</h1>
          <p className="hero-subtext">
            Consolidated results for every term with completed scores.
          </p>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="results-stats">
        <div className="results-stat-card neu-card">
          <div className="stat-icon-wrap teal">
            <BookOpen size={24} />
          </div>
          <div className="stat-content">
            <div className="neu-stat__label">TOTAL SUBJECTS TAKEN</div>
            <div className="neu-stat__value">{summary.total_subjects}</div>
            <p className="stat-desc">Unique subjects studied across all years.</p>
          </div>
        </div>
        <div className="results-stat-card neu-card">
          <div className="stat-icon-wrap indigo">
            <Calendar size={24} />
          </div>
          <div className="stat-content">
            <div className="neu-stat__label">YEARS ON RECORD</div>
            <div className="neu-stat__value">{summary.years_on_record}</div>
            <p className="stat-desc">Academic history from enrollment to date.</p>
          </div>
        </div>
      </div>

      {academicYears.length === 0 ? (
        <section className="results-empty-state glass-card">
          <div className="empty-icon-wrap">
            <ShieldCheck size={30} />
          </div>
          <h2>No archived results yet</h2>
          <p>
            Completed term results will appear here once your teachers and administration publish them.
          </p>
        </section>
      ) : academicYears.map((yearGroup, yIdx) => (
        <div key={yIdx} className="academic-year-group">
          <h2 className="year-header">
            <span className="year-dot"></span>
            {yearGroup.year} Academic Year
          </h2>

          <div className="year-content">
            {yearGroup.terms.map((termGroup, tIdx) => (
              <section key={tIdx} className="results-detail-panel glass-card">
                <div className="panel-header">
                  <div className="term-info-bundle">
                    <div className="term-indicator">{termGroup.term_name.toUpperCase()}</div>
                    <div className="term-details">
                      <h3>{termGroup.term_name}</h3>
                      <span className={`term-status-chip ${termGroup.completion_status === 'ongoing' ? 'is-ongoing' : 'is-completed'}`}>
                        {termGroup.completion_status === 'ongoing' ? 'Session Ongoing' : 'Completed Archive'}
                      </span>
                    </div>
                  </div>

                  <div className="panel-actions">
                    <button
                      className="btn-report-card-premium"
                      onClick={() => navigate(PATHS.STUDENT.REPORT_CARD(termGroup.term_id))}
                    >
                      <FileText size={18} />
                      <span>Official Report Card</span>
                    </button>
                  </div>
                </div>

                <div className="table-responsive-premium">
                  <table className="results-table-modern">
                    <thead>
                      <tr>
                        <th>Subject</th>
                        <th className="text-center">Score</th>
                        <th className="text-center">Grade</th>
                        <th className="text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {termGroup.results.map((res, rIdx) => (
                        <tr key={rIdx}>
                          <td className="subject-cell" data-label="Subject">
                            <div className="subject-info">
                              <span className="subject-name">{res.subject}</span>
                            </div>
                          </td>
                          <td className="score-cell text-center" data-label="Score">
                            <span className="score-val">{res.total != null ? res.total.toFixed(1) : '—'}</span>
                          </td>
                          <td className="grade-cell text-center" data-label="Grade">
                            <span className={`grade-chip grade-${res.grade.charAt(0).toLowerCase()}`}>
                              {res.grade}
                            </span>
                          </td>
                          <td className="action-cell text-right" data-label="Action">
                            <ChevronRight size={16} className="table-arrow" />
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

