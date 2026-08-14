import React, { useState, useEffect } from 'react';
import { apiGet, apiPost } from '../../../../api/auth/client';
import { CreditCard, Search, CheckCircle2, XCircle, Clock, AlertCircle, RefreshCw } from 'lucide-react';
import '../../AdminFinance.css';
import './Payments.css';

export default function OnlineTransactions() {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [verifyingId, setVerifyingId] = useState(null);
  
  useEffect(() => {
    fetchTransactions();
  }, []);

  const fetchTransactions = async () => {
    try {
      setLoading(true);
      const res = await apiGet('/finance/online-transactions/');
      setTransactions(res.results || res.data || (Array.isArray(res) ? res : []));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (id) => {
    try {
      setVerifyingId(id);
      await apiPost(`/finance/online-transactions/${id}/verify/`);
      fetchTransactions();
    } catch (err) {
      alert(err.response?.data?.error || 'Verification failed');
    } finally {
      setVerifyingId(null);
    }
  };

  const getStatusBadge = (status) => {
    switch(status) {
      case 'SUCCESSFUL': return <span className="badge-active"><CheckCircle2 size={12}/> Successful</span>;
      case 'PENDING': return <span className="badge-default"><Clock size={12}/> Pending</span>;
      case 'FAILED': return <span className="badge-inactive" style={{color: '#ef4444'}}><XCircle size={12}/> Failed</span>;
      default: return <span className="badge-inactive"><AlertCircle size={12}/> {status}</span>;
    }
  };

  return (
    <div className="gateway-dashboard">
      <div className="gateway-header">
        <div>
          <h1 className="gateway-header-title">
            <CreditCard className="text-indigo-400" /> Online Transactions
          </h1>
          <p className="gateway-header-subtitle">Monitor all payment gateway activity</p>
        </div>
      </div>

      <div className="payments-card">
        <div className="payments-table-container">
          <table className="payments-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Reference</th>
                <th>Student</th>
                <th>Gateway</th>
                <th>Amount</th>
                <th>Status</th>
                <th style={{textAlign: 'right'}}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7" style={{textAlign: 'center', padding: '2rem'}}>Loading...</td></tr>
              ) : transactions.length === 0 ? (
                <tr><td colSpan="7" style={{textAlign: 'center', padding: '2rem'}}>No transactions found</td></tr>
              ) : (
                transactions.map(tx => (
                  <tr key={tx.id}>
                    <td>{new Date(tx.created_at).toLocaleString()}</td>
                    <td className="font-mono">{tx.reference}</td>
                    <td>{tx.paid_by_name || 'Unknown'}</td>
                    <td>{tx.gateway_provider}</td>
                    <td style={{fontWeight: 500}}>GHS {parseFloat(tx.amount).toFixed(2)}</td>
                    <td>{getStatusBadge(tx.status)}</td>
                    <td style={{textAlign: 'right'}}>
                      <button 
                        onClick={() => handleVerify(tx.id)}
                        disabled={verifyingId === tx.id || tx.status === 'SUCCESSFUL'}
                        className="btn-secondary"
                        style={{padding: '0.25rem 0.75rem', fontSize: '0.8rem'}}
                      >
                        {verifyingId === tx.id ? <RefreshCw size={14} className="spin-animation" /> : 'Verify'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
