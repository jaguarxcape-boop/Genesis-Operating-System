import React, { useState, useEffect } from 'react';
import { useTitle } from '../../../../hooks/useTitle';
import GlassCard from '../../../../components/Common/GlassCard';
import GenesisLoader from '../../../../components/Common/GenesisLoader';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { apiGet } from '../../../../api/auth/client';
import { Plus, Search, CheckCircle, FileText, Send, Eye } from 'lucide-react';
import '../../AdminCommon.css';

const statusColors = {
  DRAFT: { bg: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8' },
  SUBMITTED: { bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' },
  APPROVED: { bg: 'rgba(52, 211, 153, 0.15)', color: '#34d399' },
  REVISED: { bg: 'rgba(0, 210, 255, 0.15)', color: '#00d2ff' },
  CLOSED: { bg: 'rgba(107, 114, 128, 0.15)', color: '#6b7280' },
  REJECTED: { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' },
};

export default function BudgetList() {
  useTitle('Budgets');
  const [budgets, setBudgets] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchBudgets = async () => {
      try {
        const res = await apiGet('/finance/budgets/');
        setBudgets(Array.isArray(res) ? res : (res.results || []));
      } catch (err) {
        console.error('Error fetching budgets', err);
      } finally {
        setLoading(false);
      }
    };
    fetchBudgets();
  }, []);

  return (
    <div className="admin-container">
      <div className="admin-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="admin-title">Budget Management</h1>
          <p className="admin-subtitle">Create, submit, and monitor institutional budgets.</p>
        </div>
        <PremiumButton variant="primary">
          <Plus size={16} style={{ marginRight: '0.4rem' }} /> Create Budget
        </PremiumButton>
      </div>

      <GlassCard>
        <div style={{ padding: '1rem', display: 'flex', gap: '1rem' }}>
          <div style={{ position: 'relative', flex: 1, maxWidth: '400px' }}>
            <Search size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }} />
            <input type="text" className="premium-input" placeholder="Search budgets..." style={{ paddingLeft: '2.5rem', width: '100%' }} />
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '3rem' }}><GenesisLoader message="Loading Budgets..." /></div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="premium-table">
              <thead>
                <tr>
                  <th>Budget Name</th>
                  <th>Type</th>
                  <th>Fiscal Year</th>
                  <th>Total Amount</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {budgets.length > 0 ? (
                  budgets.map(b => {
                    const sc = statusColors[b.status] || statusColors.DRAFT;
                    return (
                      <tr key={b.id}>
                        <td><strong style={{ color: '#00d2ff' }}>{b.name}</strong></td>
                        <td style={{ color: 'rgba(255,255,255,0.7)' }}>{b.budget_type}</td>
                        <td>{b.fiscal_year}</td>
                        <td>GHS {parseFloat(b.total_amount).toFixed(2)}</td>
                        <td>
                          <span style={{ padding: '0.25rem 0.75rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 600, background: sc.bg, color: sc.color }}>
                            {b.status}
                          </span>
                        </td>
                        <td style={{ display: 'flex', gap: '0.5rem' }}>
                          <PremiumButton variant="secondary" size="xs"><Eye size={12} /> View</PremiumButton>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', padding: '2rem', color: 'rgba(255,255,255,0.5)' }}>
                      No budgets found. Create your first budget to get started.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </div>
  );
}
