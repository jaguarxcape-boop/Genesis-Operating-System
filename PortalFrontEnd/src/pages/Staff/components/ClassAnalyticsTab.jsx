import React, { useState, useEffect } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, Cell
} from 'recharts'
import {
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Award,
  TrendingDown,
  Activity,
  AlertCircle,
  BookOpen,
  BarChart3,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Bot,
  Lightbulb,
  Target,
  ShieldCheck,
  Info,
  Users
} from 'lucide-react'
import { teacherGetClassAnalytics, teacherGetClassAnalyticsAI } from '../../../api/staff/teacher'
import { usePremiumNotification } from '../../../context/PremiumNotificationProvider'
import AIRotatingPulseLoader from '../../../components/Common/AIRotatingPulseLoader'
import './ClassAnalyticsTab.css'

const FLAG_CONFIG = {
  FAILING:   { icon: AlertCircle,   color: '#ef4444', bg: '#fee2e2', label: 'Failing' },
  SLIPPING:  { icon: TrendingDown,  color: '#f59e0b', bg: '#fef3c7', label: 'Slipping' },
  EXAM_RISK: { icon: AlertTriangle, color: '#f97316', bg: '#ffedd5', label: 'Exam Risk' },
}

const STATUS_CLASS = {
  FAILING:   'status-failing',
  SLIPPING:  'status-slipping',
  EXAM_RISK: 'status-exam-risk',
}

const CHART_COLORS = ['#06b6d4', '#0891b2', '#0e7490', '#155e75', '#164e63']
const PCT_COLORS = { fail: '#ef4444', warn: '#f59e0b', good: '#10b981', none: '#94a3b8' }

