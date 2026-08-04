import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { 
  Plus, Trash2, CheckCircle2, FileText, RefreshCw, AlertCircle, 
  Search, ArrowRightCircle
} from 'lucide-react';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import PremiumModal from '../../../../components/Common/PremiumModal';
import { useTitle } from '../../../../hooks/useTitle';
import { apiGet, apiPost, apiDelete } from '../../../../api/auth/client';
import '../../AdminCommon.css';

export default function JournalManager() {
  useTitle('Journal Manager');

  const [journals, setJournals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Prerequisites Data
  const [accounts, setAccounts] = useState([]);
  const [periods, setPeriods] = useState([]);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const [formData, setFormData] = useState({
    date: '',
    description: '',
    reference: '',
    period: '',
    lines: [
      { account: '', debit: '0.00', credit: '0.00', description: '' },
      { account: '', debit: '0.00', credit: '0.00', description: '' }
    ]
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [jRes, aRes, pRes] = await Promise.all([
        apiGet('/finance/journals/'),
        apiGet('/finance/accounts/'),
        apiGet('/finance/accounting-periods/')
      ]);
      setJournals(jRes?.results || (Array.isArray(jRes) ? jRes : []));
      setAccounts(aRes?.results || (Array.isArray(aRes) ? aRes : []));
      setPeriods(pRes?.results || (Array.isArray(pRes) ? pRes : []));
    } catch (err) {
      console.error('Failed to fetch data:', err);
      setError(err.message || 'Failed to load journals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleOpenModal = () => {
    setFormError(null);
    setFormData({
      date: new Date().toISOString().split('T')[0],
      description: '',
      reference: '',
      period: periods.find(p => p.status === 'OPEN')?.id || '',
      lines: [
        { account: '', debit: '0.00', credit: '0.00', description: '' },
        { account: '', debit: '0.00', credit: '0.00', description: '' }
      ]
    });
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setFormError(null);
  };

  const handleLineChange = (index, field, value) => {
    const newLines = [...formData.lines];
    newLines[index][field] = value;
    
    // Auto-balance if they enter debit, zero out credit and vice versa
    if (field === 'debit' && parseFloat(value) > 0) newLines[index]['credit'] = '0.00';
    if (field === 'credit' && parseFloat(value) > 0) newLines[index]['debit'] = '0.00';

    setFormData(prev => ({ ...prev, lines: newLines }));
  };

  const addLine = () => {
    setFormData(prev => ({
      ...prev,
      lines: [...prev.lines, { account: '', debit: '0.00', credit: '0.00', description: '' }]
    }));
  };

  const removeLine = (index) => {
    if (formData.lines.length <= 2) return;
    const newLines = formData.lines.filter((_, i) => i !== index);
    setFormData(prev => ({ ...prev, lines: newLines }));
  };

  const totals = useMemo(() => {
    let tDebit = 0;
    let tCredit = 0;
    formData.lines.forEach(l => {
      tDebit += parseFloat(l.debit || '0') || 0;
      tCredit += parseFloat(l.credit || '0') || 0;
    });
    return { debit: tDebit, credit: tCredit, balanced: tDebit.toFixed(2) === tCredit.toFixed(2) && tDebit > 0 };
  }, [formData.lines]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    if (!totals.balanced) {
      setFormError('Journal must balance (Total Debits = Total Credits) and be greater than 0.');
      return;
    }

    setSubmitting(true);
    try {
      // Create Entry
      const entryPayload = {
        date: formData.date,
        description: formData.description,
        reference: formData.reference,
        period: formData.period
      };
      
      const entryRes = await apiPost('/finance/journals/', entryPayload);
      
      // Create Lines
      for (const line of formData.lines) {
        if (parseFloat(line.debit) > 0 || parseFloat(line.credit) > 0) {
          await apiPost('/finance/journal-lines/', {
            entry: entryRes.id,
            account: line.account,
            debit: line.debit,
            credit: line.credit,
            description: line.description || formData.description
          });
        }
      }

      handleCloseModal();
      fetchData();
    } catch (err) {
      console.error('Form submission failed:', err);
      setFormError(err.message || 'Failed to create journal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePost = async (journal) => {
    if (!window.confirm(`Are you sure you want to post journal ${journal.journal_number}? This cannot be undone.`)) return;
    try {
      await apiPost(`/finance/journals/${journal.id}/post/`);
      fetchData();
    } catch (err) {
      alert(err.message || 'Failed to post journal.');
    }
  };

  const handleDelete = async (journal) => {
    if (journal.status !== 'DRAFT') {
      alert('Only DRAFT journals can be deleted.');
      return;
    }
    if (!window.confirm(`Are you sure you want to delete journal ${journal.journal_number}?`)) return;
    try {
      await apiDelete(`/finance/journals/${journal.id}/`);
      fetchData();
    } catch (err) {
      alert(err.message || 'Failed to delete journal.');
    }
  };

  return (
    <div className="container-premium">
      {/* Header */}
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Journal Manager</h1>
          <p className="admin-subtitle">Create double-entry journals and post to the General Ledger.</p>
        </div>
        <div className="admin-header-actions">
          <PremiumButton variant="outline" onClick={fetchData} icon={RefreshCw} loading={loading}>
            Refresh
          </PremiumButton>
          <PremiumButton variant="primary" onClick={handleOpenModal} icon={Plus}>
            New Journal
          </PremiumButton>
        </div>
      </div>

      {/* Main List */}
      <GlassCard className="u-overflow-hidden u-mt-6">
        <div className="genesis-table-header" style={{
          display: 'grid',
          gridTemplateColumns: '1.5fr 1fr 2fr 1.5fr 1fr 120px',
          padding: '1rem',
          background: 'rgba(15, 23, 42, 0.6)'
        }}>
          <div>Journal #</div>
          <div>Date</div>
          <div>Description</div>
          <div>Period</div>
          <div>Status</div>
          <div className="u-text-right">Actions</div>
        </div>
        
        {loading && journals.length === 0 ? (
          <div className="u-p-12 u-text-center u-text-slate-400">
            <div className="u-animate-spin u-inline-block u-w-8 u-h-8 u-border-2 u-border-cyan-500 u-border-t-transparent u-rounded-full u-mb-4" />
            <p>Loading Journals...</p>
          </div>
        ) : error ? (
          <div className="u-p-8 u-text-center text-red-400 u-bg-red-500/10">
            <AlertCircle className="u-mx-auto u-mb-2" size={32} />
            <p>{error}</p>
          </div>
        ) : journals.length === 0 ? (
          <div className="u-p-12 u-text-center u-text-slate-400">
            <FileText className="u-mx-auto u-mb-4 u-opacity-50" size={48} />
            <p className="u-text-lg">No journals found.</p>
            <p className="u-text-sm u-opacity-70 u-mt-1">Create a new journal entry to get started.</p>
          </div>
        ) : (
          <div className="u-flex u-flex-col">
            {journals.map(journal => (
              <div 
                key={journal.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1.5fr 1fr 2fr 1.5fr 1fr 120px',
                  alignItems: 'center',
                  padding: '1rem',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                }}
                className="hover:bg-slate-800/50"
              >
                <div className="u-font-medium u-text-white">{journal.journal_number}</div>
                <div className="u-text-slate-300">{journal.date}</div>
                <div className="u-text-slate-300 u-truncate">{journal.description}</div>
                <div className="u-text-slate-400">{journal.period_name}</div>
                <div>
                  {journal.status === 'POSTED' ? (
                    <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-emerald-500/10 u-text-emerald-400 u-text-xs u-font-medium">
                      <CheckCircle2 size={12} /> Posted
                    </span>
                  ) : (
                    <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-amber-500/10 u-text-amber-400 u-text-xs u-font-medium">
                      <AlertCircle size={12} /> Draft
                    </span>
                  )}
                </div>
                <div className="u-flex u-items-center u-justify-end u-gap-2">
                  {journal.status === 'DRAFT' && (
                    <>
                      <button onClick={() => handlePost(journal)} className="u-p-2 u-text-slate-400 hover:u-text-emerald-400 hover:u-bg-slate-800 u-rounded-md u-transition-colors" title="Post to Ledger">
                        <ArrowRightCircle size={16} />
                      </button>
                      <button onClick={() => handleDelete(journal)} className="u-p-2 u-text-slate-400 hover:u-text-red-400 hover:u-bg-slate-800 u-rounded-md u-transition-colors" title="Delete Draft">
                        <Trash2 size={16} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      {/* Form Modal */}
      <PremiumModal
        isOpen={showModal}
        onClose={handleCloseModal}
        title="New Journal Entry"
        icon={Plus}
        maxWidth="800px"
      >
        <form onSubmit={handleSubmit} className="u-flex u-flex-col u-gap-6">
          {formError && (
            <div className="u-p-3 u-bg-red-500/10 u-border u-border-red-500/30 u-rounded-lg u-text-red-400 u-text-sm u-flex u-items-center u-gap-2">
              <AlertCircle size={16} />
              {formError}
            </div>
          )}

          <div className="u-grid u-grid-cols-2 md:u-grid-cols-3 u-gap-4">
            <div className="form-group">
              <label className="genesis-label">Date <span className="u-text-red-400">*</span></label>
              <input type="date" name="date" className="genesis-input" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} required />
            </div>
            <div className="form-group">
              <label className="genesis-label">Accounting Period <span className="u-text-red-400">*</span></label>
              <select className="genesis-select" value={formData.period} onChange={e => setFormData({...formData, period: e.target.value})} required>
                <option value="">Select Period</option>
                {periods.filter(p => p.status === 'OPEN').map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="genesis-label">Reference</label>
              <input type="text" className="genesis-input" placeholder="e.g. INV-001" value={formData.reference} onChange={e => setFormData({...formData, reference: e.target.value})} />
            </div>
          </div>
          <div className="form-group">
            <label className="genesis-label">Description <span className="u-text-red-400">*</span></label>
            <input type="text" className="genesis-input" required value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} />
          </div>

          <div className="u-border u-border-slate-700 u-rounded-lg u-overflow-hidden">
            <div className="u-grid u-grid-cols-12 u-gap-2 u-bg-slate-800 u-p-3 u-font-medium u-text-sm u-text-slate-300 border-b border-slate-700">
              <div className="u-col-span-5">Account</div>
              <div className="u-col-span-3">Description</div>
              <div className="u-col-span-2 u-text-right">Debit</div>
              <div className="u-col-span-2 u-text-right">Credit</div>
            </div>
            
            {formData.lines.map((line, idx) => (
              <div key={idx} className="u-grid u-grid-cols-12 u-gap-2 u-p-3 u-border-b u-border-slate-700/50 u-items-center">
                <div className="u-col-span-5 u-flex u-items-center u-gap-2">
                  <button type="button" onClick={() => removeLine(idx)} disabled={formData.lines.length <= 2} className="u-text-slate-500 hover:u-text-red-400 disabled:u-opacity-30">
                    <Trash2 size={14} />
                  </button>
                  <select className="genesis-select u-w-full" required value={line.account} onChange={e => handleLineChange(idx, 'account', e.target.value)}>
                    <option value="">Select Account</option>
                    {accounts.filter(a => a.is_active && (!a.children || a.children.length === 0)).map(a => (
                      <option key={a.id} value={a.id}>{a.account_code} - {a.name}</option>
                    ))}
                  </select>
                </div>
                <div className="u-col-span-3">
                  <input type="text" className="genesis-input" placeholder="Line desc..." value={line.description} onChange={e => handleLineChange(idx, 'description', e.target.value)} />
                </div>
                <div className="u-col-span-2">
                  <input type="number" step="0.01" min="0" className="genesis-input u-text-right" required value={line.debit} onChange={e => handleLineChange(idx, 'debit', e.target.value)} />
                </div>
                <div className="u-col-span-2">
                  <input type="number" step="0.01" min="0" className="genesis-input u-text-right" required value={line.credit} onChange={e => handleLineChange(idx, 'credit', e.target.value)} />
                </div>
              </div>
            ))}

            <div className="u-p-3 u-bg-slate-800/30 u-flex u-justify-between u-items-center">
              <PremiumButton type="button" variant="ghost" onClick={addLine} icon={Plus}>Add Line</PremiumButton>
              <div className="u-flex u-gap-6 u-font-mono u-text-lg">
                <div className={totals.debit > 0 ? "u-text-cyan-400" : "u-text-slate-400"}>Dr: {totals.debit.toFixed(2)}</div>
                <div className={totals.credit > 0 ? "u-text-cyan-400" : "u-text-slate-400"}>Cr: {totals.credit.toFixed(2)}</div>
              </div>
            </div>
          </div>

          <div className="u-flex u-justify-end u-gap-3 u-pt-4">
            <PremiumButton type="button" variant="ghost" onClick={handleCloseModal} disabled={submitting}>Cancel</PremiumButton>
            <PremiumButton type="submit" variant="primary" loading={submitting} disabled={!totals.balanced}>
              {totals.balanced ? 'Save Draft Journal' : 'Journal Must Balance'}
            </PremiumButton>
          </div>
        </form>
      </PremiumModal>
    </div>
  );
}
