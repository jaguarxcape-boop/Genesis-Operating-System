import React, { useState, useEffect } from 'react';
import { useTitle } from '../../../../hooks/useTitle';
import GlassCard from '../../../../components/Common/GlassCard';
import GenesisLoader from '../../../../components/Common/GenesisLoader';
import { apiGet } from '../../../../api/auth/client';
import { ShoppingCart, FileText, CheckCircle, AlertTriangle, TrendingUp } from 'lucide-react';
import '../../AdminCommon.css';

export default function ProcurementDashboard() {
  useTitle('Procurement Dashboard');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // In a real app we would have an aggregated endpoint for these stats
    // For now we'll simulate fetching metrics from existing viewsets
    const fetchStats = async () => {
      try {
        const [posRes, reqRes, vendorsRes] = await Promise.all([
          apiGet('/finance/purchase-orders/'),
          apiGet('/finance/purchase-requisitions/'),
          apiGet('/finance/vendors/')
        ]);
        
        const pos = Array.isArray(posRes) ? posRes : (posRes.results || []);
        const reqs = Array.isArray(reqRes) ? reqRes : (reqRes.results || []);
        const vendors = Array.isArray(vendorsRes) ? vendorsRes : (vendorsRes.results || []);

        setStats({
          activeVendors: vendors.filter(v => v.status === 'ACTIVE').length,
          pendingRequisitions: reqs.filter(r => r.status === 'PENDING_APPROVAL').length,
          openPOs: pos.filter(p => ['DRAFT', 'APPROVED', 'ISSUED', 'PARTIALLY_RECEIVED'].includes(p.status)).length,
          recentPOs: pos.slice(0, 5) // Just taking top 5 for recent
        });
      } catch (err) {
        console.error('Error fetching procurement stats', err);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  if (loading) {
    return <div className="admin-container"><GenesisLoader message="Loading dashboard..." /></div>;
  }

  return (
    <div className="admin-container">
      <div className="admin-header">
        <h1 className="admin-title">Procurement Command Center</h1>
        <p className="admin-subtitle">Monitor vendors, purchase orders, and requisitions.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
        <GlassCard>
          <div style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ width: '3rem', height: '3rem', borderRadius: '0.5rem', background: 'rgba(52, 211, 153, 0.15)', color: '#34d399', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ShoppingCart size={24} />
            </div>
            <div>
              <span style={{ fontSize: '0.8rem', color: 'rgba(255, 255, 255, 0.6)', textTransform: 'uppercase' }}>Active Vendors</span>
              <h3 style={{ fontSize: '1.5rem', fontWeight: 700, margin: '0.2rem 0 0 0', color: '#fff' }}>{stats?.activeVendors || 0}</h3>
            </div>
          </div>
        </GlassCard>

        <GlassCard>
          <div style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ width: '3rem', height: '3rem', borderRadius: '0.5rem', background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <FileText size={24} />
            </div>
            <div>
              <span style={{ fontSize: '0.8rem', color: 'rgba(255, 255, 255, 0.6)', textTransform: 'uppercase' }}>Pending Requisitions</span>
              <h3 style={{ fontSize: '1.5rem', fontWeight: 700, margin: '0.2rem 0 0 0', color: '#fff' }}>{stats?.pendingRequisitions || 0}</h3>
            </div>
          </div>
        </GlassCard>

        <GlassCard>
          <div style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ width: '3rem', height: '3rem', borderRadius: '0.5rem', background: 'rgba(0, 210, 255, 0.15)', color: '#00d2ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrendingUp size={24} />
            </div>
            <div>
              <span style={{ fontSize: '0.8rem', color: 'rgba(255, 255, 255, 0.6)', textTransform: 'uppercase' }}>Open Purchase Orders</span>
              <h3 style={{ fontSize: '1.5rem', fontWeight: 700, margin: '0.2rem 0 0 0', color: '#fff' }}>{stats?.openPOs || 0}</h3>
            </div>
          </div>
        </GlassCard>
      </div>

      <GlassCard>
        <div style={{ padding: '1.5rem' }}>
          <h2 style={{ fontSize: '1.2rem', marginBottom: '1rem', color: '#fff' }}>Recent Purchase Orders</h2>
          <table className="premium-table">
            <thead>
              <tr>
                <th>PO Number</th>
                <th>Order Date</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {stats?.recentPOs?.length > 0 ? (
                stats.recentPOs.map(po => (
                  <tr key={po.id}>
                    <td><strong style={{ color: '#00d2ff' }}>{po.po_number}</strong></td>
                    <td style={{ color: 'rgba(255,255,255,0.7)' }}>{po.order_date}</td>
                    <td>GHS {parseFloat(po.total_amount).toFixed(2)}</td>
                    <td>
                      <span className="premium-badge-active">{po.status}</span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="4" style={{ textAlign: 'center', padding: '2rem', color: 'rgba(255,255,255,0.5)' }}>
                    No recent purchase orders found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  );
}
