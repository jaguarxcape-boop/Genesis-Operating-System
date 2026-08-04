import React, { useEffect, useState, useCallback } from 'react';
import { 
  History, AlertCircle, RefreshCw, CheckCircle, XCircle, FileText
} from 'lucide-react';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { useTitle } from '../../../../hooks/useTitle';
import { apiGet, apiPost } from '../../../../api/auth/client';
import '../../AdminCommon.css';

export default function FinancialEventsList() {
  useTitle('Financial Events');

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  const [retrying, setRetrying] = useState(null); // id of event being retried

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGet('/finance/financial-events/');
      setEvents(res?.results || res || []);
    } catch (err) {
      setError(err.message || 'Failed to fetch financial events.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const handleRetry = async (eventId) => {
    setRetrying(eventId);
    try {
      await apiPost(`/finance/financial-events/${eventId}/retry/`);
      fetchEvents();
    } catch (err) {
      alert(err.message || 'Retry failed.');
    } finally {
      setRetrying(null);
    }
  };

  const getStatusBadge = (status) => {
    switch(status) {
      case 'POSTED':
        return <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-green-500/10 u-text-green-400 u-text-xs"><CheckCircle size={12} /> Posted</span>;
      case 'FAILED':
        return <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-red-500/10 u-text-red-400 u-text-xs"><XCircle size={12} /> Failed</span>;
      case 'IGNORED':
        return <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-slate-500/10 u-text-slate-400 u-text-xs"><FileText size={12} /> Ignored</span>;
      default:
        return <span className="u-inline-flex u-items-center u-gap-1 u-px-2 u-py-1 u-rounded-full u-bg-yellow-500/10 u-text-yellow-400 u-text-xs"><RefreshCw size={12} /> Pending</span>;
    }
  };

  return (
    <div className="container-premium">
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Financial Events Audit</h1>
          <p className="admin-subtitle">Immutable log of operational events and their corresponding accounting treatments.</p>
        </div>
        <div className="admin-header-actions">
          <PremiumButton variant="outline" onClick={fetchEvents} icon={RefreshCw}>Refresh</PremiumButton>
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
          gridTemplateColumns: '1.5fr 2fr 2fr 1fr 1fr 1fr',
          padding: '1rem',
          background: 'rgba(15, 23, 42, 0.6)'
        }}>
          <div>Timestamp & Type</div>
          <div>Payload Summary</div>
          <div>Journal Ref / Error</div>
          <div className="u-text-center">Status</div>
          <div className="u-text-right">Actions</div>
        </div>

        {loading ? (
          <div className="u-p-12 u-text-center u-text-slate-400">Loading events...</div>
        ) : events.length === 0 ? (
          <div className="u-p-12 u-text-center u-text-slate-400">
            <History className="u-mx-auto u-mb-4 u-opacity-50" size={48} />
            <p>No financial events recorded yet.</p>
          </div>
        ) : (
          <div className="u-flex u-flex-col">
            {events.map(event => (
              <div 
                key={event.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1.5fr 2fr 2fr 1fr 1fr',
                  alignItems: 'center',
                  padding: '1rem',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                }}
                className={`hover:bg-slate-800/50 ${event.status === 'FAILED' ? 'u-bg-red-500/5' : ''}`}
              >
                <div>
                  <div className="u-text-xs u-text-slate-400">{new Date(event.created_at).toLocaleString()}</div>
                  <div className="u-font-medium u-text-white u-mt-1">{event.event_type}</div>
                  <div className="u-text-xs u-text-cyan-500">{event.source_reference}</div>
                </div>
                
                <div className="u-text-xs u-font-mono u-text-slate-300 u-bg-slate-900/50 u-p-2 u-rounded u-break-words u-max-h-24 u-overflow-y-auto">
                  {JSON.stringify(event.payload, null, 2)}
                </div>

                <div className="u-px-4">
                  {event.journal_number ? (
                    <span className="u-text-sm u-text-cyan-400 u-font-mono">{event.journal_number}</span>
                  ) : event.error_message ? (
                    <span className="u-text-xs u-text-red-400">{event.error_message}</span>
                  ) : (
                    <span className="u-text-slate-500">-</span>
                  )}
                </div>

                <div className="u-text-center">
                  {getStatusBadge(event.status)}
                </div>

                <div className="u-flex u-justify-end">
                  {event.status === 'FAILED' && (
                    <PremiumButton 
                      variant="outline" 
                      onClick={() => handleRetry(event.id)} 
                      loading={retrying === event.id}
                      icon={RefreshCw}
                    >
                      Retry
                    </PremiumButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
