import React, { useEffect, useState } from 'react';
import { Building2, Plus, Edit2, Trash2, Wallet } from 'lucide-react';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import PremiumModal from '../../../../components/Common/PremiumModal';
import { apiGet, apiPost, apiPatch, apiDelete } from '../../../../api/auth/client';
import { useTitle } from '../../../../hooks/useTitle';
import { useAuth } from '../../../../hooks/useAuth';
import { hasRoutePermission } from '../../../../routes/routeManifest';
import '../../AdminCommon.css';
import '../../AdminFinance.css';

export default function BankAccounts() {
  useTitle('Bank Accounts');
  const { user } = useAuth();
  const canManage = hasRoutePermission(user, 'finance.manage_bank_accounts') || user?.is_superuser;

  const [accounts, setAccounts] = useState([]);
  const [glAccounts, setGlAccounts] = useState([]);
  const [isAdvancedMode, setIsAdvancedMode] = useState(false);
  const [loading, setLoading] = useState(true);
  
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
    try {
      if (editingId) {
        await apiPatch(`/finance/bank-accounts/${editingId}/`, formData);
      } else {
        await apiPost('/finance/bank-accounts/', formData);
      }
      setShowModal(false);
      fetchData();
    } catch (err) {
      alert('Error saving bank account.');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this bank account?")) {
      try {
        await apiDelete(`/finance/bank-accounts/${id}/`);
        fetchData();
      } catch (err) {
        alert('Failed to delete. It may have associated statements.');
      }
    }
  };

  return (
    <div className="container-premium">
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Bank Accounts</h1>
          <p className="admin-subtitle">Manage physical bank and mobile money accounts.</p>
        </div>
        {canManage && (
          <div className="admin-header-actions">
            <PremiumButton onClick={() => handleOpenModal()} icon={Plus} variant="primary">
              Add Account
            </PremiumButton>
          </div>
        )}
      </div>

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
                <th>GL Mapping</th>
                <th>Status</th>
                {canManage && <th style={{ textAlign: 'right' }}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {accounts.map(acc => (
                <tr key={acc.id}>
                  <td className="bank-name">
                    {acc.name} 
                    {acc.is_default_collection && <span className="bank-default-badge">Default</span>}
                  </td>
                  <td>{acc.bank_name}</td>
                  <td className="bank-mono">{acc.account_number}</td>
                  <td className="bank-gl">{acc.ledger_account_code} - {acc.ledger_account_name}</td>
                  <td>
                    <span className={`bank-status ${acc.status === 'ACTIVE' ? 'active' : 'inactive'}`}>
                      {acc.status}
                    </span>
                  </td>
                  {canManage && (
                    <td style={{ textAlign: 'right' }}>
                      <button onClick={() => handleOpenModal(acc)} className="bank-action edit">
                        <Edit2 size={16} />
                      </button>
                      <button onClick={() => handleDelete(acc.id)} className="bank-action delete">
                        <Trash2 size={16} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {accounts.length === 0 && (
                <tr>
                  <td colSpan={canManage ? 6 : 5} className="bank-empty">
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
            <PremiumButton type="button" variant="outline" onClick={() => setShowModal(false)}>Cancel</PremiumButton>
            <PremiumButton type="submit" variant="primary">{editingId ? 'Save Changes' : 'Create Account'}</PremiumButton>
          </div>
        </form>
      </PremiumModal>
    </div>
  );
}
