import React, { useState, useEffect } from 'react';
import { useTitle } from '../../../../hooks/useTitle';
import GlassCard from '../../../../components/Common/GlassCard';
import GenesisLoader from '../../../../components/Common/GenesisLoader';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { apiGet } from '../../../../api/auth/client';
import { Plus, Search, Tag, Wrench } from 'lucide-react';
import '../../AdminCommon.css';

const statusColors = {
  ACTIVE: { bg: 'rgba(52, 211, 153, 0.15)', color: '#34d399' },
  UNDER_MAINTENANCE: { bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' },
  DISPOSED: { bg: 'rgba(107, 114, 128, 0.15)', color: '#6b7280' },
  TRANSFERRED: { bg: 'rgba(0, 210, 255, 0.15)', color: '#00d2ff' },
  WRITTEN_OFF: { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' },
};

export default function AssetRegister() {
  useTitle('Asset Register');
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAssets = async () => {
      try {
        const res = await apiGet('/finance/fixed-assets/');
        setAssets(Array.isArray(res) ? res : (res.results || []));
      } catch (err) {
        console.error('Error fetching assets', err);
      } finally {
        setLoading(false);
      }
    };
    fetchAssets();
  }, []);

  return (
    <div className="admin-container">
      <div className="admin-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="admin-title">Fixed Asset Register</h1>
          <p className="admin-subtitle">Track institutional assets, custody, and valuations.</p>
        </div>
        <PremiumButton variant="primary">
          <Plus size={16} style={{ marginRight: '0.4rem' }} /> Register Asset
        </PremiumButton>
      </div>

      <GlassCard>
        <div style={{ padding: '1rem', display: 'flex', gap: '1rem' }}>
          <div style={{ position: 'relative', flex: 1, maxWidth: '400px' }}>
            <Search size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }} />
            <input type="text" className="premium-input" placeholder="Search by tag, name, or serial..." style={{ paddingLeft: '2.5rem', width: '100%' }} />
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '3rem' }}><GenesisLoader message="Loading Assets..." /></div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="premium-table">
              <thead>
                <tr>
                  <th>Asset Tag</th>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Purchase Cost</th>
                  <th>Current Value</th>
                  <th>Location</th>
                  <th>Custodian</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {assets.length > 0 ? (
                  assets.map(asset => {
                    const sc = statusColors[asset.status] || statusColors.ACTIVE;
                    return (
                      <tr key={asset.id}>
                        <td><strong style={{ color: '#00d2ff' }}><Tag size={12} style={{ marginRight: '0.3rem' }} />{asset.asset_tag}</strong></td>
                        <td>{asset.name}</td>
                        <td style={{ color: 'rgba(255,255,255,0.7)' }}>{asset.category_name || 'N/A'}</td>
                        <td>GHS {parseFloat(asset.purchase_cost).toLocaleString()}</td>
                        <td style={{ color: '#34d399' }}>GHS {parseFloat(asset.current_value).toLocaleString()}</td>
                        <td style={{ color: 'rgba(255,255,255,0.7)' }}>{asset.location || '—'}</td>
                        <td>{asset.custodian_name || '—'}</td>
                        <td>
                          <span style={{ padding: '0.25rem 0.75rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 600, background: sc.bg, color: sc.color }}>
                            {asset.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '2rem', color: 'rgba(255,255,255,0.5)' }}>
                      No assets registered. Add your first asset to begin tracking.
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
