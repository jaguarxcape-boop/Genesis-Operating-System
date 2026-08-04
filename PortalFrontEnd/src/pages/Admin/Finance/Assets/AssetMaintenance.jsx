import React, { useState, useEffect } from 'react';
import { useTitle } from '../../../../hooks/useTitle';
import GlassCard from '../../../../components/Common/GlassCard';
import GenesisLoader from '../../../../components/Common/GenesisLoader';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { apiGet } from '../../../../api/auth/client';
import { Plus, Search, Wrench } from 'lucide-react';
import '../../AdminCommon.css';

const statusColors = {
  REQUESTED: { bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' },
  IN_PROGRESS: { bg: 'rgba(0, 210, 255, 0.15)', color: '#00d2ff' },
  COMPLETED: { bg: 'rgba(52, 211, 153, 0.15)', color: '#34d399' },
  CANCELLED: { bg: 'rgba(107, 114, 128, 0.15)', color: '#6b7280' },
};

export default function AssetMaintenance() {
  useTitle('Asset Maintenance');
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchRecords = async () => {
      try {
        const res = await apiGet('/finance/asset-maintenance/');
        setRecords(Array.isArray(res) ? res : (res.results || []));
      } catch (err) {
        console.error('Error fetching maintenance records', err);
      } finally {
        setLoading(false);
      }
    };
    fetchRecords();
  }, []);

  return (
    <div className="admin-container">
      <div className="admin-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="admin-title">Asset Maintenance</h1>
          <p className="admin-subtitle">Track maintenance requests, repairs, and service history.</p>
        </div>
        <PremiumButton variant="primary">
          <Plus size={16} style={{ marginRight: '0.4rem' }} /> Log Request
        </PremiumButton>
      </div>

      <GlassCard>
        {loading ? (
          <div style={{ padding: '3rem' }}><GenesisLoader message="Loading Maintenance Records..." /></div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="premium-table">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Type</th>
                  <th>Description</th>
                  <th>Service Provider</th>
                  <th>Cost</th>
                  <th>Requested</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {records.length > 0 ? (
                  records.map(r => {
                    const sc = statusColors[r.status] || statusColors.REQUESTED;
                    return (
                      <tr key={r.id}>
                        <td><strong style={{ color: '#00d2ff' }}>{r.asset_name || 'N/A'}</strong></td>
                        <td style={{ color: 'rgba(255,255,255,0.7)' }}>{r.maintenance_type}</td>
                        <td>{r.description?.substring(0, 50)}...</td>
                        <td>{r.service_provider || '—'}</td>
                        <td>GHS {parseFloat(r.cost || 0).toFixed(2)}</td>
                        <td style={{ color: 'rgba(255,255,255,0.7)' }}>{r.date_requested}</td>
                        <td>
                          <span style={{ padding: '0.25rem 0.75rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 600, background: sc.bg, color: sc.color }}>
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: 'rgba(255,255,255,0.5)' }}>
                      No maintenance records found.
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
