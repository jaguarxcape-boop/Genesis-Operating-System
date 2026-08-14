import React, { useEffect, useState, useRef } from 'react';
import { UploadCloud, FileText, Download, CheckCircle, AlertCircle } from 'lucide-react';
import '../../AdminFinance.css';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { apiGet, apiPost } from '../../../../api/auth/client';
import { useTitle } from '../../../../hooks/useTitle';
import '../../AdminCommon.css';

export default function BankStatements() {
  useTitle('Bank Statements');

  const [statements, setStatements] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [uploading, setUploading] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const fileInputRef = useRef(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [stmtRes, accRes] = await Promise.all([
        apiGet('/finance/bank-statements/'),
        apiGet('/finance/bank-accounts/')
      ]);
      setStatements(stmtRes?.results || stmtRes || []);
      setAccounts(accRes?.results || accRes || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleUploadClick = () => {
    if (!selectedAccountId) {
      alert("Please select a bank account first.");
      return;
    }
    fileInputRef.current.click();
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('bank_account_id', selectedAccountId);

    try {
      await apiPost('/finance/bank-statements/upload_csv/', formData);
      alert('Statement uploaded and parsed successfully.');
      fetchData();
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.error || 'Failed to upload statement.');
    } finally {
      setUploading(false);
      e.target.value = null; // reset input
    }
  };

  return (
    <div className="container-premium">
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Bank Statements</h1>
          <p className="admin-subtitle">Import CSV statements for reconciliation.</p>
        </div>
      </div>

      {/* Upload Section */}
      <GlassCard className="u-mb-6 u-p-6">
        <h2 className="u-text-lg u-font-bold text-cyan-400 u-mb-4">Import New Statement</h2>
        <div className="u-flex u-gap-4 u-items-end">
          <div className="form-group u-mb-0 u-flex-1">
            <label className="genesis-label">Target Bank Account</label>
            <select className="genesis-select" value={selectedAccountId} onChange={(e) => setSelectedAccountId(e.target.value)}>
              <option value="">-- Select Bank Account --</option>
              {accounts.map(acc => (
                <option key={acc.id} value={acc.id}>{acc.bank_name} - {acc.account_number} ({acc.name})</option>
              ))}
            </select>
          </div>
          <div>
            <input type="file" accept=".csv" ref={fileInputRef} className="u-hidden" onChange={handleFileChange} />
            <PremiumButton onClick={handleUploadClick} variant="primary" icon={UploadCloud} loading={uploading} disabled={!selectedAccountId}>
              Upload CSV
            </PremiumButton>
          </div>
        </div>
        <div className="u-mt-4 u-text-xs text-slate-400 flex items-center">
          <AlertCircle size={14} className="u-mr-1" />
          CSV must contain columns: Date, Description, Reference, Amount
        </div>
      </GlassCard>

      {/* History Section */}
      <GlassCard className="u-p-6">
        <h2 className="u-text-lg u-font-bold text-cyan-400 u-mb-4">Import History</h2>
        {loading ? (
          <div className="u-p-12 u-text-center">Loading...</div>
        ) : (
          <table className="u-w-full u-text-left u-text-sm">
            <thead>
              <tr className="border-b border-slate-700">
                <th className="u-py-3">Upload Date</th>
                <th className="u-py-3">Bank Account</th>
                <th className="u-py-3">Period</th>
                <th className="u-py-3">Transactions</th>
                <th className="u-py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {statements.map(stmt => (
                <tr key={stmt.id} className="border-b border-slate-700/50 hover:bg-slate-800/30">
                  <td className="u-py-3 font-mono text-slate-300">{new Date(stmt.upload_date).toLocaleString()}</td>
                  <td className="u-py-3">
                    {accounts.find(a => a.id === stmt.bank_account)?.name || 'Unknown'}
                  </td>
                  <td className="u-py-3 font-mono">{stmt.start_date} to {stmt.end_date}</td>
                  <td className="u-py-3 text-cyan-400 font-bold">{stmt.transactions_count}</td>
                  <td className="u-py-3">
                    <span className="u-flex u-items-center text-emerald-400">
                      <CheckCircle size={16} className="u-mr-1" /> Imported
                    </span>
                  </td>
                </tr>
              ))}
              {statements.length === 0 && (
                <tr>
                  <td colSpan="5" className="u-text-center u-py-8 text-slate-500">
                    No statements have been imported yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </GlassCard>
    </div>
  );
}
