import React, { useEffect, useState } from 'react';
import { Building2, Plus, Edit2, Trash2, Wallet, Search } from 'lucide-react';
import '../../AdminFinance.css';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import PremiumModal from '../../../../components/Common/PremiumModal';
import { apiGet, apiPost, apiPatch, apiDelete } from '../../../../api/auth/client';
import { useTitle } from '../../../../hooks/useTitle';
import { useAuth } from '../../../../hooks/useAuth';
import { hasRoutePermission } from '../../../../routes/routeManifest';
import '../../AdminCommon.css';


export default function BankAccounts() {
  useTitle('Bank Accounts');
  const { user } = useAuth();
  const canManage = hasRoutePermission(user, 'finance.manage_bank_accounts') || user?.is_superuser;

  const [accounts, setAccounts] = useState([]);
  const [glAccounts, setGlAccounts] = useState([]);
  const [isAdvancedMode, setIsAdvancedMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [pageError, setPageError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  
  const filteredAccounts = accounts.filter(acc => 
    acc.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    acc.bank_name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    acc.account_number.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    bank_name: '',
    account_number: '',
    account_type: 'BANK',
    currency: 'GHS',
    ledger_account: '',
    status: 'ACTIVE',
    is_default_collection: false
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [accRes, glRes, settingsRes] = await Promise.all([
        apiGet('/finance/bank-accounts/'),
        apiGet('/finance/accounts/?account_type=ASSET'),
        apiGet('/finance/settings/advanced-mode/')
      ]);
      setAccounts(accRes?.results || accRes || []);
      setGlAccounts(glRes?.results || glRes || []);
      setIsAdvancedMode(settingsRes?.is_advanced_finance_enabled || false);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleOpenModal = (acc = null) => {
    setFormError(null);
    if (acc) {
      setEditingId(acc.id);
      setFormData({
        name: acc.name,
        bank_name: acc.bank_name,
        account_number: acc.account_number,
        account_type: acc.account_type,
        currency: acc.currency,
        ledger_account: acc.ledger_account,
        status: acc.status,
        is_default_collection: acc.is_default_collection
      });
    } else {
      setEditingId(null);
      setFormData({
        name: '',
        bank_name: '',
        account_number: '',
        account_type: 'BANK',
        currency: 'GHS',
        ledger_account: '',
        status: 'ACTIVE',
        is_default_collection: false
      });
    }
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (editingId) {
        await apiPatch(`/finance/bank-accounts/${editingId}/`, formData);
      } else {
        await apiPost('/finance/bank-accounts/', formData);
      }
      setShowModal(false);
      fetchData();
    } catch (err) {
      setFormError(err.message || 'Error saving bank account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this bank account?")) {
      setPageError(null);
      try {
        await apiDelete(`/finance/bank-accounts/${id}/`);
        fetchData();
      } catch (err) {
        setPageError(err.message || 'Failed to delete. It may have associated statements.');
      }
    }
  };

  const handleMakeDefault = async (id) => {
    try {
      await apiPatch(`/finance/bank-accounts/${id}/`, { is_default_collection: true });
      fetchData();
    } catch (err) {
      setPageError(err.message || 'Failed to set default account.');
    }
  };

  return (
    <div className="container-premium">
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Bank Accounts</h1>
          <p className="admin-subtitle">Manage physical bank and mobile money accounts.</p>
        </div>
        <div className="admin-header-actions" style={{ display: 'flex', alignItems: 'center' }}>
          <div className="search-bar" style={{ position: 'relative', marginRight: '1rem' }}>
            <Search size={18} style={{ position: 'absolute', left: '10px', top: '10px', color: '#6b7280' }} />
            <input 
              type="text" 
              className="genesis-input" 
              placeholder="Search accounts..." 
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '2.5rem' }}
            />
          </div>
          {canManage && (
            <PremiumButton onClick={() => handleOpenModal()} icon={Plus} variant="primary">
              Add Account
            </PremiumButton>
          )}
        </div>
      </div>

      {pageError && (
        <div style={{ padding: '1rem', marginBottom: '1.5rem', backgroundColor: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '8px', color: '#ef4444', fontSize: '0.875rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{pageError}</span>
          <button type="button" style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontWeight: 600 }} onClick={() => setPageError(null)}>Dismiss</button>
        </div>
      )}

      <GlassCard className="bank-card">
        {loading ? (
          <div className="bank-loading">Loading...</div>
        ) : (
          <table className="bank-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Bank Name</th>
                <th>Account Number</th>
                <th>Current Balance</th>
                <th>GL Mapping</th>
                <th>Status</th>
                {canManage && <th style={{ textAlign: 'right' }}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {filteredAccounts.map(acc => (
                <tr key={acc.id}>
                  <td className="bank-name">
                    {acc.name} 
                    {acc.is_default_collection && <span className="bank-default-badge" style={{marginLeft: '8px', fontSize: '10px', padding: '2px 6px', background: '#3b82f6', color: 'white', borderRadius: '4px'}}>Default</span>}
                  </td>
                  <td>{acc.bank_name}</td>
                  <td className="bank-mono">
                    {acc.account_number} <span style={{marginLeft: '4px', fontSize: '11px', color: '#6b7280', fontWeight: 'bold'}}>{acc.currency}</span>
                  </td>
                  <td className="bank-balance" style={{ fontWeight: '600' }}>
                    {Number(acc.current_balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="bank-gl">{acc.ledger_account_code} - {acc.ledger_account_name}</td>
                  <td>
                    <span className={`bank-status ${acc.status === 'ACTIVE' ? 'active' : 'inactive'}`}>
                      {acc.status}
                    </span>
                  </td>
                  {canManage && (
                    <td style={{ textAlign: 'right', minWidth: '120px' }}>
                      {!acc.is_default_collection && (
                        <button onClick={() => handleMakeDefault(acc.id)} className="bank-action default" title="Make Default" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#10b981', marginRight: '4px' }}>
                          <Wallet size={16} />
                        </button>
                      )}
                      <button onClick={() => handleOpenModal(acc)} className="bank-action edit" title="Edit" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#3b82f6', marginRight: '4px' }}>
                        <Edit2 size={16} />
                      </button>
                      <button onClick={() => handleDelete(acc.id)} className="bank-action delete" title="Delete" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#ef4444' }}>
                        <Trash2 size={16} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {filteredAccounts.length === 0 && (
                <tr>
                  <td colSpan={canManage ? 7 : 6} className="bank-empty">
                    No bank accounts configured.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </GlassCard>

      {/* Modal */}
      <PremiumModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editingId ? 'Edit Bank Account' : 'Add Bank Account'}
        icon={editingId ? Edit2 : Wallet}
        maxWidth="600px"
      >
        <form onSubmit={handleSubmit} className="bank-form">
          {formError && (
            <div style={{ padding: '0.75rem', marginBottom: '1rem', backgroundColor: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '6px', color: '#ef4444', fontSize: '0.875rem' }}>
              {formError}
            </div>
          )}
          <div className="form-group">
            <label className="genesis-label">Account Display Name</label>
            <input required type="text" className="genesis-input" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="e.g. Main Operational Account" />
          </div>
          <div className="bank-form-grid">
            <div className="form-group">
              <label className="genesis-label">Bank Name</label>
              <input required type="text" className="genesis-input" value={formData.bank_name} onChange={e => setFormData({...formData, bank_name: e.target.value})} placeholder="e.g. Ecobank" />
            </div>
            <div className="form-group">
              <label className="genesis-label">Account Number</label>
              <input required type="text" className="genesis-input bank-mono" value={formData.account_number} onChange={e => setFormData({...formData, account_number: e.target.value})} />
            </div>
          </div>
          <div className="bank-form-grid">
            <div className="form-group">
              <label className="genesis-label">Account Type</label>
              <select required className="genesis-select" value={formData.account_type} onChange={e => setFormData({...formData, account_type: e.target.value})}>
                <option value="BANK">Bank Account</option>
                <option value="MOBILE_MONEY">Mobile Money</option>
                <option value="CASH">Petty Cash</option>
              </select>
            </div>
            <div className="form-group">
              <label className="genesis-label">Currency</label>
              <input required type="text" className="genesis-input" value={formData.currency} onChange={e => setFormData({...formData, currency: e.target.value})} />
            </div>
          </div>
          {isAdvancedMode && (
            <div className="form-group">
              <label className="genesis-label">GL Asset Account Mapping</label>
              <select required={isAdvancedMode} className="genesis-select" value={formData.ledger_account} onChange={e => setFormData({...formData, ledger_account: e.target.value})}>
                <option value="">Select GL Account...</option>
                {glAccounts.map(gl => (
                  <option key={gl.id} value={gl.id}>{gl.account_code} - {gl.name}</option>
                ))}
              </select>
            </div>
          )}
          <div className="bank-form-grid">
            <div className="form-group">
              <label className="genesis-label">Status</label>
              <select required className="genesis-select" value={formData.status} onChange={e => setFormData({...formData, status: e.target.value})}>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="FROZEN">Frozen</option>
              </select>
            </div>
            <div className="bank-checkbox-group">
              <input type="checkbox" id="is_default" checked={formData.is_default_collection} onChange={e => setFormData({...formData, is_default_collection: e.target.checked})} className="genesis-checkbox" />
              <label htmlFor="is_default">Default Collection Account</label>
            </div>
          </div>

          <div className="bank-form-actions">
            <PremiumButton type="button" variant="outline" onClick={() => setShowModal(false)} disabled={isSubmitting}>Cancel</PremiumButton>
            <PremiumButton type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : (editingId ? 'Save Changes' : 'Create Account')}
            </PremiumButton>
          </div>
        </form>
      </PremiumModal>
    </div>
  );
}
