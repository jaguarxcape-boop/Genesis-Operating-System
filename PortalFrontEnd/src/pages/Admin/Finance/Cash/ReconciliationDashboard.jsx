import React, { useEffect, useState } from 'react';
import { RefreshCw, Play, CheckCircle, AlertTriangle } from 'lucide-react';
import '../../AdminFinance.css';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { apiGet, apiPost } from '../../../../api/auth/client';
import { useTitle } from '../../../../hooks/useTitle';
import '../../AdminCommon.css';

export default function ReconciliationDashboard() {
  useTitle('Bank Reconciliation');

  const [accounts, setAccounts] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [activeSession, setActiveSession] = useState(null);
  const [unreconciledTxs, setUnreconciledTxs] = useState([]);

  const [newSessionData, setNewSessionData] = useState({
    bank_account_id: '',
    end_date: '',
    closing_balance: ''
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [accRes, sessRes] = await Promise.all([
        apiGet('/finance/bank-accounts/'),
        apiGet('/finance/reconciliation-sessions/')
      ]);
      setAccounts(accRes?.results || accRes || []);
      setSessions(sessRes?.results || sessRes || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleStartSession = async (e) => {
    e.preventDefault();
    try {
      const res = await apiPost('/finance/reconciliation-sessions/', {
        bank_account: newSessionData.bank_account_id,
        statement_end_date: newSessionData.end_date,
        statement_closing_balance: newSessionData.closing_balance,
        status: 'DRAFT'
      });
      alert('Reconciliation session started.');
      fetchData();
      loadSession(res);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to start session.');
    }
  };

  const loadSession = async (session) => {
    setActiveSession(session);
    if (session.status === 'DRAFT') {
      try {
        const txs = await apiGet(`/finance/bank-transactions/?bank_account_id=${session.bank_account}&is_reconciled=false`);
        setUnreconciledTxs(txs?.results || txs || []);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleAutoMatch = async () => {
    if (!activeSession) return;
    try {
      const res = await apiPost(`/finance/reconciliation-sessions/${activeSession.id}/auto_match/`);
      alert(res.message);
      loadSession(activeSession);
    } catch (err) {
      alert(err.response?.data?.error || 'Auto-match failed.');
    }
  };

  const handleComplete = async () => {
    if (!activeSession) return;
    if (unreconciledTxs.length > 0) {
      if (!window.confirm(`There are still ${unreconciledTxs.length} unreconciled transactions. Are you sure you want to complete this session?`)) {
        return;
      }
    }
    try {
      await apiPost(`/finance/reconciliation-sessions/${activeSession.id}/complete/`);
      alert("Session completed successfully.");
      setActiveSession(null);
      fetchData();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to complete session.');
    }
  };

  return (
    <div className="container-premium">
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Bank Reconciliation</h1>
          <p className="admin-subtitle">Match bank statements against GenesisOs ledgers.</p>
        </div>
      </div>

      {!activeSession ? (
        <div className="u-grid u-grid-cols-1 lg:u-grid-cols-2 u-gap-6">
          <GlassCard className="u-p-6">
            <h2 className="u-text-lg u-font-bold text-cyan-400 u-mb-4">Start New Session</h2>
            <form onSubmit={handleStartSession} className="u-space-y-4">
              <div>
                <label className="genesis-label">Bank Account</label>
                <select required className="genesis-select" value={newSessionData.bank_account_id} onChange={e => setNewSessionData({...newSessionData, bank_account_id: e.target.value})}>
                  <option value="">-- Select Account --</option>
                  {accounts.map(acc => (
                    <option key={acc.id} value={acc.id}>{acc.bank_name} - {acc.account_number}</option>
                  ))}
                </select>
              </div>
              <div className="u-grid u-grid-cols-2 u-gap-4">
                <div>
                  <label className="genesis-label">Statement End Date</label>
                  <input required type="date" className="genesis-input" value={newSessionData.end_date} onChange={e => setNewSessionData({...newSessionData, end_date: e.target.value})} />
                </div>
                <div>
                  <label className="genesis-label">Ending Balance (Statement)</label>
                  <input required type="number" step="0.01" className="genesis-input" value={newSessionData.closing_balance} onChange={e => setNewSessionData({...newSessionData, closing_balance: e.target.value})} />
                </div>
              </div>
              <PremiumButton type="submit" variant="primary" icon={Play} className="u-w-full">Start Reconciliation</PremiumButton>
            </form>
          </GlassCard>

          <GlassCard className="u-p-6">
            <h2 className="u-text-lg u-font-bold text-cyan-400 u-mb-4">Recent Sessions</h2>
            {loading ? <p>Loading...</p> : (
              <table className="u-w-full u-text-left u-text-sm">
                <thead>
                  <tr className="border-b border-slate-700">
                    <th className="u-py-2">Account</th>
                    <th className="u-py-2">End Date</th>
                    <th className="u-py-2">Status</th>
                    <th className="u-py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.slice(0, 5).map(s => (
                    <tr key={s.id} className="border-b border-slate-700/50">
                      <td className="u-py-2">{accounts.find(a => a.id === s.bank_account)?.bank_name}</td>
                      <td className="u-py-2">{s.statement_end_date}</td>
                      <td className="u-py-2">
                        <span className={`u-px-2 u-py-1 u-rounded u-text-xs ${s.status === 'COMPLETED' ? 'u-bg-emerald-900/30 text-emerald-400' : 'u-bg-amber-900/30 text-amber-400'}`}>
                          {s.status}
                        </span>
                      </td>
                      <td className="u-py-2 u-text-right">
                        {s.status === 'DRAFT' && (
                          <PremiumButton variant="outline" onClick={() => loadSession(s)} className="u-py-1 u-px-3 u-text-xs">Resume</PremiumButton>
                        )}
                      </td>
                    </tr>
                  ))}
                  {sessions.length === 0 && (
                    <tr>
                      <td colSpan="4" className="u-py-4 text-center text-slate-500">No sessions found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </GlassCard>
        </div>
      ) : (
        <div>
          <div className="u-flex u-justify-between u-items-center u-mb-6">
            <div>
              <h2 className="u-text-2xl u-font-bold text-cyan-400">Active Session</h2>
              <p className="text-slate-400">Account: {accounts.find(a => a.id === activeSession.bank_account)?.bank_name} | End Date: {activeSession.statement_end_date}</p>
            </div>
            <div className="u-flex u-gap-3">
              <PremiumButton variant="outline" onClick={() => setActiveSession(null)}>Save & Close</PremiumButton>
              <PremiumButton variant="primary" onClick={handleAutoMatch} icon={RefreshCw}>Run Auto-Match</PremiumButton>
              <PremiumButton variant="primary" onClick={handleComplete} icon={CheckCircle} className="!u-bg-emerald-600 hover:!u-bg-emerald-500 !u-border-emerald-500">Complete Session</PremiumButton>
            </div>
          </div>

          <GlassCard className="u-p-6">
            <h3 className="u-text-lg u-font-bold text-amber-400 flex items-center u-mb-4">
              <AlertTriangle size={20} className="u-mr-2" /> Unreconciled Bank Transactions ({unreconciledTxs.length})
            </h3>
            
            <div className="u-overflow-x-auto">
              <table className="u-w-full u-text-left u-text-sm">
                <thead>
                  <tr className="border-b border-slate-700">
                    <th className="u-py-3">Date</th>
                    <th className="u-py-3">Description</th>
                    <th className="u-py-3">Reference</th>
                    <th className="u-py-3 u-text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {unreconciledTxs.map(tx => (
                    <tr key={tx.id} className="border-b border-slate-700/50 hover:bg-slate-800/30">
                      <td className="u-py-3 font-mono text-slate-300">{tx.date}</td>
                      <td className="u-py-3">{tx.description}</td>
                      <td className="u-py-3 font-mono text-slate-400">{tx.reference}</td>
                      <td className={`u-py-3 u-text-right font-bold ${tx.amount > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        {Number(tx.amount).toLocaleString(undefined, {minimumFractionDigits: 2})}
                      </td>
                    </tr>
                  ))}
                  {unreconciledTxs.length === 0 && (
                    <tr>
                      <td colSpan="4" className="u-text-center u-py-8 text-emerald-500">
                        All bank transactions have been reconciled!
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
