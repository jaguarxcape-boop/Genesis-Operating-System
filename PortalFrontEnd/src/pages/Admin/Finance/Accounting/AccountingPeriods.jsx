import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { 
  Plus, Edit2, Trash2, CheckCircle2, Lock, Unlock,
  RefreshCw, AlertCircle, Calendar, ShieldAlert
} from 'lucide-react';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import PremiumModal from '../../../../components/Common/PremiumModal';
import { useTitle } from '../../../../hooks/useTitle';
import { apiGet, apiPost, apiPatch, apiDelete } from '../../../../api/auth/client';
import '../../AdminCommon.css';

const STATUS_OPTIONS = [
  { value: 'OPEN', label: 'Open' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'LOCKED', label: 'Locked' }
];

export default function AccountingPeriods() {
  useTitle('Accounting Periods');

  const [periods, setPeriods] = useState([]);
  const [fiscalYears, setFiscalYears] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingPeriod, setEditingPeriod] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    start_date: '',
    end_date: '',
    status: 'OPEN',
    fiscal_year: ''
  });

  const fetchPeriods = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [resPeriods, resYears] = await Promise.all([
        apiGet('/finance/accounting-periods/'),
        apiGet('/finance/fiscal-years/')
      ]);
      setPeriods(resPeriods?.results || (Array.isArray(resPeriods) ? resPeriods : []));
      setFiscalYears(resYears?.results || (Array.isArray(resYears) ? resYears : []));
    } catch (err) {
      console.error('Failed to fetch data:', err);
      setError(err.message || 'Failed to load accounting periods.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPeriods();
  }, [fetchPeriods]);

  const handleOpenModal = (period = null) => {
    setFormError(null);
    if (period) {
      setEditingPeriod(period);
      setFormData({
        name: period.name || '',
        start_date: period.start_date || '',
        end_date: period.end_date || '',
        status: period.status || 'OPEN',
        fiscal_year: period.fiscal_year || ''
      });
    } else {
      setEditingPeriod(null);
      setFormData({
        name: '',
        start_date: '',
        end_date: '',
        status: 'OPEN',
        fiscal_year: ''
      });
    }
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setEditingPeriod(null);
    setFormError(null);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      if (editingPeriod) {
        const { status, ...rest } = formData;
        
        await apiPatch(`/finance/accounting-periods/${editingPeriod.id}/`, rest);
      } else {
        await apiPost('/finance/accounting-periods/', formData);
      }
      handleCloseModal();
      fetchPeriods();
    } catch (err) {
      console.error('Form submission failed:', err);
      setFormError(err.message || 'Failed to save accounting period.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (period) => {
    if (period.status !== 'OPEN') {
      alert('You can only delete OPEN accounting periods.');
      return;
    }
    if (!window.confirm(`Are you sure you want to delete period ${period.name}?`)) {
      return;
    }
    try {
      await apiDelete(`/finance/accounting-periods/${period.id}/`);
      fetchPeriods();
    } catch (err) {
      console.error('Delete failed:', err);
      alert(err.message || 'Failed to delete period.');
    }
  };
  
  const handleStatusChange = async (period, newStatus) => {
    if (newStatus === period.status) return;

    if (!window.confirm(`Are you sure you want to change status to ${newStatus}?`)) return;

    let action = '';
    if (newStatus === 'CLOSED') action = 'close';
    if (newStatus === 'OPEN') action = 'reopen';
    if (newStatus === 'LOCKED') action = 'lock';

    const reason = window.prompt("Reason for this status change:");
    if (reason === null) return;

    try {
        await apiPost(`/finance/accounting-periods/${period.id}/${action}/`, { reason });
        fetchPeriods();
    } catch (err) {
        alert(err.message || 'Failed to change status.');
    }
  };

  return (
    <div className="container-premium">
      {/* Header */}
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Accounting Periods</h1>
          <p className="admin-subtitle">Manage financial reporting periods and ledger lock dates.</p>
        </div>
        <div className="admin-header-actions">
          <PremiumButton 
            variant="outline" 
            onClick={fetchPeriods} 
            icon={RefreshCw} 
            loading={loading}
          >
            Refresh
          </PremiumButton>
          <PremiumButton 
            variant="primary" 
            onClick={() => handleOpenModal()} 
            icon={Plus}
          >
            New Period
          </PremiumButton>
        </div>
      </div>

      {/* Main List */}
      <GlassCard className="u-overflow-hidden u-mt-6">
        <div className="genesis-table-header" style={{
          display: 'grid',
          gridTemplateColumns: '2fr 1.5fr 1.5fr 1fr 150px',
          padding: '1rem',
          background: 'rgba(15, 23, 42, 0.6)'
        }}>
          <div>Period Name</div>
          <div>Start Date</div>
          <div>End Date</div>
          <div>Status</div>
          <div className="u-text-right">Actions</div>
        </div>
        
        {loading && periods.length === 0 ? (
          <div className="u-p-12 u-text-center u-text-slate-400">
            <div className="u-animate-spin u-inline-block u-w-8 u-h-8 u-border-2 u-border-cyan-500 u-border-t-transparent u-rounded-full u-mb-4" />
            <p>Loading Accounting Periods...</p>
          </div>
        ) : error ? (
          <div className="u-p-8 u-text-center text-red-400 u-bg-red-500/10">
            <AlertCircle className="u-mx-auto u-mb-2" size={32} />
            <p>{error}</p>
          </div>
        ) : periods.length === 0 ? (
          <div className="u-p-12 u-text-center u-text-slate-400">
            <Calendar className="u-mx-auto u-mb-4 u-opacity-50" size={48} />
            <p className="u-text-lg">No accounting periods found.</p>
            <p className="u-text-sm u-opacity-70 u-mt-1">Create a period to start posting journals.</p>
          </div>
        ) : (
          <div className="u-flex u-flex-col">
            {periods.map(period => (
              <div 
                key={period.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '2fr 1.5fr 1.5fr 1fr 150px',
                  alignItems: 'center',
                  padding: '1rem',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                  transition: 'background 0.2s ease',
                }}
                className="hover:bg-slate-800/50"
              >
                <div className="u-font-medium u-text-white">{period.name}</div>
                <div className="u-text-slate-300">{period.start_date}</div>
                <div className="u-text-slate-300">{period.end_date}</div>
                <div>
                  {period.status === 'OPEN' && (
                    <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-emerald-500/10 u-text-emerald-400 u-text-xs u-font-medium">
                      <Unlock size={12} /> Open
                    </span>
                  )}
                  {period.status === 'CLOSED' && (
                    <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-amber-500/10 u-text-amber-400 u-text-xs u-font-medium">
                      <Lock size={12} /> Closed
                    </span>
                  )}
                  {period.status === 'LOCKED' && (
                    <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-red-500/10 u-text-red-400 u-text-xs u-font-medium">
                      <ShieldAlert size={12} /> Locked
                    </span>
                  )}
                </div>
                <div className="u-flex u-items-center u-justify-end u-gap-2">
                  <select 
                    className="genesis-select u-py-1 u-px-2 u-text-xs u-mr-2"
                    value={period.status}
                    onChange={(e) => handleStatusChange(period, e.target.value)}
                  >
                    {STATUS_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                  </select>

                  <button 
                    onClick={() => handleOpenModal(period)}
                    className="u-p-2 u-text-slate-400 hover:u-text-cyan-400 hover:u-bg-slate-800 u-rounded-md u-transition-colors"
                    title="Edit Period"
                  >
                    <Edit2 size={16} />
                  </button>
                  {period.status === 'OPEN' && (
                    <button 
                        onClick={() => handleDelete(period)}
                        className="u-p-2 u-text-slate-400 hover:u-text-red-400 hover:u-bg-slate-800 u-rounded-md u-transition-colors"
                        title="Delete Period"
                    >
                        <Trash2 size={16} />
                    </button>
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
        title={editingPeriod ? 'Edit Accounting Period' : 'New Accounting Period'}
        icon={editingPeriod ? Edit2 : Calendar}
        maxWidth="500px"
      >
        <form onSubmit={handleSubmit} className="u-flex u-flex-col u-gap-6">
          {formError && (
            <div className="u-p-3 u-bg-red-500/10 u-border u-border-red-500/30 u-rounded-lg u-text-red-400 u-text-sm u-flex u-items-center u-gap-2">
              <AlertCircle size={16} />
              {formError}
            </div>
          )}

          <div className="u-grid u-grid-cols-2 u-gap-4">
            <div className="form-group">
              <label className="genesis-label">Period Name <span className="u-text-red-400">*</span></label>
              <input 
                type="text" 
                name="name" 
                className="genesis-input" 
                value={formData.name} 
                onChange={handleChange} 
                required 
                placeholder="e.g. Q1 2026 or Term 1"
              />
            </div>

            <div className="form-group">
              <label className="genesis-label">Fiscal Year <span className="u-text-red-400">*</span></label>
              <select 
                name="fiscal_year" 
                className="genesis-select" 
                value={formData.fiscal_year} 
                onChange={handleChange} 
                required
              >
                <option value="">Select Fiscal Year</option>
                {fiscalYears.map(fy => (
                  <option key={fy.id} value={fy.id}>{fy.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="u-grid u-grid-cols-2 u-gap-4">
            <div className="form-group">
              <label className="genesis-label">Start Date <span className="u-text-red-400">*</span></label>
              <input 
                type="date" 
                name="start_date" 
                className="genesis-input" 
                value={formData.start_date} 
                onChange={handleChange} 
                required 
              />
            </div>
            
            <div className="form-group">
              <label className="genesis-label">End Date <span className="u-text-red-400">*</span></label>
              <input 
                type="date" 
                name="end_date" 
                className="genesis-input" 
                value={formData.end_date} 
                onChange={handleChange} 
                required 
              />
            </div>
          </div>

          <div className="u-flex u-justify-end u-gap-3 u-pt-4 u-border-t u-border-slate-700">
            <PremiumButton type="button" variant="ghost" onClick={handleCloseModal} disabled={submitting}>
              Cancel
            </PremiumButton>
            <PremiumButton type="submit" variant="primary" loading={submitting}>
              {editingPeriod ? 'Update Period' : 'Create Period'}
            </PremiumButton>
          </div>
        </form>
      </PremiumModal>
    </div>
  );
}
