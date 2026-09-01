import React, { useState, useEffect, useMemo } from 'react';
import GlassCard from '../../../components/Common/GlassCard';
import { useTitle } from '../../../hooks/useTitle';
import '../AdminCommon.css';
import '../AdminFinance.css';
import { API_BASE_URL } from '../../../api/config';
import { useAuthStore } from '../../../store/authStore';
import { Search, Filter, Eye, Printer, Loader2, Download, Calendar, Coins, Wallet, Landmark, Smartphone, MoreVertical, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';

import PremiumButton from '../../../components/Common/PremiumButton';
import NeedHelpPanel from './components/NeedHelpPanel';
import { PATHS } from '../../../routes/paths';

export default function PaymentPortal() {
  useTitle('Payment Portal');
  const { accessToken } = useAuthStore();
  
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Filtering state
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMethod, setFilterMethod] = useState('ALL');
  
  // Date range defaults to current month
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
  const [startDate, setStartDate] = useState(firstDay);
  const [endDate, setEndDate] = useState(lastDay);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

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

  const filteredPayments = useMemo(() => {
    return payments.filter(p => {
      const pDate = new Date(p.payment_date).toISOString().split('T')[0];
      const matchesSearch = 
        (p.receipt_number && p.receipt_number.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (p.student_name && p.student_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (p.admission_number && p.admission_number.toLowerCase().includes(searchTerm.toLowerCase()));
      
      const matchesMethod = filterMethod === 'ALL' || p.payment_method === filterMethod;
      const matchesDate = (!startDate || pDate >= startDate) && (!endDate || pDate <= endDate);

      return matchesSearch && matchesMethod && matchesDate;
    });
  }, [payments, searchTerm, filterMethod, startDate, endDate]);

  // Derived metrics
  const metrics = useMemo(() => {
    return filteredPayments.reduce((acc, p) => {
      const amount = parseFloat(p.amount) || 0;
      if (p.status === 'COMPLETED' || p.status === 'PAID') {
        acc.total += amount;
        if (p.payment_method === 'CASH') acc.cash += amount;
        else if (p.payment_method === 'MOBILE_MONEY') acc.momo += amount;
        else if (['BANK_TRANSFER', 'BANK_DRAFT', 'CHEQUE'].includes(p.payment_method)) acc.bank += amount;
        else if (p.payment_method === 'ONLINE') acc.online += amount;
      }
      return acc;
    }, { total: 0, cash: 0, momo: 0, bank: 0, online: 0 });
  }, [filteredPayments]);

  // Pagination logic
  const totalPages = Math.ceil(filteredPayments.length / itemsPerPage) || 1;
  const currentPayments = filteredPayments.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterMethod, startDate, endDate]);

  const handleExportCSV = () => {
    if (filteredPayments.length === 0) return;
    
    const headers = ['Date', 'Receipt No', 'Student', 'Admission No', 'Method', 'Status', 'Amount', 'Collected By'];
    const csvRows = [headers.join(',')];
    
    filteredPayments.forEach(p => {
      const row = [
        new Date(p.payment_date).toLocaleDateString(),
        p.receipt_number,
        `"${p.student_name || ''}"`,
        p.admission_number,
        p.payment_method,
        p.status,
        p.amount,
        `"${p.collected_by_name || ''}"`
      ];
      csvRows.push(row.join(','));
    });
    
    const csvString = csvRows.join('\n');
    const blob = new Blob([csvString], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payments_${startDate}_to_${endDate}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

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
      'COMPLETED': { backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#34d399', borderColor: 'rgba(16, 185, 129, 0.2)' },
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

      <div className="admin-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="admin-title">Payment Portal</h1>
          <p className="admin-subtitle">Master ledger of all school-wide payments.</p>
        </div>
        <div>
          <PremiumButton variant="primary" onClick={handleExportCSV} disabled={filteredPayments.length === 0}>
            <Download size={16} style={{ marginRight: '8px' }} /> Export CSV
          </PremiumButton>
        </div>
      </div>

      {/* Metrics Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '16px' }}>
        <GlassCard style={{ padding: '16px', borderLeft: '4px solid #06b6d4' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ padding: '8px', background: 'rgba(6, 182, 212, 0.1)', borderRadius: '8px', color: '#06b6d4' }}>
              <Wallet size={20} />
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Total Collected</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#fff' }}>GH₵ {metrics.total.toFixed(2)}</div>
            </div>
          </div>
        </GlassCard>
        <GlassCard style={{ padding: '16px', borderLeft: '4px solid #10b981' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ padding: '8px', background: 'rgba(16, 185, 129, 0.1)', borderRadius: '8px', color: '#10b981' }}>
              <Coins size={20} />
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Cash</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#fff' }}>GH₵ {metrics.cash.toFixed(2)}</div>
            </div>
          </div>
        </GlassCard>
        <GlassCard style={{ padding: '16px', borderLeft: '4px solid #fbbf24' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ padding: '8px', background: 'rgba(251, 191, 36, 0.1)', borderRadius: '8px', color: '#fbbf24' }}>
              <Smartphone size={20} />
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Mobile Money</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#fff' }}>GH₵ {metrics.momo.toFixed(2)}</div>
            </div>
          </div>
        </GlassCard>
        <GlassCard style={{ padding: '16px', borderLeft: '4px solid #8b5cf6' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ padding: '8px', background: 'rgba(139, 92, 246, 0.1)', borderRadius: '8px', color: '#8b5cf6' }}>
              <Landmark size={20} />
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Bank / Cheque</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#fff' }}>GH₵ {metrics.bank.toFixed(2)}</div>
            </div>
          </div>
        </GlassCard>
      </div>

      <GlassCard className="p-6">
        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '250px', position: 'relative' }}>
            <Search size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input 
              type="text" 
              placeholder="Search by student name, admission no, or receipt..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="genesis-input"
              style={{ width: '100%', paddingLeft: '2.5rem' }}
            />
          </div>
          
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <Calendar size={18} color="#94a3b8" />
            <input 
              type="date" 
              value={startDate} 
              onChange={(e) => setStartDate(e.target.value)} 
              className="genesis-input"
              style={{ width: '140px' }}
            />
            <span style={{ color: '#94a3b8' }}>to</span>
            <input 
              type="date" 
              value={endDate} 
              onChange={(e) => setEndDate(e.target.value)} 
              className="genesis-input"
              style={{ width: '140px' }}
            />
          </div>

          <div style={{ position: 'relative', minWidth: '180px' }}>
            <Filter size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <select
              value={filterMethod}
              onChange={(e) => setFilterMethod(e.target.value)}
              className="genesis-input"
              style={{ width: '100%', paddingLeft: '2.5rem', appearance: 'none', cursor: 'pointer' }}
            >
              <option value="ALL">All Methods</option>
              <option value="CASH">Cash</option>
              <option value="BANK_TRANSFER">Bank Deposit</option>
              <option value="MOBILE_MONEY">Mobile Money</option>
              <option value="ONLINE">Online</option>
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
                  <th style={{ padding: '1rem', borderBottom: '1px solid rgba(51, 65, 85, 0.5)', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Collected By</th>
                  <th style={{ padding: '1rem', borderBottom: '1px solid rgba(51, 65, 85, 0.5)', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Status</th>
                  <th style={{ padding: '1rem', borderBottom: '1px solid rgba(51, 65, 85, 0.5)', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem', textAlign: 'right' }}>Amount (GH₵)</th>
                  <th style={{ padding: '1rem', borderBottom: '1px solid rgba(51, 65, 85, 0.5)', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {currentPayments.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="p-8 text-center text-slate-500">
                      No payments found matching your criteria.
                    </td>
                  </tr>
                ) : (
                  currentPayments.map(payment => (
                    <tr key={payment.id} style={{ borderBottom: '1px solid rgba(30, 41, 59, 0.5)' }}>
                      <td style={{ padding: '1rem', color: '#94a3b8', whiteSpace: 'nowrap', fontSize: '0.875rem' }}>
                        {new Date(payment.payment_date).toLocaleDateString()}
                      </td>
                      <td style={{ padding: '1rem', fontFamily: 'monospace', fontSize: '0.75rem', color: '#cbd5e1' }}>
                        {payment.receipt_number}
                      </td>
                      <td style={{ padding: '1rem' }}>
                        <div style={{ fontWeight: '500', color: '#e2e8f0', fontSize: '0.875rem' }}>{payment.student_name}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{payment.admission_number}</div>
                      </td>
                      <td style={{ padding: '1rem' }}>
                        {getMethodBadge(payment.payment_method)}
                      </td>
                      <td style={{ padding: '1rem', fontSize: '0.875rem', color: '#cbd5e1' }}>
                        {payment.collected_by_name || 'System'}
                      </td>
                      <td style={{ padding: '1rem' }}>
                        {getStatusBadge(payment.status)}
                      </td>
                      <td style={{ padding: '1rem', fontWeight: 'bold', color: '#e2e8f0', textAlign: 'right' }}>
                        {parseFloat(payment.amount).toFixed(2)}
                      </td>
                      <td style={{ padding: '1rem', textAlign: 'center' }}>
                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                          <button 
                            style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
                            title="Print Receipt"
                            onClick={() => window.print()}
                          >
                            <Printer size={16} className="hover:text-cyan-400" />
                          </button>
                          <button 
                            style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
                            title="Request Reversal"
                            onClick={() => alert(`Reversal for ${payment.receipt_number} would open here.`)}
                          >
                            <RotateCcw size={16} className="hover:text-rose-400" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {currentPayments.length > 0 && (
                <tfoot style={{ background: 'rgba(30, 41, 59, 0.3)' }}>
                  <tr>
                    <td colSpan="6" style={{ padding: '1rem', textAlign: 'right', fontWeight: 'bold', color: '#94a3b8' }}>
                      Page Total:
                    </td>
                    <td style={{ padding: '1rem', textAlign: 'right', fontWeight: 'bold', color: '#06b6d4' }}>
                      GH₵ {currentPayments.reduce((acc, p) => acc + parseFloat(p.amount || 0), 0).toFixed(2)}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* Pagination Controls */}
        {!loading && filteredPayments.length > itemsPerPage && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.5rem', padding: '0 1rem', color: '#94a3b8', fontSize: '0.875rem' }}>
            <div>
              Showing {((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, filteredPayments.length)} of {filteredPayments.length} entries
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <PremiumButton 
                variant="outline" 
                style={{ padding: '0.25rem 0.5rem' }} 
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
              >
                <ChevronLeft size={16} /> Prev
              </PremiumButton>
              <div style={{ display: 'flex', alignItems: 'center', padding: '0 0.5rem' }}>
                Page {currentPage} of {totalPages}
              </div>
              <PremiumButton 
                variant="outline" 
                style={{ padding: '0.25rem 0.5rem' }} 
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
              >
                Next <ChevronRight size={16} />
              </PremiumButton>
            </div>
          </div>
        )}
      </GlassCard>
    </div>
  );
}