export default function ClassAnalyticsTab({ assignmentId, type }) {
  const { notify } = usePremiumNotification()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [aiAnalysis, setAiAnalysis] = useState(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState(null)
  const [trendsOpen, setTrendsOpen] = useState(false)

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        setLoading(true)
        const res = await teacherGetClassAnalytics(assignmentId, type)
        setData(res)
      } catch (err) {
        console.error('Analytics failed:', err)
        setError('Failed to load class analytics.')
      } finally {
        setLoading(false)
      }
    }
    fetchAnalytics()
  }, [assignmentId, type])

  if (loading) return (
    <div className="analytics-loading">
      <div className="modern-spinner" />
      <p>Analyzing class performance...</p>
    </div>
  )

  if (error || !data) return (
    <div className="analytics-error">
      <AlertTriangle size={48} />
      <h3>Analytics Unavailable</h3>
      <p>{error || 'No performance data recorded yet for this class.'}</p>
    </div>
  )

  const { overview, entry_progress, component_performance, distribution, flagged_students, top_performers, trajectory, comparison, current_form } = data

  const generateAIAnalysis = async () => {
    try {
      setAiLoading(true)
      setAiError(null)
      const response = await teacherGetClassAnalyticsAI(assignmentId, type)
      setAiAnalysis(response.analysis)
      if (response.cached) {
        notify(response.message || 'No data has changed. Showing the latest saved AI analysis.', 'info')
      } else {
        notify('AI analysis generated and saved for the current grade data.', 'success')
      }
    } catch (err) {
      setAiError(err?.message || 'Unable to generate qualitative analysis.')
    } finally {
      setAiLoading(false)
    }
  }

        const getPctColor = (pct) => {
    if (pct === null || pct === undefined) return PCT_COLORS.none
    if (pct >= 70) return PCT_COLORS.good
    if (pct >= 50) return PCT_COLORS.warn
    return PCT_COLORS.fail
  }

  const renderFlaggedStudents = () => (
    <section className="analytics-section flagged-students">
      <div className="section-header">
        <h2><AlertCircle size={20} /> Students to Watch</h2>
      </div>
      {flagged_students.length === 0 ? (
        <p className="empty-state">No students need immediate attention. Well done.</p>
      ) : (
        <ul className="student-flag-list">
          {flagged_students.map(s => (
            <li key={s.id} className="flag-row">
              {s.flags && s.flags.length > 0 ? s.flags.map((f, i) => {
                const cfg = FLAG_CONFIG[f.type] || FLAG_CONFIG.FAILING
                const Icon = cfg.icon
                return (
                  <span key={i} className="flag-badge" style={{ background: cfg.bg, color: cfg.color }}>
                    <Icon size={12} /> {cfg.label}
                  </span>
                )
              }) : (
                <span className="status-dot status-exam-risk" />
              )}
              <span className="student-name">{s.name}</span>
              <span className="student-score">{s.score !== null ? `${s.score}%` : '\u2014'}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )

  const renderTopPerformers = () => (
    <section className="analytics-section top-performers">
      <div className="section-header">
        <h2><Award size={20} /> Top Performers</h2>
      </div>
      {top_performers.length === 0 ? (
        <p className="empty-state">No completed grades yet.</p>
      ) : (
        <ul className="top-performer-list">
          {top_performers.map((s, idx) => (
            <li key={s.id} className="top-performer-row">
              <span className="rank-badge" style={{ background: idx === 0 ? '#fef3c7' : '#ecfeff', color: idx === 0 ? '#d97706' : '#0891b2' }}>
                {idx + 1}
              </span>
              <span className="student-name">{s.name}</span>
              <span className="student-score" style={{ color: '#10b981' }}>Score: {s.score}%</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
  const renderStatCards = () => (
    <div className="stat-cards-grid">
      <div className="stat-card">
        <span className="stat-label">Class Average</span>
        <span className="stat-value">{overview?.average !== null ? `${overview?.average}%` : '\u2014'}</span>
      </div>
      <div className="stat-card">
        <span className="stat-label">Students to Watch</span>
        <span className="stat-value">{flagged_students.length}</span>
      </div>
      <div className="stat-card">
        <span className="stat-label">Top Performer</span>
        <span className="stat-value">{top_performers.length > 0 ? top_performers[0].name : '\u2014'}</span>
      </div>
    </div>
  )

  const renderEntryProgress = () => (
    <section className="analytics-section entry-progress">
      <div className="section-header">
        <h2><CheckCircle2 size={20} /> Marks Entered</h2>
      </div>
      <div className="progress-list">
        {entry_progress.map(ep => {
          const pct = ep.total > 0 ? Math.round((ep.entered / ep.total) * 100) : 0
          const isComplete = ep.entered === ep.total && ep.total > 0
          return (
            <div key={ep.field} className="progress-item">
              <span className="progress-label">{ep.label}</span>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${pct}%`,
                    background: isComplete ? PCT_COLORS.good : '#0891b2',
                  }}
                />
              </div>
              <span className="progress-count">{ep.entered}/{ep.total}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
  const renderTrends = () => (
    <section className="analytics-section trends">
      <button
        type="button"
        className="trends-toggle"
        onClick={() => setTrendsOpen(!trendsOpen)}
        aria-expanded={trendsOpen}
      >
        <span><BarChart3 size={20} /> Trends &amp; Patterns</span>
        {trendsOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>
      {trendsOpen && (
        <div className="trends-content">
          {component_performance.length > 0 && (
            <div className="chart-panel">
              <h3><Activity size={18} /> Component Scores</h3>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={component_performance} layout="vertical" margin={{ top: 0, right: 20, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(148,163,184,0.12)" />
                    <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis type="category" dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                    <Tooltip cursor={{ fill: 'rgba(148,163,184,0.05)' }} contentStyle={{ borderRadius: '10px', border: 'none', boxShadow: '0 8px 16px rgba(0,0,0,0.08)' }} />
                    <Bar dataKey="percentage" radius={[0, 6, 6, 0]}>
                      {component_performance.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={getPctColor(entry.percentage)} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
          {trajectory && trajectory.length > 0 && (
            <div className="chart-panel">
              <h3><TrendingUp size={18} /> Within-Term Trend</h3>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={trajectory} margin={{ top: 0, right: 20, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip cursor={{ stroke: '#cbd5e1' }} contentStyle={{ borderRadius: '10px', border: 'none', boxShadow: '0 8px 16px rgba(0,0,0,0.08)' }} />
                    <Line type="monotone" dataKey="value" stroke="#0891b2" strokeWidth={2.5} dot={{ r: 4, fill: '#0891b2' }} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
          {distribution.length > 0 && (
            <div className="chart-panel">
              <h3><Activity size={18} /> Grade Distribution (Completed Only)</h3>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={distribution} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="grade" axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 600, fill: '#64748b' }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} allowDecimals={false} />
                    <Tooltip cursor={{ fill: 'rgba(148,163,184,0.05)' }} contentStyle={{ borderRadius: '10px', background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)' }} />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {distribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
          {comparison.length > 0 && (
            <div className="chart-panel">
              <h3><BookOpen size={18} /> Class Comparison</h3>
              <div className="table-wrap">
                <table className="comparison-table">
                  <thead>
                    <tr>
                      <th>Component</th>
                      <th className="current-form">{current_form}</th>
                      {comparison.map((c, i) => <th key={i}>{c.form_name}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {component_performance.filter(cp => cp.percentage !== null).map(cp => (
                      <tr key={cp.field}>
                        <td className="label">{cp.label}</td>
                        <td className="current" style={{ color: getPctColor(cp.percentage) }}>{cp.percentage}%</td>
                        {comparison.map((c, i) => {
                          const otherPct = c.components[cp.field]
                          return (
                            <td key={i} className="compare" style={{ color: getPctColor(otherPct) }}>
                              {otherPct !== null ? `${otherPct}%` : '\u2014'}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                    <tr className="overall-row">
                      <td className="label">Overall</td>
                      <td className="current" style={{ color: getPctColor(overview.average) }}>
                        {overview.average !== null ? `${overview.average}%` : '\u2014'}
                      </td>
                      {comparison.map((c, i) => (
                        <td key={i} className="compare" style={{ color: getPctColor(c.overall_avg) }}>
                          {c.overall_avg !== null ? `${c.overall_avg}%` : '\u2014'}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
  const renderAIAnalysis = () => (
    <section className="analytics-section ai-analysis">
      <div className="ai-prompt">
        <div className="ai-prompt-text">
          <h3>Qualitative Analysis</h3>
          <p>Ask AI to explain the verified class patterns and suggest practical teaching actions.</p>
        </div>
        <button type="button" onClick={generateAIAnalysis} disabled={aiLoading} className={`btn-ai ${aiLoading ? 'loading' : ''}`}>
          <Sparkles size={15} />
          {aiLoading ? 'Preparing analysis...' : 'Generate AI analysis'}
        </button>
      </div>
      {aiError && <div className="ai-error">{aiError}</div>}
      {aiLoading && (
        <AIRotatingPulseLoader
          title="Qualitative Class Analysis"
          subtitle="Interpreting grade distributions, identifying at-risk patterns, and synthesizing practical teaching actions"
          modelName="Gemini 3.7 Flash"
          steps={[
            "Parsing class component scores & grade distribution baseline...",
            "Evaluating performance anomalies & students to watch...",
            "Formulating qualitative pedagogical guidance via Gemini 3.7 Flash..."
          ]}
        />
      )}
      {aiAnalysis && (
        <div className="ai-result">
          <div className="ai-result-header-row">
            <h3>AI Analysis</h3>
            <span className="ai-model-pill-sm">
              <Bot size={12} />
              <span>Model: Gemini 3.7 Flash</span>
            </span>
          </div>
          <p className="summary">{aiAnalysis.summary}</p>

          {aiAnalysis.key_findings?.length > 0 && (
            <div className="ai-card ai-card--findings">
              <div className="ai-card__header">
                <Lightbulb size={16} />
                <h4>Key Findings & Patterns</h4>
              </div>
              <div className="ai-findings-list">
                {aiAnalysis.key_findings.map((finding, index) => (
                  <div key={index} className="ai-finding-item">
                    <div className="ai-finding-top">
                      <strong className="ai-finding-title">{finding.title}</strong>
                      {finding.confidence && (
                        <span className={`ai-confidence-pill ai-confidence-pill--${finding.confidence.toLowerCase()}`}>
                          {finding.confidence} Confidence
                        </span>
                      )}
                    </div>
                    {finding.insight && <p className="ai-finding-insight">{finding.insight}</p>}
                    {finding.evidence && (
                      <p className="ai-finding-sub">
                        <span className="ai-sub-label">Evidence:</span> {finding.evidence}
                      </p>
                    )}
                    {finding.instructional_implication && (
                      <p className="ai-finding-sub ai-finding-implication">
                        <span className="ai-sub-label">Instructional Implication:</span> {finding.instructional_implication}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {aiAnalysis.student_insights?.length > 0 && (
            <div className="ai-card ai-card--students">
              <div className="ai-card__header">
                <Activity size={16} />
                <h4>Per-Student Diagnostics</h4>
              </div>
              <div className="ai-student-grid">
                {aiAnalysis.student_insights.map((insight, index) => (
                  <div key={index} className={`ai-student-item ai-student-item--${(insight.priority || 'LOW').toLowerCase()}`}>
                    <div className="ai-student-item__name">
                      <span>{insight.name}</span>
                      <span className={`ai-priority-badge ai-priority-badge--${(insight.priority || 'LOW').toLowerCase()}`}>
                        {insight.priority || 'LOW'} Priority
                      </span>
                    </div>
                    <p className="ai-student-item__diagnosis">{insight.diagnosis}</p>
                    {insight.evidence && (
                      <p className="ai-student-item__evidence">
                        <strong>Evidence:</strong> {insight.evidence}
                      </p>
                    )}
                    {insight.instructional_implication && (
                      <p className="ai-student-item__action">
                        <strong>Action:</strong> {insight.instructional_implication}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {aiAnalysis.support_groups?.length > 0 && (
            <div className="ai-card ai-card--groups">
              <div className="ai-card__header">
                <Users size={16} />
                <h4>Targeted Support & Intervention Groups</h4>
              </div>
              <div className="ai-groups-grid">
                {aiAnalysis.support_groups.map((group, index) => (
                  <div key={index} className="ai-group-item">
                    <div className="ai-group-title">
                      <h5>{group.label}</h5>
                      <span className="ai-group-count">{group.count || group.students?.length || 0} Learners</span>
                    </div>
                    {group.students?.length > 0 && (
                      <div className="ai-group-students">
                        {group.students.map((st, i) => (
                          <span key={i} className="ai-group-student-tag">{st}</span>
                        ))}
                      </div>
                    )}
                    {group.reason && (
                      <p className="ai-group-reason"><strong>Why:</strong> {group.reason}</p>
                    )}
                    {group.recommended_action && (
                      <p className="ai-group-action"><strong>Intervention:</strong> {group.recommended_action}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {aiAnalysis.strengths?.length > 0 && (
            <div className="ai-card ai-card--strengths">
              <div className="ai-card__header">
                <ShieldCheck size={16} />
                <h4>Strengths</h4>
              </div>
              <ul className="ai-card__list">
                {aiAnalysis.strengths.map((strength, index) => (
                  <li key={index}>{strength}</li>
                ))}
              </ul>
            </div>
          )}

          {aiAnalysis.recommended_actions?.length > 0 && (
            <div className="ai-card ai-card--actions">
              <div className="ai-card__header">
                <Target size={16} />
                <h4>Recommended Actions</h4>
              </div>
              <ol className="ai-card__list ai-card__list--numbered">
                {aiAnalysis.recommended_actions.map((action, index) => (
                  <li key={index}>{action}</li>
                ))}
              </ol>
            </div>
          )}

          {aiAnalysis.limitations?.length > 0 && (
            <div className="ai-card ai-card--limitations">
              <div className="ai-card__header">
                <Info size={16} />
                <h4>Data Limitations</h4>
              </div>
              <p className="ai-card__text">{aiAnalysis.limitations.join(' ')}</p>
            </div>
          )}
        </div>
      )}
    </section>
  )

  return (
    <div className="class-analytics-tab">
      {renderFlaggedStudents()}
      {renderTopPerformers()}
      {renderStatCards()}
      {renderEntryProgress()}
      {renderTrends()}
      {renderAIAnalysis()}
    </div>
  )
}
