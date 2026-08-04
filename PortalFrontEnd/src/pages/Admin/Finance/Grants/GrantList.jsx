import React, { useState, useEffect } from 'react';
import { useTitle } from '../../../../hooks/useTitle';
import GlassCard from '../../../../components/Common/GlassCard';
import GenesisLoader from '../../../../components/Common/GenesisLoader';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { apiGet } from '../../../../api/auth/client';
import { Plus, Search, FileText } from 'lucide-react';
import '../../AdminCommon.css';

const statusColors = {
  ACTIVE: { bg: 'rgba(52, 211, 153, 0.15)', color: '#34d399' },
  COMPLETED: { bg: 'rgba(52, 211, 153, 0.15)', color: '#34d399' },
  SUSPENDED: { bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' },
  CLOSED: { bg: 'rgba(107, 114, 128, 0.15)', color: '#6b7280' },
};

export default function GrantList() {
  useTitle('Grants & Funds');
  const [grants, setGrants] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchGrants = async () => {
      try {
        const res = await apiGet('/finance/grants/');
        setGrants(Array.isArray(res) ? res : (res.results || []));
      } catch (err) {
        console.error('Error fetching grants', err);
      } finally {
        setLoading(false);
      }
    };
    fetchGrants();
  }, []);

  return (
    <div className="admin-container">
      <div className="admin-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="admin-title">Grants & Fund Accounting</h1>
          <p className="admin-subtitle">Manage external funding, capitation grants, and PTA projects.</p>
        </div>
        <PremiumButton variant="primary">
          <Plus size={16} style={{ marginRight: '0.4rem' }} /> Add Grant
        </PremiumButton>
      </div>

      <GlassCard>
        <div style={{ padding: '1rem', display: 'flex', gap: '1rem' }}>
          <div style={{ position: 'relative', flex: 1, maxWidth: '400px' }}>
            <Search size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }} />
            <input type="text" className="premium-input" placeholder="Search grants..." style={{ paddingLeft: '2.5rem', width: '100%' }} />
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '3rem' }}><GenesisLoader message="Loading Grants..." /></div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="premium-table">
              <thead>
                <tr>
                  <th>Grant Name</th>
                  <th>Source</th>
                  <th>Total Amount</th>
                  <th>Spent</th>
                  <th>Remaining Balance</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {grants.length > 0 ? (
                  grants.map(g => {
                    const sc = statusColors[g.status] || statusColors.ACTIVE;
                    return (
                      <tr key={g.id}>
                        <td><strong style={{ color: '#00d2ff' }}>{g.name}</strong></td>
                        <td style={{ color: 'rgba(255,255,255,0.7)' }}>{g.funding_source}</td>
                        <td>GHS {parseFloat(g.total_amount || 0).toLocaleString()}</td>
                        <td style={{ color: '#f59e0b' }}>GHS {parseFloat(g.total_spent || 0).toLocaleString()}</td>
                        <td style={{ color: '#34d399' }}>GHS {parseFloat(g.remaining_balance || 0).toLocaleString()}</td>
                        <td>
                          <span style={{ padding: '0.25rem 0.75rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 600, background: sc.bg, color: sc.color }}>
                            {g.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', padding: '2rem', color: 'rgba(255,255,255,0.5)' }}>
                      No grants found. Add your first grant to begin tracking.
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
