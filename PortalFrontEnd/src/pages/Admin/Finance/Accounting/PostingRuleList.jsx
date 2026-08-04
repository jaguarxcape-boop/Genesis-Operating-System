import React, { useEffect, useState, useCallback } from 'react';
import { 
  Settings, Plus, Edit2, CheckCircle, XCircle, AlertCircle, RefreshCw 
} from 'lucide-react';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { useTitle } from '../../../../hooks/useTitle';
import { apiGet, apiPost, apiPut } from '../../../../api/auth/client';
import '../../AdminCommon.css';

export default function PostingRuleList() {
  useTitle('Event Rules');

  const [rules, setRules] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  
  const [formData, setFormData] = useState({
    event_type: 'STUDENT_CHARGE_APPLIED',
    priority: 10,
    debit_account: '',
    credit_account: '',
    is_active: true,
    description: ''
  });

  const eventTypes = [
    { value: 'STUDENT_CHARGE_APPLIED', label: 'Student Charge Applied' },
    { value: 'PAYMENT_RECEIVED', label: 'Payment Received' },
    { value: 'PAYMENT_REVERSED', label: 'Payment Reversed' },
    { value: 'ADJUSTMENT_APPROVED', label: 'Adjustment Approved' }
  ];

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [rulesRes, accountsRes] = await Promise.all([
        apiGet('/finance/posting-rules/'),
        apiGet('/finance/accounts/')
      ]);
      setRules(rulesRes?.results || rulesRes || []);
      setAccounts(accountsRes?.results || accountsRes || []);
    } catch (err) {
      setError(err.message || 'Failed to fetch posting rules.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleOpenModal = (rule = null) => {
    if (rule) {
      setEditingRule(rule);
      setFormData({
        event_type: rule.event_type,
        priority: rule.priority,
        debit_account: rule.debit_account,
        credit_account: rule.credit_account,
        is_active: rule.is_active,
        description: rule.description
      });
    } else {
      setEditingRule(null);
      setFormData({
        event_type: 'STUDENT_CHARGE_APPLIED',
        priority: 10,
        debit_account: '',
        credit_account: '',
        is_active: true,
        description: ''
      });
    }
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editingRule) {
        await apiPut(`/finance/posting-rules/${editingRule.id}/`, formData);
      } else {
        await apiPost('/finance/posting-rules/', formData);
      }
      setIsModalOpen(false);
      fetchData();
    } catch (err) {
      alert(err.message || 'Error saving posting rule.');
    }
  };

  const toggleActive = async (rule) => {
    try {
      await apiPut(`/finance/posting-rules/${rule.id}/`, {
        ...rule,
        is_active: !rule.is_active
      });
      fetchData();
    } catch (err) {
      alert(err.message || 'Error toggling rule status.');
    }
  };

  return (
    <div className="container-premium">
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Event Rules</h1>
          <p className="admin-subtitle">Configure which accounts to debit and credit for operational events.</p>
        </div>
        <div className="admin-header-actions">
          <PremiumButton variant="outline" onClick={fetchData} icon={RefreshCw}>Refresh</PremiumButton>
          <PremiumButton variant="primary" onClick={() => handleOpenModal()} icon={Plus}>Add Rule</PremiumButton>
        </div>
      </div>

      {error && (
        <GlassCard className="u-p-4 u-mb-6 text-red-400 u-bg-red-500/10 u-border-red-500/20">
          <AlertCircle className="u-inline-block u-mr-2" size={18} />
          {error}
        </GlassCard>
      )}

      <GlassCard className="u-overflow-hidden">
        <div className="genesis-table-header" style={{
          display: 'grid',
          gridTemplateColumns: '2fr 1fr 2fr 2fr 1fr 1fr',
          padding: '1rem',
          background: 'rgba(15, 23, 42, 0.6)'
        }}>
          <div>Event Type</div>
          <div>Priority</div>
          <div>Debit Account (Dr)</div>
          <div>Credit Account (Cr)</div>
          <div className="u-text-center">Status</div>
          <div className="u-text-right">Actions</div>
        </div>

        {loading ? (
          <div className="u-p-12 u-text-center u-text-slate-400">Loading rules...</div>
        ) : rules.length === 0 ? (
          <div className="u-p-12 u-text-center u-text-slate-400">
            <Settings className="u-mx-auto u-mb-4 u-opacity-50" size={48} />
            <p>No posting rules configured.</p>
          </div>
        ) : (
          <div className="u-flex u-flex-col">
            {rules.map(rule => (
              <div 
                key={rule.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '2fr 1fr 2fr 2fr 1fr 1fr',
                  alignItems: 'center',
                  padding: '1rem',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                }}
                className={`hover:bg-slate-800/50 ${!rule.is_active ? 'u-opacity-50' : ''}`}
              >
                <div>
                  <div className="u-font-medium u-text-white">{rule.event_type}</div>
                  <div className="u-text-xs u-text-slate-400">{rule.description}</div>
                </div>
                <div className="u-text-slate-300">{rule.priority}</div>
                <div className="u-text-cyan-400 u-text-sm">{rule.debit_account_code} - {rule.debit_account_name}</div>
                <div className="u-text-cyan-400 u-text-sm">{rule.credit_account_code} - {rule.credit_account_name}</div>
                <div className="u-text-center">
                  {rule.is_active ? (
                    <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-green-500/10 u-text-green-400 u-text-xs">
                      <CheckCircle size={12} /> Active
                    </span>
                  ) : (
                    <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-slate-500/10 u-text-slate-400 u-text-xs">
                      <XCircle size={12} /> Inactive
                    </span>
                  )}
                </div>
                <div className="u-flex u-justify-end u-gap-2">
                  <button onClick={() => toggleActive(rule)} className="u-p-2 hover:bg-slate-700 u-rounded-lg u-transition-colors">
                    <RefreshCw size={16} className={rule.is_active ? 'u-text-slate-400' : 'u-text-green-400'} />
                  </button>
                  <button onClick={() => handleOpenModal(rule)} className="u-p-2 hover:bg-slate-700 u-rounded-lg u-text-cyan-400 u-transition-colors">
                    <Edit2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      {/* Modal */}
      {isModalOpen && (
        <div className="u-fixed u-inset-0 u-z-50 u-flex u-items-center u-justify-center u-bg-black/80 u-backdrop-blur-sm p-4">
          <GlassCard className="u-w-full u-max-w-2xl u-p-6">
            <h2 className="u-text-xl u-font-semibold u-text-white u-mb-6">
              {editingRule ? 'Edit Posting Rule' : 'Create Posting Rule'}
            </h2>
            <form onSubmit={handleSave} className="u-space-y-4">
              <div className="u-grid u-grid-cols-2 u-gap-4">
                <div className="form-group">
                  <label className="genesis-label">Event Type</label>
                  <select 
                    className="genesis-select" 
                    value={formData.event_type}
                    onChange={e => setFormData({...formData, event_type: e.target.value})}
                    required
                  >
                    {eventTypes.map(t => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="genesis-label">Priority (Higher runs first)</label>
                  <input 
                    type="number" 
                    className="genesis-input" 
                    value={formData.priority}
                    onChange={e => setFormData({...formData, priority: parseInt(e.target.value)})}
                    required 
                  />
                </div>
              </div>

              <div className="u-grid u-grid-cols-2 u-gap-4">
                <div className="form-group">
                  <label className="genesis-label">Debit Account (Dr)</label>
                  <select 
                    className="genesis-select" 
                    value={formData.debit_account}
                    onChange={e => setFormData({...formData, debit_account: e.target.value})}
                    required
                  >
                    <option value="">Select Account</option>
                    {accounts.filter(a => !a.children || a.children.length === 0).map(a => (
                      <option key={a.id} value={a.id}>{a.account_code} - {a.name}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="genesis-label">Credit Account (Cr)</label>
                  <select 
                    className="genesis-select" 
                    value={formData.credit_account}
                    onChange={e => setFormData({...formData, credit_account: e.target.value})}
                    required
                  >
                    <option value="">Select Account</option>
                    {accounts.filter(a => !a.children || a.children.length === 0).map(a => (
                      <option key={a.id} value={a.id}>{a.account_code} - {a.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              
              <div className="form-group">
                <label className="genesis-label">Description (Optional)</label>
                <input 
                  type="text" 
                  className="genesis-input" 
                  value={formData.description}
                  onChange={e => setFormData({...formData, description: e.target.value})}
                  placeholder="E.g. Standard charge logic"
                />
              </div>

              <div className="form-group">
                <label className="u-flex u-items-center u-gap-2 u-cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={formData.is_active}
                    onChange={e => setFormData({...formData, is_active: e.target.checked})}
                    className="u-rounded u-border-slate-700 u-bg-slate-800 u-text-cyan-500"
                  />
                  <span className="u-text-slate-300">Rule is Active</span>
                </label>
              </div>

              <div className="u-flex u-justify-end u-gap-4 u-pt-4 u-border-t u-border-slate-700/50">
                <PremiumButton variant="outline" type="button" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </PremiumButton>
                <PremiumButton variant="primary" type="submit">
                  Save Rule
                </PremiumButton>
              </div>
            </form>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
