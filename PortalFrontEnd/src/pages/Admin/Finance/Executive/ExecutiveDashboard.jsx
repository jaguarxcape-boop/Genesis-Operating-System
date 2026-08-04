import React, { useState, useEffect } from 'react';
import { useTitle } from '../../../../hooks/useTitle';
import GlassCard from '../../../../components/Common/GlassCard';
import GenesisLoader from '../../../../components/Common/GenesisLoader';
import { apiGet } from '../../../../api/auth/client';
import { BarChart3, TrendingUp, DollarSign, PieChart, Activity, Briefcase, Users, LayoutDashboard } from 'lucide-react';
import '../../AdminCommon.css';

export default function ExecutiveDashboard() {
  useTitle('Executive Dashboard');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchDash = async () => {
      try {
        const res = await apiGet('/finance/executive-dashboard/');
        setData(res);
      } catch (err) {
        console.error('Error fetching dashboard', err);
        setError('Failed to load dashboard metrics.');
      } finally {
        setLoading(false);
      }
    };
    fetchDash();
  }, []);

  if (loading) return <div className="admin-container"><GenesisLoader message="Loading Executive Metrics..." /></div>;
  if (error) return <div className="admin-container"><div className="error-message">{error}</div></div>;
  if (!data) return null;

  return (
    <div className="admin-container">
      <div className="admin-header">
        <h1 className="admin-title">Executive Finance Dashboard</h1>
        <p className="admin-subtitle">High-level financial KPIs, asset valuation, and budget utilization across the institution.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        <GlassCard>
          <div style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
              <div style={{ padding: '0.5rem', background: 'rgba(52, 211, 153, 0.1)', borderRadius: '8px', color: '#34d399' }}>
                <TrendingUp size={20} />
              </div>
              <h3 style={{ fontSize: '0.9rem', color: 'rgba(255,255,255,0.7)', margin: 0 }}>Total Revenue</h3>
            </div>
            <h2 style={{ fontSize: '1.8rem', fontWeight: 700, margin: 0, color: '#fff' }}>GHS {parseFloat(data.total_revenue).toLocaleString()}</h2>
          </div>
        </GlassCard>

        <GlassCard>
          <div style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
              <div style={{ padding: '0.5rem', background: 'rgba(245, 158, 11, 0.1)', borderRadius: '8px', color: '#f59e0b' }}>
                <DollarSign size={20} />
              </div>
              <h3 style={{ fontSize: '0.9rem', color: 'rgba(255,255,255,0.7)', margin: 0 }}>Cash Position</h3>
            </div>
            <h2 style={{ fontSize: '1.8rem', fontWeight: 700, margin: 0, color: '#fff' }}>GHS {parseFloat(data.cash_position).toLocaleString()}</h2>
          </div>
        </GlassCard>

        <GlassCard>
          <div style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
              <div style={{ padding: '0.5rem', background: 'rgba(239, 68, 68, 0.1)', borderRadius: '8px', color: '#ef4444' }}>
                <Activity size={20} />
              </div>
              <h3 style={{ fontSize: '0.9rem', color: 'rgba(255,255,255,0.7)', margin: 0 }}>A/R (Receivables)</h3>
            </div>
            <h2 style={{ fontSize: '1.8rem', fontWeight: 700, margin: 0, color: '#fff' }}>GHS {parseFloat(data.outstanding_receivables).toLocaleString()}</h2>
            <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)' }}>
              Collection Rate: <strong style={{ color: parseFloat(data.collection_rate) >= 80 ? '#34d399' : '#f59e0b' }}>{data.collection_rate}%</strong>
            </div>
          </div>
        </GlassCard>

        <GlassCard>
          <div style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
              <div style={{ padding: '0.5rem', background: 'rgba(0, 210, 255, 0.1)', borderRadius: '8px', color: '#00d2ff' }}>
                <Briefcase size={20} />
              </div>
              <h3 style={{ fontSize: '0.9rem', color: 'rgba(255,255,255,0.7)', margin: 0 }}>Asset Value</h3>
            </div>
            <h2 style={{ fontSize: '1.8rem', fontWeight: 700, margin: 0, color: '#fff' }}>GHS {parseFloat(data.asset_value).toLocaleString()}</h2>
            <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)' }}>
              Active Assets: <strong>{data.asset_count}</strong>
            </div>
          </div>
        </GlassCard>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '1.5rem' }}>
        
        {/* Budget Utilization Widget */}
        <GlassCard>
          <div style={{ padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1.1rem', color: '#fff', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <PieChart size={18} style={{ color: '#00d2ff' }} /> Institutional Budget Utilization
            </h3>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
              <span style={{ color: 'rgba(255,255,255,0.6)' }}>Spent / Committed</span>
              <strong style={{ color: '#fff' }}>GHS {parseFloat(data.budget_spent).toLocaleString()} / {parseFloat(data.budget_total).toLocaleString()}</strong>
            </div>
            
            <div style={{ height: '12px', background: 'rgba(255,255,255,0.1)', borderRadius: '6px', overflow: 'hidden', marginBottom: '1rem' }}>
              <div style={{ 
                width: `${Math.min(parseFloat(data.budget_utilization), 100)}%`, 
                height: '100%', 
                background: parseFloat(data.budget_utilization) > 90 ? '#ef4444' : '#00d2ff',
                borderRadius: '6px',
                transition: 'width 1s ease-in-out'
              }} />
            </div>
            <div style={{ textAlign: 'right', fontSize: '0.85rem', color: 'rgba(255,255,255,0.6)' }}>
              Utilization: <strong style={{ color: '#fff' }}>{data.budget_utilization}%</strong>
            </div>
          </div>
        </GlassCard>

        {/* Grant Utilization Widget */}
        <GlassCard>
          <div style={{ padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1.1rem', color: '#fff', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <LayoutDashboard size={18} style={{ color: '#34d399' }} /> Grant Utilization
            </h3>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
              <span style={{ color: 'rgba(255,255,255,0.6)' }}>Spent / Allocated</span>
              <strong style={{ color: '#fff' }}>GHS {parseFloat(data.grant_spent).toLocaleString()} / {parseFloat(data.grant_allocated).toLocaleString()}</strong>
            </div>
            
            <div style={{ height: '12px', background: 'rgba(255,255,255,0.1)', borderRadius: '6px', overflow: 'hidden', marginBottom: '1rem' }}>
              <div style={{ 
                width: `${Math.min(parseFloat(data.grant_utilization), 100)}%`, 
                height: '100%', 
                background: '#34d399',
                borderRadius: '6px',
                transition: 'width 1s ease-in-out'
              }} />
            </div>
            <div style={{ textAlign: 'right', fontSize: '0.85rem', color: 'rgba(255,255,255,0.6)' }}>
              Utilization: <strong style={{ color: '#fff' }}>{data.grant_utilization}%</strong>
            </div>
          </div>
        </GlassCard>
        
        {/* Monthly Revenue Trend */}
        <GlassCard>
          <div style={{ padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1.1rem', color: '#fff', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <BarChart3 size={18} style={{ color: '#f59e0b' }} /> 6-Month Revenue Trend
            </h3>
            <div style={{ display: 'flex', alignItems: 'flex-end', height: '150px', gap: '0.5rem', paddingBottom: '0.5rem' }}>
              {data.monthly_trends && data.monthly_trends.map((item, idx) => {
                const maxRev = Math.max(...data.monthly_trends.map(i => parseFloat(i.revenue)));
                const rev = parseFloat(item.revenue);
                const heightPct = maxRev > 0 ? (rev / maxRev) * 100 : 0;
                
                return (
                  <div key={idx} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.7)', transform: 'rotate(-45deg)', whiteSpace: 'nowrap', marginBottom: '0.5rem' }}>
                      {rev > 0 ? `GHS ${(rev/1000).toFixed(1)}k` : 'GHS 0'}
                    </div>
                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'flex-end', background: 'rgba(255,255,255,0.05)', borderRadius: '4px' }}>
                      <div style={{ width: '100%', height: `${heightPct}%`, background: '#f59e0b', borderRadius: '4px', transition: 'height 1s ease-in-out' }} />
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)' }}>{item.month}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </GlassCard>

      </div>
    </div>
  );
}
