import React, { useState, useEffect } from 'react'
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  LineChart, Line, Cell
} from 'recharts'
import { 
  TrendingUp, 
  AlertTriangle, 
  Users, 
  CheckCircle2, 
  Award,
  TrendingDown,
  Activity,
  AlertCircle,
  ArrowDown,
  BookOpen,
  BarChart3
} from 'lucide-react'
import { teacherGetClassAnalytics } from '../../../api/staff/teacher'

const FLAG_CONFIG = {
  FAILING:   { icon: AlertCircle,   color: '#ef4444', bg: '#fee2e2', label: 'Failing' },
  SLIPPING:  { icon: TrendingDown,  color: '#f59e0b', bg: '#fef3c7', label: 'Slipping' },
  EXAM_RISK: { icon: AlertTriangle, color: '#f97316', bg: '#ffedd5', label: 'Exam Risk' },
}

export default function ClassAnalyticsTab({ assignmentId, type }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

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
    <div className="analytics-loading" style={{ padding: '40px', textAlign: 'center' }}>
      <div className="modern-spinner"></div>
      <p style={{ marginTop: '16px', color: '#64748b' }}>Analyzing class performance...</p>
    </div>
  )

  if (error || !data) return (
    <div className="analytics-error" style={{ padding: '40px', textAlign: 'center' }}>
      <AlertTriangle size={48} color="#ef4444" style={{ margin: '0 auto 16px' }} />
      <h3>Analytics Unavailable</h3>
      <p style={{ color: '#64748b' }}>{error || 'No performance data recorded yet for this class.'}</p>
    </div>
  )

  const { overview, entry_progress, component_performance, distribution, flagged_students, top_performers, trajectory, comparison, current_form } = data

  const BAR_COLORS = ['#06b6d4', '#0891b2', '#0e7490', '#155e75', '#164e63']

  // Color based on percentage
  const getPctColor = (pct) => {
    if (pct === null || pct === undefined) return '#94a3b8'
    if (pct >= 70) return '#10b981'
    if (pct >= 50) return '#f59e0b'
    return '#ef4444'
  }

  return (
    <div className="class-analytics-tab" style={{ padding: '0' }}>
      
      {/* ============================================= */}
      {/* SECTION 1: Entry Progress */}
      {/* ============================================= */}
      <div className="glass-panel" style={{ padding: '20px', marginBottom: '20px' }}>
        <h3 style={{ margin: '0 0 16px', fontSize: '0.9rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CheckCircle2 size={18} style={{ color: '#0891b2' }} />
          Entry Progress
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {entry_progress.map(ep => {
            const pct = ep.total > 0 ? Math.round((ep.entered / ep.total) * 100) : 0
            const isComplete = ep.entered === ep.total && ep.total > 0
            return (
              <div key={ep.field} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b', minWidth: '90px', textAlign: 'right' }}>
                  {ep.label}
                </span>
                <div style={{ flex: 1, height: '8px', borderRadius: '4px', background: 'rgba(148, 163, 184, 0.15)', overflow: 'hidden' }}>
                  <div style={{ 
                    width: `${pct}%`, height: '100%', borderRadius: '4px', 
                    background: isComplete ? '#10b981' : pct > 0 ? '#0891b2' : 'transparent',
                    transition: 'width 0.5s ease'
                  }} />
                </div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: isComplete ? '#10b981' : '#64748b', minWidth: '55px' }}>
                  {ep.entered}/{ep.total}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {/* ============================================= */}
      {/* SECTION 2: Overview KPIs */}
      {/* ============================================= */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', 
        gap: '12px', 
        marginBottom: '20px' 
      }}>
        <div className="stat-card glass-panel" style={{ padding: '16px' }}>
          <p style={{ margin: 0, fontSize: '0.65rem', color: '#64748b', fontWeight: 600, letterSpacing: '0.05em' }}>COMPLETION</p>
          <h2 style={{ margin: '4px 0 0', fontSize: '1.5rem', fontWeight: 800 }}>
            {overview.completed}<span style={{ fontSize: '0.9rem', fontWeight: 500, color: '#94a3b8' }}>/{overview.total_roster}</span>
          </h2>
        </div>
        <div className="stat-card glass-panel" style={{ padding: '16px' }}>
          <p style={{ margin: 0, fontSize: '0.65rem', color: '#64748b', fontWeight: 600, letterSpacing: '0.05em' }}>CLASS AVG</p>
          <h2 style={{ margin: '4px 0 0', fontSize: '1.5rem', fontWeight: 800, color: overview.average !== null ? getPctColor(overview.average) : '#94a3b8' }}>
            {overview.average !== null ? `${overview.average}%` : '—'}
          </h2>
        </div>
        <div className="stat-card glass-panel" style={{ padding: '16px' }}>
          <p style={{ margin: 0, fontSize: '0.65rem', color: '#64748b', fontWeight: 600, letterSpacing: '0.05em' }}>PASS RATE</p>
          <h2 style={{ margin: '4px 0 0', fontSize: '1.5rem', fontWeight: 800, color: overview.pass_rate !== null ? getPctColor(overview.pass_rate) : '#94a3b8' }}>
            {overview.pass_rate !== null ? `${overview.pass_rate}%` : '—'}
          </h2>
        </div>
        <div className="stat-card glass-panel" style={{ padding: '16px' }}>
          <p style={{ margin: 0, fontSize: '0.65rem', color: '#64748b', fontWeight: 600, letterSpacing: '0.05em' }}>NEEDS ATTENTION</p>
          <h2 style={{ margin: '4px 0 0', fontSize: '1.5rem', fontWeight: 800, color: overview.needs_attention > 0 ? '#ef4444' : '#10b981' }}>
            {overview.needs_attention}
          </h2>
        </div>
      </div>

      {/* ============================================= */}
      {/* SECTION 3: Component Performance + Trajectory */}
      {/* ============================================= */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: window.innerWidth < 768 ? '1fr' : '1fr 1fr', 
        gap: '20px', 
        marginBottom: '20px' 
      }}>
        {/* Component Performance Bar Chart */}
        <div className="glass-panel" style={{ padding: '20px', overflow: 'hidden' }}>
          <h3 style={{ margin: '0 0 16px', fontSize: '0.9rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BarChart3 size={18} style={{ color: '#0891b2' }} />
            Component Breakdown
          </h3>
          <div style={{ height: '220px', width: '100%' }}>
            <ResponsiveContainer width="99%" height="100%">
              <BarChart 
                data={component_performance.filter(c => c.percentage !== null)} 
                margin={{ top: 5, right: 10, left: -15, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                <XAxis 
                  dataKey="label" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 10, fontWeight: 600, fill: '#64748b' }} 
                />
                <YAxis 
                  domain={[0, 100]}
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip 
                  cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                  contentStyle={{ borderRadius: '12px', background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.5)' }}
                  labelStyle={{ color: '#fff', fontWeight: 800, marginBottom: '4px' }}
                  formatter={(value, name, props) => {
                    const item = props.payload
                    return [`${item.class_avg}/${item.max_score} (${value}%)`, 'Class Avg']
                  }}
                />
                <Bar dataKey="percentage" radius={[6, 6, 0, 0]}>
                  {component_performance.filter(c => c.percentage !== null).map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={getPctColor(entry.percentage)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Within-Term Trajectory */}
        <div className="glass-panel" style={{ padding: '20px', overflow: 'hidden' }}>
          <h3 style={{ margin: '0 0 16px', fontSize: '0.9rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <TrendingUp size={18} style={{ color: '#0891b2' }} />
            Within-Term Trajectory
          </h3>
          <div style={{ height: '220px', width: '100%' }}>
            {trajectory.length > 1 ? (
              <ResponsiveContainer width="99%" height="100%">
                <LineChart data={trajectory} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis 
                    domain={[0, 100]} 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)' }}
                    labelStyle={{ color: '#fff', fontWeight: 800 }}
                    formatter={(value) => [`${value}%`, 'Class Avg']}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="value" 
                    stroke="#0891b2" 
                    strokeWidth={3} 
                    dot={{ r: 5, fill: '#0891b2', strokeWidth: 2, stroke: '#fff' }}
                    activeDot={{ r: 7 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                Enter at least 2 components to see the trajectory.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ============================================= */}
      {/* SECTION 4: Flagged Students + Top Performers */}
      {/* ============================================= */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: window.innerWidth < 1024 ? '1fr' : '1fr 1fr', 
        gap: '20px',
        marginBottom: '20px'
      }}>
        {/* Flagged Students (Smart "Who Needs Help") */}
        <div className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertTriangle size={18} color="#ef4444" />
              Needs Attention
            </h3>
            {flagged_students.length > 0 && (
              <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#ef4444', background: 'rgba(239, 68, 68, 0.1)', padding: '2px 8px', borderRadius: '12px' }}>
                {flagged_students.length} FLAGGED
              </span>
            )}
          </div>
          <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
            {flagged_students.length > 0 ? flagged_students.map(s => (
              <div key={s.id} style={{ 
                padding: '12px', marginBottom: '8px', borderRadius: '10px',
                background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '0.875rem', fontWeight: 700 }}>{s.name}</span>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    {s.flags.map((f, i) => {
                      const cfg = FLAG_CONFIG[f.type] || FLAG_CONFIG.FAILING
                      const Icon = cfg.icon
                      return (
                        <span key={i} style={{ 
                          fontSize: '0.65rem', fontWeight: 700, color: cfg.color, 
                          background: cfg.bg, padding: '2px 8px', borderRadius: '8px',
                          display: 'flex', alignItems: 'center', gap: '3px'
                        }}>
                          <Icon size={10} />
                          {cfg.label}
                        </span>
                      )
                    })}
                  </div>
                </div>
                {/* Show flag details */}
                {s.flags.map((f, i) => (
                  <p key={i} style={{ margin: '2px 0', fontSize: '0.75rem', color: '#94a3b8' }}>
                    {f.detail}
                  </p>
                ))}
              </div>
            )) : (
              <div style={{ padding: '30px', textAlign: 'center', color: '#10b981', fontSize: '0.85rem' }}>
                <CheckCircle2 size={32} style={{ margin: '0 auto 8px', display: 'block' }} />
                No students flagged. Great work!
              </div>
            )}
          </div>
        </div>

        {/* Top Performers */}
        <div className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Award size={18} color="#0891b2" />
              Top Performers
            </h3>
            {top_performers.length > 0 && (
              <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0891b2', background: 'rgba(8, 145, 178, 0.1)', padding: '2px 8px', borderRadius: '12px' }}>
                TOP {top_performers.length}
              </span>
            )}
          </div>
          <div>
            {top_performers.length > 0 ? top_performers.map((s, idx) => (
              <div key={s.id} style={{ 
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
                padding: '12px 0', borderBottom: '1px solid rgba(255,255,255,0.05)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ 
                    width: '32px', height: '32px', borderRadius: '50%', 
                    background: idx === 0 ? '#fef3c7' : '#ecfeff', 
                    color: idx === 0 ? '#d97706' : '#0891b2', 
                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8rem' 
                  }}>
                    {idx + 1}
                  </div>
                  <div>
                    <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 600 }}>{s.name}</p>
                    <p style={{ margin: 0, fontSize: '0.75rem', color: '#10b981' }}>Score: {s.score}%</p>
                  </div>
                </div>
                <TrendingUp size={16} color="#0891b2" />
              </div>
            )) : (
              <p style={{ textAlign: 'center', padding: '20px', color: '#94a3b8', fontSize: '0.85rem' }}>No completed grades yet.</p>
            )}
          </div>
        </div>
      </div>

      {/* ============================================= */}
      {/* SECTION 5: Grade Distribution */}
      {/* ============================================= */}
      {distribution.length > 0 && (
        <div className="glass-panel" style={{ padding: '20px', marginBottom: '20px', overflow: 'hidden' }}>
          <h3 style={{ margin: '0 0 16px', fontSize: '0.9rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Activity size={18} style={{ color: '#0891b2' }} />
            Grade Distribution (Completed Only)
          </h3>
          <div style={{ height: '200px', width: '100%' }}>
            <ResponsiveContainer width="99%" height="100%">
              <BarChart data={distribution} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="grade" axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 600, fill: '#64748b' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} allowDecimals={false} />
                <Tooltip 
                  cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                  contentStyle={{ borderRadius: '12px', background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)' }}
                  labelStyle={{ color: '#fff', fontWeight: 800 }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {distribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={BAR_COLORS[index % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ============================================= */}
      {/* SECTION 6: Class Comparison */}
      {/* ============================================= */}
      {comparison.length > 0 && (
        <div className="glass-panel" style={{ padding: '20px' }}>
          <h3 style={{ margin: '0 0 16px', fontSize: '0.9rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BookOpen size={18} style={{ color: '#0891b2' }} />
            Class Comparison
          </h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid rgba(255,255,255,0.1)' }}>
                  <th style={{ textAlign: 'left', padding: '8px 12px', fontWeight: 700, color: '#64748b' }}>Component</th>
                  <th style={{ textAlign: 'center', padding: '8px 12px', fontWeight: 700, color: '#0891b2' }}>{current_form}</th>
                  {comparison.map((c, i) => (
                    <th key={i} style={{ textAlign: 'center', padding: '8px 12px', fontWeight: 700, color: '#64748b' }}>{c.form_name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {component_performance.filter(cp => cp.percentage !== null).map(cp => (
                  <tr key={cp.field} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <td style={{ padding: '8px 12px', fontWeight: 600 }}>{cp.label}</td>
                    <td style={{ textAlign: 'center', padding: '8px 12px', fontWeight: 700, color: getPctColor(cp.percentage) }}>
                      {cp.percentage}%
                    </td>
                    {comparison.map((c, i) => {
                      const otherPct = c.components[cp.field]
                      return (
                        <td key={i} style={{ textAlign: 'center', padding: '8px 12px', fontWeight: 700, color: getPctColor(otherPct) }}>
                          {otherPct !== null ? `${otherPct}%` : '—'}
                        </td>
                      )
                    })}
                  </tr>
                ))}
                {/* Overall row */}
                <tr style={{ borderTop: '2px solid rgba(255,255,255,0.1)' }}>
                  <td style={{ padding: '8px 12px', fontWeight: 800 }}>Overall</td>
                  <td style={{ textAlign: 'center', padding: '8px 12px', fontWeight: 800, color: getPctColor(overview.average) }}>
                    {overview.average !== null ? `${overview.average}%` : '—'}
                  </td>
                  {comparison.map((c, i) => (
                    <td key={i} style={{ textAlign: 'center', padding: '8px 12px', fontWeight: 800, color: getPctColor(c.overall_avg) }}>
                      {c.overall_avg !== null ? `${c.overall_avg}%` : '—'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
