import React, { useEffect, useState } from 'react';
import useCashierStore from '../../../store/cashierStore';
import { ArrowLeft, User, Calendar, Coins, CheckCircle, ShieldAlert, Check, Activity } from 'lucide-react';
import { API_BASE_URL } from '../../../api/config';
import './CashierStyles.css';

const SessionDetail = ({ session, onNavigateBack }) => {
    const { fetchSessionSummary } = useCashierStore();
    const [details, setDetails] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const loadSummary = async () => {
            setIsLoading(true);
            try {
                // Manually fetch and set local state to avoid mutating global activeSessionSummary
                const response = await fetch(`${API_BASE_URL}/finance/cashier-sessions/${session.id}/summary/`, {
                    headers: useCashierStore.getState().getHeaders()
                });
                
                if (response.ok) {
                    const data = await response.json();
                    setDetails(data);
                }
            } catch (err) {
                console.error("Failed to load session details", err);
            } finally {
                setIsLoading(false);
            }
        };

        if (session) {
            loadSummary();
        }
    }, [session]);

    if (!session) return null;

    return (
        <div style={{ padding: '32px' }} className="animate-fade-in">
            <div className="cashier-action-bar" style={{ marginBottom: '32px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <button 
                        className="cashier-icon-box"
                        style={{ width: '40px', height: '40px', background: 'rgba(255,255,255,0.05)', color: '#fff', border: 'none', cursor: 'pointer', borderRadius: '50%' }}
                        onClick={onNavigateBack}
                        title="Back to List"
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <div>
                        <h2 className="cashier-session-title" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            Session Details: {session.session_number}
                        </h2>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '8px' }}>
                            <span className={`cashier-status-badge ${session.status}`}>
                                {session.status === 'OPEN' && <div className="cashier-dot animate-pulse-dot"></div>}
                                {session.status}
                            </span>
                            <span style={{ color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.875rem' }}>
                                <Calendar size={14} /> 
                                {new Date(session.opened_at).toLocaleDateString()}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px', marginBottom: '32px' }}>
                <div className="cashier-card">
                    <h3 style={{ color: '#94a3b8', fontSize: '0.875rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px', margin: 0, paddingBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        <User size={16} /> Operator Info
                    </h3>
                    <div style={{ padding: '16px 0 0 0' }}>
                        <p style={{ fontSize: '1.125rem', fontWeight: 500, color: '#fff', margin: '0 0 16px 0' }}>{session.cashier_name || session.cashier || 'System User'}</p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.875rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#64748b' }}>Opened:</span>
                                <span style={{ color: '#cbd5e1' }}>{new Date(session.opened_at).toLocaleTimeString()}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#64748b' }}>Closed:</span>
                                <span style={{ color: '#cbd5e1' }}>{session.closed_at ? new Date(session.closed_at).toLocaleTimeString() : 'N/A'}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="cashier-card" style={{ gridColumn: 'span 2' }}>
                    <h3 style={{ color: '#94a3b8', fontSize: '0.875rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px', margin: 0, paddingBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        <Coins size={16} /> Financial Summary
                    </h3>
                    
                    {isLoading ? (
                        <div style={{ padding: '32px 0', display: 'flex', justifyContent: 'center' }}>
                            <div className="animate-spin" style={{ width: '24px', height: '24px', border: '2px solid rgba(6, 182, 212, 0.2)', borderTopColor: '#06b6d4', borderRadius: '50%', animation: 'spin 1s linear infinite' }}></div>
                        </div>
                    ) : details ? (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '24px', paddingTop: '16px' }}>
                            <div className="cashier-metric-card" style={{ background: 'rgba(255,255,255,0.02)', padding: '16px', borderRadius: '12px' }}>
                                <p style={{ color: '#94a3b8', fontSize: '0.875rem', margin: '0 0 8px 0' }}>Opening Float</p>
                                <p style={{ color: '#fff', fontSize: '1.25rem', fontWeight: 600, margin: 0 }}>GH₵ {parseFloat(details.opening_float).toFixed(2)}</p>
                            </div>
                            <div className="cashier-metric-card" style={{ background: 'rgba(255,255,255,0.02)', padding: '16px', borderRadius: '12px' }}>
                                <p style={{ color: '#94a3b8', fontSize: '0.875rem', margin: '0 0 8px 0' }}>Cash Collected</p>
                                <p style={{ color: '#fff', fontSize: '1.25rem', fontWeight: 600, margin: 0 }}>GH₵ {parseFloat(details.total_cash_collected).toFixed(2)}</p>
                            </div>
                            <div className="cashier-metric-card" style={{ background: 'rgba(255,255,255,0.02)', padding: '16px', borderRadius: '12px', border: '1px solid rgba(6, 182, 212, 0.2)' }}>
                                <p style={{ color: '#06b6d4', fontSize: '0.875rem', margin: '0 0 8px 0', fontWeight: 500 }}>Expected in Drawer</p>
                                <p style={{ color: '#fff', fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>GH₵ {parseFloat(details.expected_cash).toFixed(2)}</p>
                            </div>
                            {session.status !== 'OPEN' && (
                                <div className="cashier-metric-card" style={{ background: 'rgba(255,255,255,0.02)', padding: '16px', borderRadius: '12px' }}>
                                    <p style={{ color: '#94a3b8', fontSize: '0.875rem', margin: '0 0 8px 0' }}>Actual Cash Counted</p>
                                    <p style={{ color: '#fff', fontSize: '1.25rem', fontWeight: 600, margin: 0 }}>GH₵ {parseFloat(details.actual_cash || 0).toFixed(2)}</p>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div style={{ padding: '32px 0', textAlign: 'center', color: '#64748b' }}>
                            Could not load details.
                        </div>
                    )}
                </div>
            </div>

            {session.status !== 'OPEN' && details && (
                <div className="cashier-card">
                    <h3 style={{ color: '#94a3b8', fontSize: '0.875rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px', margin: 0, paddingBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        <Activity size={16} /> Reconciliation Status
                    </h3>
                    
                    <div style={{ display: 'flex', alignItems: 'center', gap: '24px', paddingTop: '16px' }}>
                        {parseFloat(details.cash_variance) === 0 ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '16px', background: 'rgba(34, 197, 94, 0.1)', border: '1px solid rgba(34, 197, 94, 0.2)', borderRadius: '12px', flex: 1 }}>
                                <div style={{ color: '#22c55e' }}>
                                    <CheckCircle size={32} />
                                </div>
                                <div>
                                    <h4 style={{ color: '#22c55e', margin: '0 0 4px 0', fontSize: '1.125rem' }}>Perfectly Balanced</h4>
                                    <p style={{ color: '#94a3b8', margin: 0, fontSize: '0.875rem' }}>The actual cash matched the expected cash exactly.</p>
                                </div>
                            </div>
                        ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '16px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '12px', flex: 1 }}>
                                <div style={{ color: '#ef4444' }}>
                                    <ShieldAlert size={32} />
                                </div>
                                <div>
                                    <h4 style={{ color: '#ef4444', margin: '0 0 4px 0', fontSize: '1.125rem' }}>Discrepancy Noted</h4>
                                    <p style={{ color: '#94a3b8', margin: 0, fontSize: '0.875rem' }}>
                                        Variance of <strong style={{ color: '#fff' }}>GH₵ {parseFloat(details.cash_variance).toFixed(2)}</strong> from expected cash.
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default SessionDetail;
