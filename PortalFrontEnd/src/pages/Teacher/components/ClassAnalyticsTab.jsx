import React, { useState, useEffect } from 'react'
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  LineChart, Line, AreaChart, Area, Cell 
} from 'recharts'
import { 
  TrendingUp, 
  AlertTriangle, 
  Users, 
  Target, 
  Award,
  ChevronRight,
  TrendingDown,
  Activity
} from 'lucide-react'
import { teacherGetClassAnalytics } from '../../../api/teacher/teacher'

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
      <p style={{ marginTop: '16px', color: '#64748b' }}>Analyzing class performance trends...</p>
    </div>
  )

  if (error || !data) return (
    <div className="analytics-error" style={{ padding: '40px', textAlign: 'center' }}>
      <AlertTriangle size={48} color="#ef4444" style={{ margin: '0 auto 16px' }} />
      <h3>Analytics Unavailable</h3>
      <p style={{ color: '#64748b' }}>{error || 'No performance data recorded yet for this class.'}</p>
    </div>
  )

  const { overview, distribution, at_risk, top_performers, trend } = data

  const COLORS = ['#0891b2', '#0e7490', '#155e75', '#164e63', '#06b6d4', '#22d3ee', '#67e8f9', '#a5f3fc', '#ecfeff']

  return (
    <div className="class-analytics-tab">
      {/* Overview Cards */}
      <div className="analytics-overview-grid" style={{ 
        display: 'grid', 
        gridTemplateColumns: window.innerWidth < 768 ? 'repeat(2, 1fr)' : 'repeat(auto-fit, minmax(200px, 1fr))', 
        gap: window.innerWidth < 768 ? '10px' : '20px', 
        marginBottom: '24px' 
      }}>
        <div className="stat-card glass-panel" style={{ padding: window.innerWidth < 768 ? '15px' : '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <p style={{ margin: 0, fontSize: '0.7rem', color: '#64748b', fontWeight: 600 }}>CLASS AVG</p>
              <h2 style={{ margin: '4px 0', fontSize: window.innerWidth < 768 ? '1.25rem' : '1.75rem', fontWeight: 800 }}>{overview.average}%</h2>
            </div>
            <div style={{ padding: '6px', borderRadius: '8px', background: 'rgba(8, 145, 178, 0.1)', color: '#0891b2' }}>
              <TrendingUp size={16} />
            </div>
          </div>
        </div>

        <div className="stat-card glass-panel" style={{ padding: window.innerWidth < 768 ? '15px' : '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <p style={{ margin: 0, fontSize: '0.7rem', color: '#64748b', fontWeight: 600 }}>PASS RATE</p>
              <h2 style={{ margin: '4px 0', fontSize: window.innerWidth < 768 ? '1.25rem' : '1.75rem', fontWeight: 800 }}>{overview.pass_rate}%</h2>
            </div>
            <div style={{ padding: '6px', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }}>
              <Target size={16} />
            </div>
          </div>
        </div>

        <div className="stat-card glass-panel" style={{ padding: window.innerWidth < 768 ? '15px' : '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <p style={{ margin: 0, fontSize: '0.7rem', color: '#64748b', fontWeight: 600 }}>AT RISK</p>
              <h2 style={{ margin: '4px 0', fontSize: window.innerWidth < 768 ? '1.25rem' : '1.75rem', fontWeight: 800, color: at_risk.length > 0 ? '#ef4444' : '#10b981' }}>
                {at_risk.length}
              </h2>
            </div>
            <div style={{ padding: '6px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
              <AlertTriangle size={16} />
            </div>
          </div>
        </div>

        <div className="stat-card glass-panel" style={{ padding: window.innerWidth < 768 ? '15px' : '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <p style={{ margin: 0, fontSize: '0.7rem', color: '#64748b', fontWeight: 600 }}>ROSTER</p>
              <h2 style={{ margin: '4px 0', fontSize: window.innerWidth < 768 ? '1.25rem' : '1.75rem', fontWeight: 800 }}>{overview.total_students}</h2>
            </div>
            <div style={{ padding: '6px', borderRadius: '8px', background: 'rgba(71, 85, 105, 0.1)', color: '#475569' }}>
              <Users size={16} />
            </div>
          </div>
        </div>
      </div>

      <div className="analytics-charts-grid" style={{ 
        display: 'grid', gridTemplateColumns: window.innerWidth < 768 ? '1fr' : 'repeat(auto-fit, minmax(400px, 1fr))', 
        gap: '24px', marginBottom: '32px' 
      }}>
        {/* Grade Distribution */}
        <div className="chart-card glass-panel" style={{ padding: window.innerWidth < 768 ? '16px' : '24px', overflow: 'hidden' }}>
          <h3 style={{ marginTop: 0, fontSize: '0.9rem', fontWeight: 700, marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
             <Activity size={18} className="text-cyan-600" />
             Grade Distribution
          </h3>
          <div style={{ height: '220px', width: '100%' }}>
            <ResponsiveContainer width="99%" height="100%">
              <BarChart data={distribution} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                <XAxis 
                  dataKey="grade" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 11, fontWeight: 600, fill: '#64748b' }} 
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 10, fontWeight: 600, fill: '#64748b' }}
                  allowDecimals={false}
                />
                <Tooltip 
                  cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                  contentStyle={{ 
                    borderRadius: '12px', 
                    background: '#1e293b', 
                    border: '1px solid rgba(255,255,255,0.1)', 
                    boxShadow: '0 10px 25px -5px rgba(0,0,0,0.5)' 
                  }}
                  labelStyle={{ color: '#fff', fontWeight: 800, marginBottom: '4px' }}
                  itemStyle={{ color: 'var(--primary-accent)', fontSize: '0.85rem', fontWeight: 600 }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {distribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Term-on-Term Trend */}
        <div className="chart-card glass-panel" style={{ padding: window.innerWidth < 768 ? '16px' : '24px', overflow: 'hidden' }}>
          <h3 style={{ marginTop: 0, fontSize: '0.9rem', fontWeight: 700, marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
             <TrendingUp size={18} className="text-cyan-600" />
             Performance History
          </h3>
          <div style={{ height: '220px', width: '100%' }}>
            {trend.length > 0 ? (
              <ResponsiveContainer width="99%" height="100%">
                <AreaChart data={trend} margin={{ top: 0, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0891b2" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#0891b2" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#64748b' }} />
                  <YAxis 
                    domain={[0, 100]} 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 10, fontWeight: 600, fill: '#64748b' }}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      borderRadius: '12px', 
                      background: '#1e293b', 
                      border: '1px solid rgba(255,255,255,0.1)', 
                      boxShadow: '0 10px 25px -5px rgba(0,0,0,0.5)' 
                    }}
                    labelStyle={{ color: '#fff', fontWeight: 800 }}
                    itemStyle={{ color: 'var(--primary-accent)', fontWeight: 600 }}
                  />
                  <Area type="monotone" dataKey="value" stroke="#0891b2" strokeWidth={3} fillOpacity={1} fill="url(#colorValue)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                No historical data.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Student Segments */}
      <div className="analytics-segments-grid" style={{ 
        display: 'grid', gridTemplateColumns: window.innerWidth < 1024 ? '1fr' : 'repeat(auto-fit, minmax(300px, 1fr))', 
        gap: '24px' 
      }}>
        {/* At Risk List */}
        <div className="segment-card glass-panel" style={{ padding: window.innerWidth < 768 ? '16px' : '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h3 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertTriangle size={18} color="#ef4444" />
              Critical Attention
            </h3>
            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#ef4444', background: 'rgba(239, 68, 68, 0.1)', padding: '2px 8px', borderRadius: '12px' }}>
              {at_risk.length} FLAG
            </span>
          </div>
          <div className="risk-list">
            {at_risk.length > 0 ? at_risk.map(s => (
              <div key={s.id} style={{ 
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
                padding: '12px 0', borderBottom: '1px solid rgba(255,255,255,0.05)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: '#fee2e2', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8rem' }}>
                    {s.name.charAt(0)}
                  </div>
                  <div>
                    <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 600 }}>{s.name}</p>
                    <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
                      Score: {s.score}%
                    </p>
                  </div>
                </div>
                <div style={{ color: '#94a3b8' }}>
                  <TrendingDown size={16} />
                </div>
              </div>
            )) : (
              <p style={{ textAlign: 'center', padding: '20px', color: '#94a3b8', fontSize: '0.85rem' }}>No students at risk.</p>
            )}
          </div>
        </div>

        {/* Top Performers */}
        <div className="segment-card glass-panel" style={{ padding: window.innerWidth < 768 ? '16px' : '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h3 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Award size={18} color="#0891b2" />
              Elite Performers
            </h3>
            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0891b2', background: 'rgba(8, 145, 178, 0.1)', padding: '2px 8px', borderRadius: '12px' }}>
              TOP 5
            </span>
          </div>
          <div className="elite-list">
            {top_performers.map((s, idx) => (
              <div key={s.id} style={{ 
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
                padding: '12px 0', borderBottom: '1px solid rgba(255,255,255,0.05)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: '#ecfeff', color: '#0891b2', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8rem' }}>
                    {idx + 1}
                  </div>
                  <div>
                    <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 600 }}>{s.name}</p>
                    <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>Score: {s.score}%</p>
                  </div>
                </div>
                <div style={{ color: '#0891b2' }}>
                  <TrendingUp size={16} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
