import React, { useState, useEffect } from 'react';
import GlassCard from '../../../components/Common/GlassCard';
import { useTitle } from '../../../hooks/useTitle';
import '../AdminCommon.css';
import '../AdminFinance.css';
import { API_BASE_URL } from '../../../api/config';
import { useAuthStore } from '../../../store/authStore';
import { Search, Filter, Eye, Printer, Loader2 } from 'lucide-react';

import PremiumButton from '../../../components/Common/PremiumButton';
import { Link } from 'react-router-dom';
import NeedHelpPanel from './components/NeedHelpPanel';
import { PATHS } from '../../../routes/paths';

export default function PaymentPortal() {
  useTitle('Payment Portal');
  const { accessToken } = useAuthStore();
  
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMethod, setFilterMethod] = useState('ALL');

  useEffect(() => {
    fetchPayments();
  }, []);

  const fetchPayments = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/finance/payments/`, {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      });
      const data = await res.json();
      if (res.ok) {
        setPayments(Array.isArray(data.results) ? data.results : (Array.isArray(data) ? data : []));
      }
    } catch (err) {
      console.error('Failed to fetch payments', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredPayments = payments.filter(p => {
    const matchesSearch = 
      (p.receipt_number && p.receipt_number.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (p.student_name && p.student_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (p.admission_number && p.admission_number.toLowerCase().includes(searchTerm.toLowerCase()));
    
    const matchesMethod = filterMethod === 'ALL' || p.payment_method === filterMethod;

    return matchesSearch && matchesMethod;
  });

  const getMethodBadge = (method) => {
    const methodColors = {
      'CASH': { backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#34d399', borderColor: 'rgba(16, 185, 129, 0.2)' },
      'BANK_TRANSFER': { backgroundColor: 'rgba(59, 130, 246, 0.1)', color: '#60a5fa', borderColor: 'rgba(59, 130, 246, 0.2)' },
      'BANK_DRAFT': { backgroundColor: 'rgba(59, 130, 246, 0.1)', color: '#60a5fa', borderColor: 'rgba(59, 130, 246, 0.2)' },
      'MOBILE_MONEY': { backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#fbbf24', borderColor: 'rgba(245, 158, 11, 0.2)' },
      'ONLINE': { backgroundColor: 'rgba(168, 85, 247, 0.1)', color: '#c084fc', borderColor: 'rgba(168, 85, 247, 0.2)' },
      'CHEQUE': { backgroundColor: 'rgba(100, 116, 139, 0.1)', color: '#94a3b8', borderColor: 'rgba(100, 116, 139, 0.2)' }
    };
    if (!methodColors[method]) {
        methodColors[method] = { backgroundColor: 'rgba(51, 65, 85, 0.5)', color: '#94a3b8', borderColor: '#475569' };
    }
    return (
      <span style={{ 
        padding: '0.25rem 0.5rem', 
        fontSize: '0.75rem', 
        borderRadius: '9999px', 
        border: '1px solid',
        ...methodColors[method] 
      }}>
        {method}
      </span>
    );
  };

  const getStatusBadge = (status) => {
    const statusColors = {
      'PAID': { backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#34d399', borderColor: 'rgba(16, 185, 129, 0.2)' },
      'PENDING': { backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#fbbf24', borderColor: 'rgba(245, 158, 11, 0.2)' },
      'CANCELLED': { backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#f87171', borderColor: 'rgba(239, 68, 68, 0.2)' },
      'FAILED': { backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#f87171', borderColor: 'rgba(239, 68, 68, 0.2)' },
      'REVERSED': { backgroundColor: 'rgba(100, 116, 139, 0.1)', color: '#94a3b8', borderColor: 'rgba(100, 116, 139, 0.2)' }
    };
    if (!statusColors[status]) {
        statusColors[status] = { backgroundColor: 'rgba(51, 65, 85, 0.5)', color: '#94a3b8', borderColor: '#475569' };
    }
    return (
      <span style={{ 
        padding: '0.25rem 0.5rem', 
        fontSize: '0.75rem', 
        borderRadius: '9999px', 
        border: '1px solid',
        ...statusColors[status] 
      }}>
        {status}
      </span>
    );
  };

  return (
    <div className="container-premium space-y-6">
      <NeedHelpPanel 
        purpose="This Payment Ledger is a read-only audit log of all completed transactions. To actually collect or record a new payment, you must use the operational pages:"
        commonTasks={[
            { label: 'Record Over-The-Counter Cash or Cheques', path: PATHS.ADMIN.FINANCE_CASHIER },
            { label: 'View a Specific Student\'s Bill & Record Payment', path: PATHS.ADMIN.FINANCE_STUDENT },
            { label: 'Review Online Payment Gateway Transactions', path: PATHS.ADMIN.FINANCE_ONLINE_TRANSACTIONS }
        ]}
        helpfulTip="Once a payment is successfully recorded on any of those operational pages, it will instantly appear in this Master Ledger."
      />

      <div className="admin-header">
        <div>
          <h1 className="admin-title">Payment Portal</h1>
          <p className="admin-subtitle">Master ledger of all school-wide payments.</p>
        </div>
      </div>

      <GlassCard className="p-6">
        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '300px', position: 'relative' }}>
            <Search size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input 
              type="text" 
              placeholder="Search by student name, admission no, or receipt..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                padding: '0.75rem 1rem 0.75rem 2.5rem',
                backgroundColor: 'rgba(30, 41, 59, 0.5)',
                border: '1px solid rgba(71, 85, 105, 0.5)',
                borderRadius: '0.5rem',
                color: '#f8fafc',
                fontSize: '0.9rem'
              }}
            />
          </div>
          <div style={{ position: 'relative', minWidth: '200px' }}>
            <Filter size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <select
              value={filterMethod}
              onChange={(e) => setFilterMethod(e.target.value)}
              style={{
                width: '100%',
                padding: '0.75rem 1rem 0.75rem 2.5rem',
                textIndent: '0.5rem',
                backgroundColor: 'rgba(30, 41, 59, 0.5)',
                border: '1px solid rgba(71, 85, 105, 0.5)',
                borderRadius: '0.5rem',
                color: '#f8fafc',
                fontSize: '0.9rem',
                appearance: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL">All Payment Methods</option>
              <option value="CASH">Cash</option>
              <option value="BANK_TRANSFER">Bank Deposit</option>
              <option value="MOBILE_MONEY">Mobile Money</option>
              <option value="ONLINE">Online Payment</option>
              <option value="CHEQUE">Cheque</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '4rem', display: 'flex', justifyContent: 'center', alignItems: 'center', color: '#94a3b8' }}>
            <Loader2 className="animate-spin" size={32} />
          </div>
        ) : (
          <div className="table-responsive" style={{ overflowX: 'auto' }}>
            <table className="genesis-table" style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ padding: '1rem', borderBottom: '1px solid rgba(51, 65, 85, 0.5)', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Date</th>
                  <th style={{ padding: '1rem', borderBottom: '1px solid rgba(51, 65, 85, 0.5)', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Receipt No.</th>
                  <th style={{ padding: '1rem', borderBottom: '1px solid rgba(51, 65, 85, 0.5)', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Student</th>
                  <th style={{ padding: '1rem', borderBottom: '1px solid rgba(51, 65, 85, 0.5)', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Method</th>
                  <th style={{ padding: '1rem', borderBottom: '1px solid rgba(51, 65, 85, 0.5)', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Status</th>
                  <th style={{ padding: '1rem', borderBottom: '1px solid rgba(51, 65, 85, 0.5)', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem', textAlign: 'right' }}>Amount (GHS)</th>
                  <th style={{ padding: '1rem', borderBottom: '1px solid rgba(51, 65, 85, 0.5)', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="p-8 text-center text-slate-500">
                      No payments found matching your criteria.
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map(payment => (
                    <tr key={payment.id} style={{ borderBottom: '1px solid rgba(30, 41, 59, 0.5)' }}>
                      <td style={{ padding: '1rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>{new Date(payment.payment_date).toLocaleDateString()}</td>
                      <td style={{ padding: '1rem', fontFamily: 'monospace', fontSize: '0.75rem', color: '#cbd5e1' }}>{payment.receipt_number}</td>
                      <td style={{ padding: '1rem' }}>
                        <div style={{ fontWeight: '500', color: '#e2e8f0' }}>{payment.student_name}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{payment.admission_number}</div>
                      </td>
                      <td style={{ padding: '1rem' }}>
                        {getMethodBadge(payment.payment_method)}
                      </td>
                      <td style={{ padding: '1rem' }}>
                        {getStatusBadge(payment.status)}
                      </td>
                      <td style={{ padding: '1rem', fontWeight: 'bold', color: '#e2e8f0', textAlign: 'right' }}>
                        {parseFloat(payment.amount).toFixed(2)}
                      </td>
                      <td style={{ padding: '1rem', textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                          <PremiumButton variant="outline" style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }} onClick={() => alert(`Receipt View Module for ${payment.receipt_number} is under development.`)}>
                            <Eye size={14} />
                          </PremiumButton>
                          <PremiumButton variant="outline" style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }} onClick={() => window.print()}>
                            <Printer size={14} />
                          </PremiumButton>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </div>
  );
}
