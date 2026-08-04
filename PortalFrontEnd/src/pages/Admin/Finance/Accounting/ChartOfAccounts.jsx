import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { 
  Plus, Edit2, Trash2, CheckCircle2, XCircle, 
  FolderPlus, RefreshCw, AlertCircle, Search, 
  Layers, FolderOpen, FileText, ChevronRight, ChevronDown
} from 'lucide-react';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import PremiumModal from '../../../../components/Common/PremiumModal';
import { useTitle } from '../../../../hooks/useTitle';
import { apiGet, apiPost, apiPatch, apiDelete } from '../../../../api/auth/client';
import '../../AdminCommon.css';
import '../../AdminFinance.css';

const ACCOUNT_TYPES = [
  { value: 'ASSET', label: 'Asset' },
  { value: 'LIABILITY', label: 'Liability' },
  { value: 'EQUITY', label: 'Equity' },
  { value: 'REVENUE', label: 'Revenue' },
  { value: 'EXPENSE', label: 'Expense' }
];

const NORMAL_BALANCES = [
  { value: 'DEBIT', label: 'Debit' },
  { value: 'CREDIT', label: 'Credit' }
];

// Recursive component to render account rows
const AccountRow = ({ account, level = 0, onEdit, onDelete }) => {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = account.children && account.children.length > 0;

  return (
    <>
      <div 
        className="coa-row"
        style={{
          background: level > 0 ? `rgba(255, 255, 255, ${level * 0.02})` : 'transparent',
        }}
      >
        <div style={{ paddingLeft: `${level * 1.5}rem` }}>
          {hasChildren ? (
            <button 
              onClick={() => setExpanded(!expanded)}
              className="coa-row-toggle"
            >
              {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </button>
          ) : (
            <span style={{ display: 'inline-block', width: '16px' }} />
          )}
        </div>
        
        <div className="coa-row-details">
          <div className="coa-row-icon">
            {hasChildren ? <FolderOpen size={16} /> : <FileText size={16} />}
          </div>
          <div className="coa-row-name-code">
            <div className="coa-row-name">{account.name}</div>
            <div className="coa-row-code">{account.account_code}</div>
          </div>
        </div>

        <div>
          <span className="coa-type-badge">
            {account.account_type}
          </span>
        </div>

        <div className="coa-balance-text">
          {account.normal_balance}
        </div>

        <div>
          {account.is_active ? (
            <span className="coa-status-pill active">
              <CheckCircle2 size={12} /> Active
            </span>
          ) : (
            <span className="coa-status-pill inactive">
              <XCircle size={12} /> Inactive
            </span>
          )}
        </div>

        <div className="coa-actions">
          <button 
            onClick={() => onEdit(account)}
            className="coa-action-btn"
            title="Edit Account"
          >
            <Edit2 size={16} />
          </button>
          <button 
            onClick={() => onDelete(account)}
            className="coa-action-btn delete"
            title="Delete Account"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {expanded && hasChildren && account.children.map(child => (
        <AccountRow 
          key={child.id} 
          account={child} 
          level={level + 1} 
          onEdit={onEdit} 
          onDelete={onDelete} 
        />
      ))}
    </>
  );
};


export default function ChartOfAccounts() {
  useTitle('Chart of Accounts');

  const [accounts, setAccounts] = useState([]); // Will store tree structure
  const [flatAccounts, setFlatAccounts] = useState([]); // Will store flat list for parent dropdown
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const [formData, setFormData] = useState({
    account_code: '',
    name: '',
    parent: '',
    account_type: 'ASSET',
    normal_balance: 'DEBIT',
    description: '',
    is_active: true
  });

  const fetchAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Fetch flat for dropdowns
      const flatRes = await apiGet('/finance/accounts/');
      setFlatAccounts(flatRes?.results || (Array.isArray(flatRes) ? flatRes : []));

      // Fetch tree for display
      const treeRes = await apiGet('/finance/accounts/?top_level=true');
      setAccounts(treeRes?.results || (Array.isArray(treeRes) ? treeRes : []));
    } catch (err) {
      console.error('Failed to fetch accounts:', err);
      setError(err.message || 'Failed to load chart of accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const handleOpenModal = (account = null) => {
    setFormError(null);
    if (account) {
      setEditingAccount(account);
      setFormData({
        account_code: account.account_code || '',
        name: account.name || '',
        parent: account.parent || '',
        account_type: account.account_type || 'ASSET',
        normal_balance: account.normal_balance || 'DEBIT',
        description: account.description || '',
        is_active: account.is_active ?? true
      });
    } else {
      setEditingAccount(null);
      setFormData({
        account_code: '',
        name: '',
        parent: '',
        account_type: 'ASSET',
        normal_balance: 'DEBIT',
        description: '',
        is_active: true
      });
    }
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setEditingAccount(null);
    setFormError(null);
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    const payload = {
      ...formData,
      parent: formData.parent ? parseInt(formData.parent, 10) : null
    };

    try {
      if (editingAccount) {
        await apiPatch(`/finance/accounts/${editingAccount.id}/`, payload);
      } else {
        await apiPost('/finance/accounts/', payload);
      }
      handleCloseModal();
      fetchAccounts();
    } catch (err) {
      console.error('Form submission failed:', err);
      setFormError(err.message || 'Failed to save account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (account) => {
    if (!window.confirm(`Are you sure you want to delete ${account.account_code} - ${account.name}? This cannot be undone.`)) {
      return;
    }
    try {
      await apiDelete(`/finance/accounts/${account.id}/`);
      fetchAccounts();
    } catch (err) {
      console.error('Delete failed:', err);
      alert(err.message || 'Failed to delete account.');
    }
  };

  // Minimal client-side search filtering on the top level 
  // (Full deep search would require flattening the tree or a recursive filter function)
  const filteredAccounts = useMemo(() => {
    if (!searchTerm) return accounts;
    const lower = searchTerm.toLowerCase();
    
    // Simple filter: only matches top-level if we don't do recursion
    // For a real production app, we'd recursively search and expand.
    return accounts.filter(a => 
      a.name.toLowerCase().includes(lower) || 
      a.account_code.toLowerCase().includes(lower) ||
      a.account_type.toLowerCase().includes(lower)
    );
  }, [accounts, searchTerm]);

  return (
    <div className="container-premium">
      {/* Header */}
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Chart of Accounts</h1>
          <p className="admin-subtitle">General Ledger hierarchy and account configurations.</p>
        </div>
        <div className="admin-header-actions">
          <PremiumButton 
            variant="outline" 
            onClick={fetchAccounts} 
            icon={RefreshCw} 
            loading={loading}
          >
            Refresh
          </PremiumButton>
          <PremiumButton 
            variant="primary" 
            onClick={() => handleOpenModal()} 
            icon={FolderPlus}
          >
            New Account
          </PremiumButton>
        </div>
      </div>

      {/* Controls & Search */}
      <GlassCard className="coa-search-card">
        <div className="coa-search-container">
          <div className="coa-search-bar">
            <Search size={18} className="coa-search-icon" />
            <input 
              type="text" 
              placeholder="Search accounts..." 
              className="coa-search-input"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
      </GlassCard>

      {/* Main List */}
      <GlassCard>
        <div className="coa-table-header">
          <div></div>
          <div>Account Details</div>
          <div>Type</div>
          <div>Balance</div>
          <div>Status</div>
          <div style={{ textAlign: 'right' }}>Actions</div>
        </div>
        
        {loading && accounts.length === 0 ? (
          <div className="coa-state-container">
            <div className="coa-spinner" />
            <p className="coa-state-subtitle">Loading Chart of Accounts...</p>
          </div>
        ) : error ? (
          <div className="coa-error-state">
            <AlertCircle className="coa-state-icon" size={32} />
            <p>{error}</p>
          </div>
        ) : filteredAccounts.length === 0 ? (
          <div className="coa-state-container">
            <Layers className="coa-state-icon" size={48} />
            <p className="coa-state-title">No accounts found.</p>
            <p className="coa-state-subtitle">Try adjusting your search or create a new account.</p>
          </div>
        ) : (
          <div>
            {filteredAccounts.map(account => (
              <AccountRow 
                key={account.id} 
                account={account} 
                onEdit={handleOpenModal} 
                onDelete={handleDelete} 
              />
            ))}
          </div>
        )}
      </GlassCard>

      {/* Form Modal */}
      <PremiumModal
        isOpen={showModal}
        onClose={handleCloseModal}
        title={editingAccount ? 'Edit Account' : 'New Account'}
        icon={editingAccount ? Edit2 : FolderPlus}
        maxWidth="600px"
      >
        <form onSubmit={handleSubmit} className="coa-modal-form">
          {formError && (
            <div className="coa-form-error">
              <AlertCircle size={16} />
              {formError}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="form-group">
              <label className="genesis-label">Account Code <span className="u-text-red-400">*</span></label>
              <input 
                type="text" 
                name="account_code" 
                className="genesis-input" 
                value={formData.account_code} 
                onChange={handleChange} 
                required 
                placeholder="e.g. 1000"
              />
            </div>
            
            <div className="form-group">
              <label className="genesis-label">Account Name <span className="u-text-red-400">*</span></label>
              <input 
                type="text" 
                name="name" 
                className="genesis-input" 
                value={formData.name} 
                onChange={handleChange} 
                required 
                placeholder="e.g. Cash in Bank"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="genesis-label">Parent Account (Optional)</label>
            <select 
              name="parent" 
              className="genesis-select" 
              value={formData.parent} 
              onChange={handleChange}
            >
              <option value="">-- None (Top Level) --</option>
              {flatAccounts.filter(a => a.id !== editingAccount?.id).map(a => (
                <option key={a.id} value={a.id}>
                  {a.account_code} - {a.name}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="form-group">
              <label className="genesis-label">Account Type</label>
              <select 
                name="account_type" 
                className="genesis-select" 
                value={formData.account_type} 
                onChange={handleChange}
                required
              >
                {ACCOUNT_TYPES.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="genesis-label">Normal Balance</label>
              <select 
                name="normal_balance" 
                className="genesis-select" 
                value={formData.normal_balance} 
                onChange={handleChange}
                required
              >
                {NORMAL_BALANCES.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="genesis-label">Description</label>
            <textarea 
              name="description" 
              className="genesis-input" 
              value={formData.description} 
              onChange={handleChange} 
              rows={3} 
            />
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '0.75rem',
            background: 'rgba(30, 41, 59, 0.5)',
            borderRadius: '0.5rem'
          }} className="form-group">
            <input 
              type="checkbox" 
              id="is_active" 
              name="is_active" 
              checked={formData.is_active} 
              onChange={handleChange} 
              className="genesis-checkbox"
            />
            <label htmlFor="is_active" className="genesis-label" style={{ marginBottom: 0, cursor: 'pointer' }}>
              Active Account
              <span style={{ display: 'block', fontSize: '0.75rem', color: '#9ca3af', fontWeight: 'normal', marginTop: '0.25rem' }}>
                Inactive accounts cannot be selected for new transactions.
              </span>
            </label>
          </div>

          <div style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '0.75rem',
            paddingTop: '1rem',
            borderTop: '1px solid rgba(255, 255, 255, 0.1)'
          }}>
            <PremiumButton type="button" variant="ghost" onClick={handleCloseModal} disabled={submitting}>
              Cancel
            </PremiumButton>
            <PremiumButton type="submit" variant="primary" loading={submitting}>
              {editingAccount ? 'Update Account' : 'Create Account'}
            </PremiumButton>
          </div>
        </form>
      </PremiumModal>
    </div>
  );
}
