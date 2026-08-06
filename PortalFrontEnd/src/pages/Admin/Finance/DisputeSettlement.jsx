import React, { useState, useEffect } from 'react';
import { 
  Search, 
  Filter, 
  Wallet, 
  History, 
  AlertCircle,
  Download,
  ShieldCheck,
  Calendar,
  User,
  CreditCard
} from 'lucide-react';
import GlassCard from '../../../components/Common/GlassCard';
import PremiumButton from '../../../components/Common/PremiumButton';
import { getTransactions } from '../../../api/admin/finance';
import '../AdminFinance.css';
import '../AdminCommon.css';

const DisputeSettlement = () => {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');

  const PAYMENT_MODES = [
    { value: 'ALL', label: 'All Modes' },
    { value: 'CASH', label: 'Cash' },
    { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
    { value: 'MOBILE_MONEY', label: 'Mobile Money' },
    { value: 'CHEQUE', label: 'Cheque' },
    { value: 'OTHER', label: 'Other' },
  ];

  const STATUS_MODES = [
    { value: 'ALL', label: 'All Outcomes' },
    { value: 'SUCCESS', label: 'Successful' },
    { value: 'FAILED', label: 'Failed' },
    { value: 'PENDING', label: 'Pending' },
  ];

  const fetchData = async () => {
    setLoading(true);
    try {
      const data = await getTransactions();
      // Filter for payments only
      const payments = (data?.results || (Array.isArray(data) ? data : [])).filter(
        tx => tx.transaction_type === 'PAYMENT'
      );
      setTransactions(payments);
    } catch (err) {
      console.error('Failed to fetch transactions:', err);
      setError('Unable to synchronize payment ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredTransactions = transactions.filter(tx => {
    const matchesSearch = tx.reference_number?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesMode = filterMode === 'ALL' || tx.payment_method === filterMode;
    const matchesStatus = filterStatus === 'ALL' || tx.status === filterStatus;
    return matchesSearch && matchesMode && matchesStatus;
  });

  return (
    <div className="container-premium u-pt-10">
      <div className="admin-header u-mb-10">
        <div>
          <h1 className="admin-title u-text-white">Settle Disputes</h1>
          <p className="admin-subtitle">Verify student payments and reconcile financial records.</p>
        </div>
        <div className="admin-btn-group">
          <PremiumButton variant="glass" onClick={fetchData} loading={loading}>
            <History className="icon-sm u-mr-2" />
            Refresh Ledger
          </PremiumButton>
        </div>
      </div>

      <div className="u-grid u-grid-cols-1 lg:u-grid-cols-4 u-gap-10">
        {/* Filters Sidebar */}
        <aside className="lg:u-col-span-1 sticky-sidebar-premium">
          <GlassCard className="u-p-8">
            <h3 className="card-title-premium u-mb-6">Filters</h3>
            
            <div className="u-mb-6">
              <label className="u-text-xs u-font-bold u-text-text-muted u-uppercase u-mb-2 u-block">Payment Mode</label>
              <div className="filter-group">
                {PAYMENT_MODES.map(mode => (
                  <button
                    key={mode.value}
                    onClick={() => setFilterMode(mode.value)}
                    className={`filter-pill-btn ${filterMode === mode.value ? 'active' : ''}`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="u-mb-6">
              <label className="u-text-xs u-font-bold u-text-text-muted u-uppercase u-mb-2 u-block">Status</label>
              <div className="filter-group">
                {STATUS_MODES.map(status => (
                  <button
                    key={status.value}
                    onClick={() => setFilterStatus(status.value)}
                    className={`filter-pill-btn ${filterStatus === status.value ? 'active' : ''}`}
                  >
                    {status.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="u-mt-auto">
                <div className="u-p-4 u-bg-slate-800/50 u-rounded-lg u-border u-border-slate-700/50">
                    <div className="u-flex u-items-center u-gap-3 u-mb-2">
                        <ShieldCheck size={18} className="u-text-emerald-500" />
                        <span className="u-text-sm u-font-bold">Verification Protocol</span>
                    </div>
                    <p className="u-text-xs u-text-text-muted">
                        All payments shown here have been digitally signed. Cross-reference with bank statements for final settlement.
                    </p>
                </div>
            </div>
          </GlassCard>
        </aside>

        {/* Main Ledger */}
        <main className="lg:u-col-span-3">
          <GlassCard className="u-overflow-hidden">
            <div className="ledger-search-bar">
              <div className="search-input-wrapper u-flex-1">
                <Search className="search-icon-fixed" />
                <input 
                  type="text" 
                  placeholder="Search by Reference Number..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="search-input-premium"
                />
              </div>
            </div>

            <div className="table-scroll-container">
              <table className="premium-ledger-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Reference</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Date</th>
                    <th className="u-text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan="6" className="table-empty-state">Synchronizing secure records...</td></tr>
                  ) : filteredTransactions.length === 0 ? (
                    <tr>
                        <td colSpan="6" className="table-empty-state">
                            <AlertCircle className="u-mx-auto u-mb-2 u-opacity-50" />
                            No matching payments found in the ledger.
                        </td>
                    </tr>
                  ) : filteredTransactions.map(tx => (
                    <tr key={tx.id}>
                      <td>
                        <div className="u-flex u-items-center u-gap-3">
                            <div className="student-avatar-mini">
                                <User size={14} />
                            </div>
                            <div className="u-flex-col">
                                <span className="u-font-bold u-text-sm">{tx.student_name}</span>
                                <span className="u-text-xs u-text-text-muted">{tx.payment_method_display}</span>
                            </div>
                        </div>
                      </td>
                      <td>
                        <code className="u-text-xs u-text-cyan-500 u-bg-cyan-500/10 u-px-2 u-py-1 u-rounded">
                            {tx.reference_number}
                        </code>
                      </td>
                      <td>
                        <span className={`u-font-bold ${tx.status === 'SUCCESS' ? 'u-text-emerald-500' : 'u-text-rose-500'}`}>
                            GH₵ {parseFloat(tx.amount).toLocaleString()}
                        </span>
                      </td>
                      <td>
                        <span className={`status-pill ${tx.status === 'SUCCESS' ? 'success' : tx.status === 'FAILED' ? 'danger' : 'warning'}`}>
                            {tx.status_display}
                        </span>
                      </td>
                      <td>
                        <div className="u-flex u-items-center u-gap-2 u-text-text-muted">
                            <Calendar size={14} />
                            <span className="u-text-xs">{new Date(tx.timestamp).toLocaleDateString()}</span>
                        </div>
                      </td>
                      <td className="u-text-right">
                        <button className="text-btn">Verify</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </main>
      </div>
    </div>
  );
};

export default DisputeSettlement;

