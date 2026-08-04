import React, { useEffect, useState, useCallback } from 'react';
import { 
  Calendar, Plus, AlertCircle, RefreshCw, CheckCircle, XCircle, FileText, Lock
} from 'lucide-react';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { useTitle } from '../../../../hooks/useTitle';
import { apiGet, apiPost } from '../../../../api/auth/client';
import '../../AdminCommon.css';

export default function FiscalCalendarList() {
  useTitle('Fiscal Calendar');

  const [fiscalYears, setFiscalYears] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    start_date: '',
    end_date: ''
  });

  const fetchYears = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGet('/finance/fiscal-years/');
      setFiscalYears(res?.results || res || []);
    } catch (err) {
      setError(err.message || 'Failed to fetch fiscal years.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchYears();
  }, [fetchYears]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await apiPost('/finance/fiscal-years/', formData);
      setIsModalOpen(false);
      fetchYears();
    } catch (err) {
      alert(err.message || 'Error creating fiscal year.');
    }
  };

  const handleClose = async (year) => {
    if (!window.confirm(`Are you sure you want to close ${year.name}? All periods must be closed first.`)) return;
    
    const reason = window.prompt("Reason for closing fiscal year:");
    if (reason === null) return;
    
    try {
      await apiPost(`/finance/fiscal-years/${year.id}/close/`, { reason });
      fetchYears();
    } catch (err) {
      alert(err.message || 'Failed to close fiscal year.');
    }
  };

  const getStatusBadge = (status) => {
    switch(status) {
      case 'OPEN':
        return <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-green-500/10 u-text-green-400 u-text-xs"><CheckCircle size={12} /> Open</span>;
      case 'CLOSED':
        return <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-red-500/10 u-text-red-400 u-text-xs"><Lock size={12} /> Closed</span>;
      case 'ARCHIVED':
        return <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-slate-500/10 u-text-slate-400 u-text-xs"><FileText size={12} /> Archived</span>;
      default:
        return <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-yellow-500/10 u-text-yellow-400 u-text-xs"><RefreshCw size={12} /> {status}</span>;
    }
  };

  return (
    <div className="container-premium">
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Fiscal Calendar</h1>
          <p className="admin-subtitle">Manage Financial Years and track Accounting Periods.</p>
        </div>
        <div className="admin-header-actions">
          <PremiumButton variant="outline" onClick={fetchYears} icon={RefreshCw}>Refresh</PremiumButton>
          <PremiumButton variant="primary" onClick={() => {
            setFormData({ name: '', start_date: '', end_date: '' });
            setIsModalOpen(true);
          }} icon={Plus}>New Fiscal Year</PremiumButton>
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
          gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr',
          padding: '1rem',
          background: 'rgba(15, 23, 42, 0.6)'
        }}>
          <div>Fiscal Year</div>
          <div>Start Date</div>
          <div>End Date</div>
          <div className="u-text-center">Status</div>
          <div className="u-text-right">Actions</div>
        </div>

        {loading ? (
          <div className="u-p-12 u-text-center u-text-slate-400">Loading fiscal calendar...</div>
        ) : fiscalYears.length === 0 ? (
          <div className="u-p-12 u-text-center u-text-slate-400">
            <Calendar className="u-mx-auto u-mb-4 u-opacity-50" size={48} />
            <p>No fiscal years found.</p>
          </div>
        ) : (
          <div className="u-flex u-flex-col">
            {fiscalYears.map(year => (
              <div 
                key={year.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr',
                  alignItems: 'center',
                  padding: '1rem',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                }}
                className="hover:bg-slate-800/50"
              >
                <div>
                  <div className="u-font-medium u-text-white">{year.name}</div>
                </div>
                <div className="u-text-slate-300">{year.start_date}</div>
                <div className="u-text-slate-300">{year.end_date}</div>
                <div className="u-text-center">
                  {getStatusBadge(year.status)}
                </div>
                <div className="u-flex u-justify-end u-gap-2">
                  {year.status === 'OPEN' && (
                    <PremiumButton variant="outline" onClick={() => handleClose(year)} icon={Lock}>
                      Close Year
                    </PremiumButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      {/* Modal */}
      {isModalOpen && (
        <div className="u-fixed u-inset-0 u-z-50 u-flex u-items-center u-justify-center u-bg-black/80 u-backdrop-blur-sm p-4">
          <GlassCard className="u-w-full u-max-w-md u-p-6">
            <h2 className="u-text-xl u-font-semibold u-text-white u-mb-6">
              Create Fiscal Year
            </h2>
            <form onSubmit={handleSave} className="u-space-y-4">
              <div className="form-group">
                <label className="genesis-label">Fiscal Year Name</label>
                <input 
                  type="text" 
                  className="genesis-input" 
                  value={formData.name}
                  onChange={e => setFormData({...formData, name: e.target.value})}
                  placeholder="e.g. FY 2026"
                  required 
                />
              </div>

              <div className="form-group">
                <label className="genesis-label">Start Date</label>
                <input 
                  type="date" 
                  className="genesis-input" 
                  value={formData.start_date}
                  onChange={e => setFormData({...formData, start_date: e.target.value})}
                  required 
                />
              </div>
              
              <div className="form-group">
                <label className="genesis-label">End Date</label>
                <input 
                  type="date" 
                  className="genesis-input" 
                  value={formData.end_date}
                  onChange={e => setFormData({...formData, end_date: e.target.value})}
                  required 
                />
              </div>

              <div className="u-flex u-justify-end u-gap-4 u-pt-4 u-border-t u-border-slate-700/50">
                <PremiumButton variant="outline" type="button" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </PremiumButton>
                <PremiumButton variant="primary" type="submit">
                  Save
                </PremiumButton>
              </div>
            </form>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
