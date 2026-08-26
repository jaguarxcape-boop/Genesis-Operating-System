import React, { useEffect, useState, useCallback } from 'react';
import { 
  RefreshCw, AlertCircle, PieChart, FileText, Download, Calendar
} from 'lucide-react';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { useTitle } from '../../../../hooks/useTitle';
import { apiGet } from '../../../../api/auth/client';
import '../../AdminCommon.css';

export default function GeneralLedger() {
  useTitle('General Ledger');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Prerequisites
  const [accounts, setAccounts] = useState([]);
  const [periods, setPeriods] = useState([]);

  // Selection
  const [selectedAccount, setSelectedAccount] = useState('');
  const [selectedPeriod, setSelectedPeriod] = useState('');

  // Data
  const [ledgerData, setLedgerData] = useState(null);

  const fetchPrerequisites = useCallback(async () => {
    try {
      const [aRes, pRes] = await Promise.all([
        apiGet('/finance/accounts/'),
        apiGet('/finance/accounting-periods/')
      ]);
      setAccounts(aRes?.results || (Array.isArray(aRes) ? aRes : []));
      setPeriods(pRes?.results || (Array.isArray(pRes) ? pRes : []));
      
      // Auto select latest period
      const per = pRes?.results || pRes;
      if (per && per.length > 0) {
        setSelectedPeriod(per[0].id);
      }
    } catch (err) {
      console.error('Failed to fetch prerequisites:', err);
    }
  }, []);

  useEffect(() => {
    fetchPrerequisites();
  }, [fetchPrerequisites]);

  const fetchLedger = useCallback(async () => {
    if (!selectedAccount) return;
    setLoading(true);
    setError(null);
    try {
      let url = `/finance/accounts/${selectedAccount}/ledger/`;
      if (selectedPeriod) {
        url += `?period_id=${selectedPeriod}`;
      }
      const res = await apiGet(url);
      setLedgerData(res);
    } catch (err) {
      console.error('Failed to fetch ledger:', err);
      setError(err.message || 'Failed to load ledger data.');
      setLedgerData(null);
    } finally {
      setLoading(false);
    }
  }, [selectedAccount, selectedPeriod]);

  // When selection changes, fetch if account is selected
  useEffect(() => {
    if (selectedAccount) {
      fetchLedger();
    } else {
      setLedgerData(null);
    }
  }, [selectedAccount, selectedPeriod, fetchLedger]);

  return (
    <div className="container-premium">
      {/* Header */}
      <div className="admin-header">
        <div>
          <h1 className="admin-title">General Ledger</h1>
          <p className="admin-subtitle">View running balances and transaction history for specific accounts.</p>
        </div>
        <div className="admin-header-actions">
          <PremiumButton variant="outline" onClick={fetchLedger} icon={RefreshCw} loading={loading} disabled={!selectedAccount}>
            Refresh
          </PremiumButton>
          <PremiumButton variant="primary" icon={Download} disabled={!ledgerData}>
            Export CSV
          </PremiumButton>
        </div>
      </div>

      {/* Filters */}
      <GlassCard className="u-mb-6 u-p-4">
        <div className="u-grid u-grid-cols-1 md:u-grid-cols-3 u-gap-4 u-items-center">
          <div className="form-group">
            <label className="genesis-label u-flex u-items-center u-gap-2">
              <PieChart size={14} /> Select Account
            </label>
            <select 
              className="genesis-select" 
              value={selectedAccount} 
              onChange={e => setSelectedAccount(e.target.value)}
            >
              <option value="">-- Choose an Account --</option>
              {accounts.filter(a => a.is_active && (!a.children || a.children.length === 0)).map(a => (
                <option key={a.id} value={a.id}>{a.account_code} - {a.name}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="genesis-label u-flex u-items-center u-gap-2">
              <Calendar size={14} /> Accounting Period
            </label>
            <select 
              className="genesis-select" 
              value={selectedPeriod} 
              onChange={e => setSelectedPeriod(e.target.value)}
            >
              <option value="">All Time</option>
              {periods.map(p => (
                <option key={p.id} value={p.id}>{p.name} ({p.status})</option>
              ))}
            </select>
          </div>
        </div>
      </GlassCard>

      {/* Ledger View */}
      {loading ? (
        <GlassCard className="u-p-12 u-text-center u-text-slate-400">
          <div className="u-animate-spin u-inline-block u-w-8 u-h-8 u-border-2 u-border-cyan-500 u-border-t-transparent u-rounded-full u-mb-4" />
          <p>Loading Ledger...</p>
        </GlassCard>
      ) : error ? (
        <GlassCard className="u-p-8 u-text-center text-red-400 u-bg-red-500/10">
          <AlertCircle className="u-mx-auto u-mb-2" size={32} />
          <p>{error}</p>
        </GlassCard>
      ) : !ledgerData ? (
        <GlassCard className="u-p-12 u-text-center u-text-slate-400">
          <FileText className="u-mx-auto u-mb-4 u-opacity-50" size={48} />
          <p className="u-text-lg">No account selected.</p>
          <p className="u-text-sm u-opacity-70 u-mt-1">Please select an account and period above to view the ledger.</p>
        </GlassCard>
      ) : (
        <div className="u-grid u-grid-cols-1 lg:u-grid-cols-4 u-gap-6">
          
          {/* Summary Panel */}
          <div className="lg:u-col-span-1 u-flex u-flex-col u-gap-4">
            <GlassCard className="u-p-6 text-center u-bg-cyan-500/10 u-border-cyan-500/20">
              <div className="u-text-sm u-text-cyan-400 u-font-medium u-uppercase u-tracking-wider u-mb-2">Total Balance</div>
              <div className="u-text-3xl u-font-mono u-font-bold u-text-white">
                GH₵ {ledgerData.total_balance?.toFixed(2)}
              </div>
              <div className="u-text-xs u-text-slate-400 u-mt-2">
                Normal Balance: {ledgerData.account.normal_balance}
              </div>
            </GlassCard>
            
            <GlassCard className="u-p-6">
              <h3 className="u-text-lg u-font-medium u-text-white u-mb-4 u-border-b u-border-slate-700 u-pb-2">Account Details</h3>
              <div className="u-space-y-3 u-text-sm">
                <div className="u-flex u-justify-between">
                  <span className="u-text-slate-400">Code:</span>
                  <span className="u-text-white u-font-medium">{ledgerData.account.account_code}</span>
                </div>
                <div className="u-flex u-justify-between">
                  <span className="u-text-slate-400">Type:</span>
                  <span className="u-text-white u-font-medium">{ledgerData.account.account_type}</span>
                </div>
                <div className="u-flex u-justify-between">
                  <span className="u-text-slate-400">Lines:</span>
                  <span className="u-text-white u-font-medium">{ledgerData.lines?.length || 0}</span>
                </div>
              </div>
            </GlassCard>
          </div>

          {/* Lines Panel */}
          <GlassCard className="lg:u-col-span-3 u-overflow-hidden">
            <div className="genesis-table-header" style={{
              display: 'grid',
              gridTemplateColumns: '1.2fr 2fr 1fr 1fr',
              padding: '1rem',
              background: 'rgba(15, 23, 42, 0.6)'
            }}>
              <div>Date & Ref</div>
              <div>Description</div>
              <div className="u-text-right">Debit (Dr)</div>
              <div className="u-text-right">Credit (Cr)</div>
            </div>
            
            {ledgerData.lines && ledgerData.lines.length > 0 ? (
              <div className="u-flex u-flex-col">
                {ledgerData.lines.map(line => (
                  <div 
                    key={line.id}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1.2fr 2fr 1fr 1fr',
                      alignItems: 'center',
                      padding: '1rem',
                      borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                    }}
                    className="hover:bg-slate-800/50"
                  >
                    <div>
                      <div className="u-text-sm u-text-slate-300">{new Date(line.created_at).toLocaleDateString()}</div>
                      <div className="u-text-xs u-text-cyan-500 u-font-mono u-mt-1">{line.entry.journal_number}</div>
                    </div>
                    <div className="u-text-sm u-text-white">{line.description}</div>
                    <div className="u-text-right u-font-mono u-text-sm u-text-slate-300">
                      {parseFloat(line.debit) > 0 ? parseFloat(line.debit).toFixed(2) : '-'}
                    </div>
                    <div className="u-text-right u-font-mono u-text-sm u-text-slate-300">
                      {parseFloat(line.credit) > 0 ? parseFloat(line.credit).toFixed(2) : '-'}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="u-p-12 u-text-center u-text-slate-400">
                <p>No transactions found for this account in the selected period.</p>
              </div>
            )}
          </GlassCard>

        </div>
      )}
    </div>
  );
}
