import React, { useState, useEffect } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useTitle } from '../../hooks/useTitle'
import { getDashboard } from '../../api/common/dashboard'
import { useNavigate } from 'react-router-dom'
import { PATHS } from '../../routes/paths'
import { 
  BookOpen, 
  Calendar, 
  Clock, 
  ChevronRight,
  MessagesSquare,
  TrendingUp,
  UserCheck,
  Award,
  AlertCircle,
  TrendingDown,
  Minus,
  CreditCard,
  Gavel,
  Scale,
  X
} from 'lucide-react'
import { apiPost } from '../../api/auth/client'
import SessionInactive from '../Common/SessionInactive'
import './StudentDashboard.css'

export default function StudentDashboard() {
  useTitle('Student Portal')
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showConductModal, setShowConductModal] = useState(false)
  const [appealIncidentId, setAppealIncidentId] = useState(null)
  const [appealReason, setAppealReason] = useState('')
  const [appealing, setAppealing] = useState(false)

  const handleAppealSubmit = async (e) => {
    e.preventDefault();
    if (!appealReason.trim()) return;
    try {
      setAppealing(true);
      await apiPost(`/api/admin/students/disciplinary/${appealIncidentId}/appeal/`, {
        appeal_reason: appealReason
      });
      // Refresh dashboard data
      const response = await getDashboard();
      setData(response);
      setAppealIncidentId(null);
      setAppealReason('');
      alert('Appeal submitted successfully to the disciplinary committee.');
    } catch (err) {
      alert(err.message || 'Failed to submit appeal.');
    } finally {
      setAppealing(false);
    }
  };

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        setLoading(true)
        const response = await getDashboard()
        setData(response)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    fetchDashboard()
  }, [])

  if (loading) {
    return (
      <div className="dashboard-loading-outer">
        <div className="modern-spinner"></div>
        <p>Syncing your academic records...</p>
      </div>
    )
  }

  if (error || !data) {
    const errorMessage = error || "We couldn't retrieve your dashboard data right now.";
    
    // Lifecycle Closed State (Term Sealed or Year Inactive)
    const isLifecycleClosed = errorMessage.toLowerCase().includes('term') || 
                              errorMessage.toLowerCase().includes('year is inactive') || 
                              errorMessage.toLowerCase().includes('restricted');

    return (
      <main className="student-dashboard premium-container error-state-container">
        <div className="glass-panel error-card-premium" style={{ borderColor: isLifecycleClosed ? 'var(--border-glass)' : 'rgba(239, 68, 68, 0.3)' }}>
          <div className="error-icon-wrapper" style={{ 
            background: isLifecycleClosed ? 'rgba(56, 189, 248, 0.1)' : 'rgba(239, 68, 68, 0.1)', 
            color: isLifecycleClosed ? 'var(--primary-accent)' : 'var(--color-danger)'
          }}>
            {isLifecycleClosed ? '⏳' : '⚠️'}
          </div>
          <h2 className="error-title-premium">
            {isLifecycleClosed ? 'Session Transition' : 'System Error'}
          </h2>
          <p className="error-body-premium">
            {isLifecycleClosed 
              ? "The academic session is currently sealed for term-end processing. Your dashboard will automatically unlock once administration initializes the next cycle." 
              : errorMessage}
          </p>
          <button className={isLifecycleClosed ? "btn-glass" : "btn-retry"} onClick={() => window.location.reload()}>
            {isLifecycleClosed ? 'Refresh Status' : 'Try Again'}
          </button>
        </div>
      </main>
    )
  }

  const {
    active_year,
    active_term,
    current_form,
    academic_level,
    form_teacher,
    avg_grade,
    attendance_percentage,
    subjects_completed,
    subjects_total,
    work_in_progress_count,
    recent_grades,
    term_remark,
    performance_trend,
    is_term_locked,
    attendance_summary,
    ledger_balance,
    session_status,
    term_active,
    results_released,
    report_cards_released,
    conduct
  } = data

  const isArchived = session_status === 'TERM_INACTIVE';


  return (
    <div className={`student-dashboard premium-container ${isArchived ? 'is-archived' : ''}`}>
      {isArchived && (
        <div className="archive-banner animate-slide-down">
          <div className="banner-content-premium">
            <Clock size={16} />
            <span>Institutional Archive View: No active term detected. You are viewing historical records.</span>
          </div>
        </div>
      )}
      {/* Hero Section - Re-engineered for Visual Impact */}
      <div className="dashboard-hero-premium glass-panel">
        <div className="hero-shimmer"></div>
        <div className="hero-content">
          <div className="welcome-tag-premium">
            <Award size={14} />
            <span>Academic Excellence Portfolio</span>
          </div>
          <h1>Welcome back, <span className="text-gradient">{user?.full_name?.split(' ')[0] || 'Student'}</span>!</h1>
          <p className="term-status-premium">
            <span className={`pulse-dot ${is_term_locked ? 'locked' : ''}`}></span>
            {active_term} | Academic Session {active_year}
          </p>
          
          <div className="hero-actions">
            <button className="btn-glass" onClick={() => navigate(PATHS.STUDENT.PROFILE)}>
              View Profile Detail
            </button>
          </div>
        </div>
        
        <div className="hero-placement-premium">
          <div className="placement-card-premium glass-panel">
            <div className="placement-decoration"></div>
            <div className="card-label-premium">CURRENT PLACEMENT</div>
            <div className="form-name-premium">{current_form}</div>
            <div className="class-level-premium">{academic_level}</div>
            
            <div className="form-teacher-box">
              <div className="teacher-avatar-premium">
                {form_teacher?.avatar ? (
                  <img src={form_teacher.avatar} alt={form_teacher.name} className="teacher-img-mini" />
                ) : (
                  form_teacher?.name?.charAt(0) || 'T'
                )}
              </div>
              <div className="teacher-meta">
                <span className="meta-label">Class Teacher</span>
                <span className="meta-name">{form_teacher?.name || 'Not Assigned'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Stats Grid - Unified Glass Design */}
      <div className="stats-grid-premium">
        <div className="stat-card-premium glass-panel clickable" onClick={() => navigate(PATHS.STUDENT.SUBJECTS)}>
          <div className="stat-icon-wrapper subjects">
            <BookOpen size={24} />
          </div>
          <div className="stat-content">
            <div className="stat-value">
              {results_released ? `${subjects_completed || 0} / ${subjects_total || 0}` : 'Auditing...'}
            </div>
            <div className="stat-label">Academic Subjects</div>
            {results_released && (
              <div className="stat-progress-bar">
                 <div 
                   className="progress-fill" 
                   style={{ width: `${subjects_total > 0 ? (subjects_completed / subjects_total) * 100 : 0}%` }}
                 ></div>
              </div>
            )}
          </div>
        </div>
        
        <div className="stat-card-premium glass-panel clickable" onClick={() => navigate(PATHS.STUDENT.GRADES)}>
          <div className="stat-icon-wrapper average">
            <TrendingUp size={24} />
          </div>
          <div className="stat-content">
            <div className="stat-value">
              {results_released ? (
                (avg_grade !== null && avg_grade !== undefined) ? avg_grade.toFixed(1) : '—'
              ) : (
                <span className="status-badge-pending-mini">Pending Release</span>
              )}
            </div>
            <div className="stat-label">Current Average</div>
            {results_released ? (
              performance_trend !== null && performance_trend !== undefined ? (
                <div className={`stat-trend ${performance_trend >= 0 ? 'positive' : 'negative'}`}>
                  {performance_trend >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                  <span>{Math.abs(performance_trend).toFixed(1)}% vs last term</span>
                </div>
              ) : (
                <div className="stat-trend neutral">
                  <Minus size={12} />
                  <span>Stable vs last term</span>
                </div>
              )
            ) : (
              <div className="stat-subtext-mini">Vetting in progress...</div>
            )}
          </div>
        </div>
        
        <div className="stat-card-premium glass-panel clickable" onClick={() => navigate(PATHS.STUDENT.ATTENDANCE)}>
          <div className="stat-icon-wrapper attendance">
            <UserCheck size={24} />
          </div>
          <div className="stat-content">
            <div className="stat-value">{attendance_percentage !== undefined ? attendance_percentage.toFixed(0) + '%' : '—'}</div>
            <div className="stat-label">Attendance Rate</div>
            <div className="stat-subtext">{attendance_summary?.present || 0} Days Present</div>
          </div>
        </div>
        
        <div className="stat-card-premium glass-panel clickable" onClick={() => navigate(PATHS.STUDENT.FINANCE)}>
          <div className="stat-icon-wrapper finance">
            <CreditCard size={24} />
          </div>
          <div className="stat-content">
            <div className={`stat-value ${ledger_balance < 0 ? 'u-text-danger' : 'u-text-success'}`}>
              GH₵ {Math.abs(ledger_balance || 0).toFixed(2)}
            </div>
            <div className="stat-label">{ledger_balance < 0 ? 'Pending Debt' : 'Account Credit'}</div>
            <div className="stat-subtext">Click to Settlement Hub</div>
          </div>
        </div>

        <div className="stat-card-premium glass-panel clickable" onClick={() => setShowConductModal(true)}>
          <div className="stat-icon-wrapper average">
            <Gavel size={24} />
          </div>
          <div className="stat-content">
            <div className={`stat-value ${conduct?.score < 0 ? 'u-text-danger' : 'u-text-success'}`}>
              {conduct?.score >= 0 ? `+${conduct?.score}` : conduct?.score}
            </div>
            <div className="stat-label">Conduct Grade: {conduct?.grade?.split(' ')[1] || '(A)'}</div>
            <div className="stat-subtext">Eligibility: {conduct?.promotion_status || 'Promoted'}</div>
          </div>
        </div>
      </div>

      {/* Dashboard Lower Domain */}
      <div className="dashboard-lower-grid">
        <section className="snapshot-section glass-panel">
          <div className="panel-header-premium">
            <div className="header-title">
              <Calendar size={18} className="icon-gold" />
              <h3>Term Logistics</h3>
            </div>
          </div>
          <div className="snapshot-body">
            <div className="logistics-item">
              <span className="l-label">Term Status</span>
              <span className={`status-badge-premium ${is_term_locked ? 'locked' : (results_released ? 'active' : 'auditing')}`}>
                {is_term_locked ? 'Term Finalized' : (results_released ? 'Active Session' : 'Auditing Results')}
              </span>
            </div>
            <div className="logistics-item">
              <span className="l-label">Release Phase</span>
              <span className={`status-badge-premium ${results_released ? 'active' : 'locked'}`}>
                {results_released ? 'Published' : 'Confidential'}
              </span>
            </div>
            <div className="logistics-item">
              <span className="l-label">Current Form</span>
              <span className="l-value">{current_form}</span>
            </div>
            <div className="logistics-item">
              <span className="l-label">Academic Category</span>
              <span className="l-value">{academic_level}</span>
            </div>
            
            <button 
              className={`btn-premium-action ${isArchived ? 'disabled' : ''}`}
              onClick={() => !isArchived && navigate(PATHS.STUDENT.REPORT_CARD_ACTIVE)}
              disabled={isArchived}
            >
              <span>{isArchived ? 'Terminal Locked' : 'Access Assessment Terminal'}</span>
              <ChevronRight size={16} />
            </button>
          </div>
        </section>

        <section className="teacher-note-section glass-panel">
          <div className="panel-header-premium">
            <div className="header-title">
              <MessagesSquare size={18} className="icon-cyan" />
              <h3>Teacher's Narrative</h3>
            </div>
          </div>
          <div className="note-card-premium">
            <div className="quote-icon">"</div>
            <p className="note-body-text">
              {term_remark || "Official terminal remarks are currently pending final verification by your Class Teacher. Please check back during the examination finalization period."}
            </p>
            <div className="note-attribution">
              <div className="attribution-line"></div>
              <span>{form_teacher?.name || 'Class Teacher'}</span>
            </div>
          </div>
        </section>
      </div>

      {recent_grades && recent_grades.length > 0 && (
        <section className="recent-activity-section glass-panel">
          <div className="panel-header-premium">
            <div className="header-title">
              <TrendingUp size={18} className="icon-green" />
              <h3>Snapshot of Performance</h3>
            </div>
          </div>
          <div className="activity-table-container">
            <table className="premium-table">
              <thead>
                <tr>
                  <th>Subject Module</th>
                  <th>Released Score</th>
                  <th>Term Reference</th>
                  <th>Status Verification</th>
                </tr>
              </thead>
              <tbody>
                {recent_grades.map((grade, idx) => (
                  <tr key={idx}>
                    <td className="subject-name-cell">{grade.subject}</td>
                    <td className="score-cell">
                      <div className="score-viz">
                        <span className="score-text">{grade.score}</span>
                        <div className="score-bar-mini">
                          <div className="score-bar-fill" style={{ width: `${grade.score}%` }}></div>
                        </div>
                      </div>
                    </td>
                    <td className="term-cell">{grade.term}</td>
                    <td>
                      <span className={`verif-badge ${grade.score >= 50 ? 'verified' : (is_term_locked ? 'locked' : 'pending')}`}>
                        {grade.score >= 50 ? 'Released' : (is_term_locked ? 'Verified' : 'Pending')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ─── Conduct & Disciplinary Portfolio Modal ─────────────────── */}
      {showConductModal && (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setShowConductModal(false); }}>
          <div className="modal-content-card log-modal-wide student-conduct-modal">
            <div className="log-modal-header">
              <div>
                <h2>Conduct & Disciplinary Portfolio</h2>
                <p className="modal-subtitle">Track your behavior status, merits, demerits, and promotion standing.</p>
              </div>
              <button className="modal-close-btn" onClick={() => setShowConductModal(false)}><X size={20} /></button>
            </div>

            <div className="modal-body-scrollable">
              {/* Conduct Summary Widget */}
              <div className="conduct-summary-card-widget">
                <div className="conduct-summary-item">
                  <span className="summary-label">Active Term Conduct Score</span>
                  <span className={`summary-value ${conduct?.score < 0 ? 'score-negative' : 'score-positive'}`}>
                    {conduct?.score >= 0 ? `+${conduct?.score}` : conduct?.score} pts
                  </span>
                </div>
                <div className="conduct-summary-item">
                  <span className="summary-label">Conduct Grade</span>
                  <span className="summary-value grade-badge">{conduct?.grade}</span>
                </div>
                <div className="conduct-summary-item">
                  <span className="summary-label">Promotion Eligibility</span>
                  <span className={`summary-value eligibility-badge ${conduct?.promotion_status === 'Held for Conduct' ? 'status-held' : 'status-promoted'}`}>
                    {conduct?.promotion_status}
                  </span>
                </div>
              </div>
              <p className="conduct-remark-text">💡 <em>"{conduct?.remark}"</em></p>

              {/* Merits History */}
              <div className="conduct-portfolio-section">
                <h3>🌟 Positive Behavior & Merit History</h3>
                {conduct?.merits?.length === 0 ? (
                  <p className="empty-portfolio-text">No merit points logged yet for this term. Excel in academics, community service, or leadership to earn merit points!</p>
                ) : (
                  <div className="portfolio-history-list">
                    {conduct.merits.map((merit) => (
                      <div key={merit.id} className="portfolio-history-item merit-item">
                        <div className="portfolio-item-left">
                          <span className="item-pts font-mono">+{merit.points}</span>
                          <div>
                            <span className="item-reason">{merit.reason}</span>
                            <span className="item-date">{new Date(merit.created_at).toLocaleDateString()} • Recorded by {merit.recorded_by_name}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Disciplinary Incidents */}
              <div className="conduct-portfolio-section">
                <h3>⚖️ Disciplinary & Infractions History</h3>
                {conduct?.incidents?.length === 0 ? (
                  <p className="empty-portfolio-text">No disciplinary incidents registered this term. Excellent job maintaining good standing!</p>
                ) : (
                  <div className="portfolio-history-list">
                    {conduct.incidents.map((inc) => (
                      <div key={inc.id} className="portfolio-history-item incident-item-row">
                        <div className="portfolio-item-main">
                          <div className="portfolio-item-header">
                            <span className={`badge severity-${inc.severity.toLowerCase()}`}>
                              {inc.severity_display}
                            </span>
                            <span className="item-title-text">{inc.title}</span>
                            <span className="item-date-text">{inc.incident_date}</span>
                          </div>
                          <p className="item-desc-text">{inc.description}</p>
                          <div className="item-meta-text">
                            <span><strong>Sanction:</strong> {inc.sanction_type_display} ({inc.is_served ? 'Served' : 'Pending'})</span>
                            {inc.surcharge_amount > 0 && (
                              <span className="surcharge-badge-mini">Surcharge: GH₵{inc.surcharge_amount}</span>
                            )}
                          </div>
                          {inc.override_justification && (
                            <p className="item-override-text">⚠️ <strong>Justification Note:</strong> {inc.override_justification}</p>
                          )}
                        </div>

                        {/* Appeal Action */}
                        <div className="portfolio-item-actions">
                          {inc.appeal_status ? (
                            <span className={`appeal-status-badge ${inc.appeal_status.toLowerCase()}`}>
                              Appeal: {inc.appeal_status === 'PENDING' ? 'Pending Review' : (inc.appeal_status === 'APPROVED' ? 'Approved' : 'Rejected')}
                            </span>
                          ) : (
                            inc.status === 'RESOLVED' && (
                              <button 
                                className="btn-appeal-mini"
                                onClick={() => setAppealIncidentId(inc.id)}
                              >
                                Contest / Appeal
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="modal-actions-row">
              <button className="btn-glass" onClick={() => setShowConductModal(false)}>Close Portfolio</button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Appeal Contest Input Form Sub-Modal ────────────────────── */}
      {appealIncidentId && (
        <div className="modal-backdrop" style={{ zIndex: 9999 }} onClick={(e) => { if (e.target === e.currentTarget) setAppealIncidentId(null); }}>
          <div className="modal-content-card" style={{ maxWidth: '500px' }}>
            <div className="log-modal-header">
              <h2>Contest/Appeal Disciplinary Incident</h2>
              <button className="modal-close-btn" onClick={() => setAppealIncidentId(null)}><X size={20} /></button>
            </div>
            <form onSubmit={handleAppealSubmit}>
              <div className="form-group" style={{ margin: '1rem 0' }}>
                <label className="form-label">Explain your appeal or justification *</label>
                <textarea 
                  className="form-input" 
                  rows={4}
                  required
                  placeholder="Explain why you are contesting this incident. Provide any evidence or details for the disciplinary committee to review."
                  value={appealReason}
                  onChange={(e) => setAppealReason(e.target.value)}
                  style={{ width: '100%', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '0.8rem', borderRadius: '6px' }}
                />
              </div>
              <div className="modal-actions-row">
                <button type="button" className="btn-glass" onClick={() => setAppealIncidentId(null)}>Cancel</button>
                <button type="submit" className="btn-appeal" disabled={appealing} style={{ background: 'var(--color-primary)', color: '#fff', border: 'none', padding: '0.6rem 1.2rem', borderRadius: '6px', cursor: 'pointer' }}>
                  {appealing ? 'Submitting Appeal...' : 'Submit Appeal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}



