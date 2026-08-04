import React, { useState, useEffect } from 'react';
import { useTitle } from '../../../../hooks/useTitle';
import GlassCard from '../../../../components/Common/GlassCard';
import GenesisLoader from '../../../../components/Common/GenesisLoader';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { apiGet } from '../../../../api/auth/client';
import { Plus, Search, CheckCircle } from 'lucide-react';
import '../../AdminCommon.css';

export default function SupplierInvoices() {
  useTitle('Supplier Invoices');
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchInvoices = async () => {
      try {
        const res = await apiGet('/finance/supplier-invoices/');
        setInvoices(Array.isArray(res) ? res : (res.results || []));
      } catch (err) {
        console.error('Error fetching Invoices', err);
      } finally {
        setLoading(false);
      }
    };
    fetchInvoices();
  }, []);

  return (
    <div className="admin-container">
      <div className="admin-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="admin-title">Accounts Payable - Invoices</h1>
          <p className="admin-subtitle">Track and approve supplier invoices.</p>
        </div>
        <PremiumButton variant="primary">
          <Plus size={16} style={{ marginRight: '0.4rem' }} /> Log Invoice
        </PremiumButton>
      </div>

      <GlassCard>
        <div style={{ padding: '1rem', display: 'flex', gap: '1rem' }}>
           <div style={{ position: 'relative', flex: 1, maxWidth: '400px' }}>
              <Search size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }} />
              <input type="text" className="premium-input" placeholder="Search Invoice Number..." style={{ paddingLeft: '2.5rem', width: '100%' }} />
           </div>
        </div>
        
        {loading ? (
          <div style={{ padding: '3rem' }}><GenesisLoader message="Loading Invoices..." /></div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="premium-table">
              <thead>
                <tr>
                  <th>Invoice Number</th>
                  <th>Vendor</th>
                  <th>Due Date</th>
                  <th>Total Amount</th>
                  <th>Balance Due</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.length > 0 ? (
                  invoices.map(inv => (
                    <tr key={inv.id}>
                      <td><strong style={{ color: '#00d2ff' }}>{inv.invoice_number}</strong></td>
                      <td>{inv.vendor_name || 'N/A'}</td>
                      <td>{inv.due_date}</td>
                      <td>GHS {parseFloat(inv.total_amount).toFixed(2)}</td>
                      <td style={{ color: '#ef4444' }}>GHS {parseFloat(inv.balance_due || 0).toFixed(2)}</td>
                      <td><span className="premium-badge-active">{inv.status}</span></td>
                      <td>
                        <PremiumButton variant="secondary" size="xs"><CheckCircle size={12} /> Review</PremiumButton>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: 'rgba(255,255,255,0.5)' }}>
                      No Supplier Invoices found.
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
