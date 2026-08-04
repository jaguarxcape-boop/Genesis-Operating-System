import React, { useState, useEffect } from 'react';
import { useTitle } from '../../../../hooks/useTitle';
import GlassCard from '../../../../components/Common/GlassCard';
import GenesisLoader from '../../../../components/Common/GenesisLoader';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { apiGet } from '../../../../api/auth/client';
import { Plus, Search, FileText } from 'lucide-react';
import '../../AdminCommon.css';

export default function PurchaseOrders() {
  useTitle('Purchase Orders');
  const [pos, setPos] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPOs = async () => {
      try {
        const res = await apiGet('/finance/purchase-orders/');
        setPos(Array.isArray(res) ? res : (res.results || []));
      } catch (err) {
        console.error('Error fetching POs', err);
      } finally {
        setLoading(false);
      }
    };
    fetchPOs();
  }, []);

  return (
    <div className="admin-container">
      <div className="admin-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="admin-title">Purchase Orders</h1>
          <p className="admin-subtitle">Manage supplier purchase orders and track statuses.</p>
        </div>
        <PremiumButton variant="primary">
          <Plus size={16} style={{ marginRight: '0.4rem' }} /> Create PO
        </PremiumButton>
      </div>

      <GlassCard>
        <div style={{ padding: '1rem', display: 'flex', gap: '1rem' }}>
           <div style={{ position: 'relative', flex: 1, maxWidth: '400px' }}>
              <Search size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }} />
              <input type="text" className="premium-input" placeholder="Search PO Number..." style={{ paddingLeft: '2.5rem', width: '100%' }} />
           </div>
        </div>
        
        {loading ? (
          <div style={{ padding: '3rem' }}><GenesisLoader message="Loading Purchase Orders..." /></div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="premium-table">
              <thead>
                <tr>
                  <th>PO Number</th>
                  <th>Vendor</th>
                  <th>Date</th>
                  <th>Total Amount</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pos.length > 0 ? (
                  pos.map(po => (
                    <tr key={po.id}>
                      <td><strong style={{ color: '#00d2ff' }}>{po.po_number}</strong></td>
                      <td>{po.vendor_name || 'N/A'}</td>
                      <td>{po.order_date}</td>
                      <td>GHS {parseFloat(po.total_amount).toFixed(2)}</td>
                      <td><span className="premium-badge-active">{po.status}</span></td>
                      <td>
                        <PremiumButton variant="secondary" size="xs"><FileText size={12} /> View</PremiumButton>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', padding: '2rem', color: 'rgba(255,255,255,0.5)' }}>
                      No Purchase Orders found.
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
