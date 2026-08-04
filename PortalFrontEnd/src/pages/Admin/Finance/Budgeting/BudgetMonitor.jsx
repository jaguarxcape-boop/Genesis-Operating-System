import React, { useState, useEffect } from 'react';
import { useTitle } from '../../../../hooks/useTitle';
import GlassCard from '../../../../components/Common/GlassCard';
import GenesisLoader from '../../../../components/Common/GenesisLoader';
import { apiGet } from '../../../../api/auth/client';
import { BarChart3, TrendingUp, AlertTriangle } from 'lucide-react';
import '../../AdminCommon.css';

export default function BudgetMonitor() {
  useTitle('Budget Monitoring');
  const [budgets, setBudgets] = useState([]);
  const [selectedBudget, setSelectedBudget] = useState(null);
  const [monitorData, setMonitorData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchBudgets = async () => {
      try {
        const res = await apiGet('/finance/budgets/');
        const items = Array.isArray(res) ? res : (res.results || []);
        setBudgets(items);
        if (items.length > 0) {
          setSelectedBudget(items[0].id);
        }
      } catch (err) {
        console.error('Error fetching budgets', err);
      } finally {
        setLoading(false);
      }
    };
    fetchBudgets();
  }, []);

  useEffect(() => {
    if (!selectedBudget) return;
    const fetchMonitor = async () => {
      try {
        const res = await apiGet(`/finance/budgets/${selectedBudget}/monitor/`);
        setMonitorData(res);
      } catch (err) {
        console.error('Error fetching budget monitor', err);
      }
    };
    fetchMonitor();
  }, [selectedBudget]);

  if (loading) return <div className="admin-container"><GenesisLoader message="Loading..." /></div>;

  return (
    <div className="admin-container">
      <div className="admin-header">
        <h1 className="admin-title">Budget Monitoring</h1>
        <p className="admin-subtitle">Real-time budget vs. actual analysis with variance alerts.</p>
      </div>

      <GlassCard>
        <div style={{ padding: '1.5rem' }}>
          <div style={{ marginBottom: '1rem' }}>
            <label style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.85rem', display: 'block', marginBottom: '0.5rem' }}>Select Budget</label>
            <select
              className="premium-input"
              value={selectedBudget || ''}
              onChange={(e) => setSelectedBudget(e.target.value)}
              style={{ maxWidth: '400px' }}
            >
              {budgets.map(b => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
        </div>
      </GlassCard>

      {monitorData && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginTop: '1rem', marginBottom: '1rem' }}>
            <GlassCard>
              <div style={{ padding: '1.25rem', textAlign: 'center' }}>
                <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase' }}>Total Budgeted</span>
                <h3 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#fff', margin: '0.3rem 0 0 0' }}>GHS {parseFloat(monitorData.total_budgeted).toLocaleString()}</h3>
              </div>
            </GlassCard>
            <GlassCard>
              <div style={{ padding: '1.25rem', textAlign: 'center' }}>
                <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase' }}>Committed</span>
                <h3 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#f59e0b', margin: '0.3rem 0 0 0' }}>GHS {parseFloat(monitorData.total_committed).toLocaleString()}</h3>
              </div>
            </GlassCard>
            <GlassCard>
              <div style={{ padding: '1.25rem', textAlign: 'center' }}>
                <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase' }}>Actual Spent</span>
                <h3 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#ef4444', margin: '0.3rem 0 0 0' }}>GHS {parseFloat(monitorData.total_actual).toLocaleString()}</h3>
              </div>
            </GlassCard>
            <GlassCard>
              <div style={{ padding: '1.25rem', textAlign: 'center' }}>
                <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase' }}>Utilization</span>
                <h3 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#34d399', margin: '0.3rem 0 0 0' }}>{monitorData.overall_utilization_pct}%</h3>
              </div>
            </GlassCard>
          </div>

          <GlassCard>
            <div style={{ padding: '1.5rem' }}>
              <h2 style={{ fontSize: '1.1rem', marginBottom: '1rem', color: '#fff' }}>Budget Lines</h2>
              <div style={{ overflowX: 'auto' }}>
                <table className="premium-table">
                  <thead>
                    <tr>
                      <th>Description</th>
                      <th>Budgeted</th>
                      <th>Committed</th>
                      <th>Actual</th>
                      <th>Remaining</th>
                      <th>Utilization</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monitorData.lines?.map(line => {
                      const pct = parseFloat(line.utilization_pct);
                      const barColor = pct >= 100 ? '#ef4444' : pct >= 80 ? '#f59e0b' : '#34d399';
                      return (
                        <tr key={line.id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              {line.over_budget && <AlertTriangle size={14} style={{ color: '#ef4444' }} />}
                              <strong style={{ color: '#fff' }}>{line.description}</strong>
                            </div>
                          </td>
                          <td>GHS {parseFloat(line.effective).toLocaleString()}</td>
                          <td style={{ color: '#f59e0b' }}>GHS {parseFloat(line.committed).toLocaleString()}</td>
                          <td style={{ color: '#ef4444' }}>GHS {parseFloat(line.actual).toLocaleString()}</td>
                          <td style={{ color: line.over_budget ? '#ef4444' : '#34d399' }}>GHS {parseFloat(line.remaining).toLocaleString()}</td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <div style={{ flex: 1, height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                                <div style={{ width: `${Math.min(pct, 100)}%`, height: '100%', background: barColor, borderRadius: '3px', transition: 'width 0.5s' }} />
                              </div>
                              <span style={{ fontSize: '0.8rem', color: barColor, minWidth: '3rem' }}>{pct}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {(!monitorData.lines || monitorData.lines.length === 0) && (
                      <tr><td colSpan="6" style={{ textAlign: 'center', padding: '2rem', color: 'rgba(255,255,255,0.5)' }}>No budget lines found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </GlassCard>
        </>
      )}
    </div>
  );
}
