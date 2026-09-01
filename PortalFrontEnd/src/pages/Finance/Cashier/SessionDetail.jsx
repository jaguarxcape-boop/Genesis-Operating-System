import React, { useEffect, useState } from 'react';
import useCashierStore from '../../../store/cashierStore';
import { ArrowLeft, User, Calendar, Coins, CheckCircle, ShieldAlert, Activity, DollarSign, Smartphone, Landmark, Lock, Globe } from 'lucide-react';
import { API_BASE_URL } from '../../../api/config';
import './CashierStyles.css';

/** Helper: parse a reconciled_modes mode entry safely.
 *  Falls back to flat variance fields for legacy sessions (closed before reconciled_modes existed). */
function parseMode(modes, modeKey, fallbackExpected, fallbackActual, fallbackVariance) {
    const m = (modes && modes[modeKey]) || {};
    const expected = parseFloat(m.expected || fallbackExpected || '0');
    const actual = parseFloat(m.actual || fallbackActual || '0');
    const variance = parseFloat(m.variance || fallbackVariance || '0');
    return {
        expected,
        actual,
        variance,
        balanced: m.balanced === true ? true : (fallbackVariance != null ? parseFloat(fallbackVariance) === 0 : false),
        tolerance: parseFloat(m.tolerance || '0'),
    };
}

const MODE_META = {
    cash:   { label: 'Cash',       icon: DollarSign,   color: '#22c55e', bg: 'rgba(34, 197, 94, 0.1)' },
    momo:   { label: 'Mobile Money', icon: Smartphone, color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.1)' },
    bank:   { label: 'Bank / Cheque', icon: Landmark,   color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.1)' },
};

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

            {session.status !== 'OPEN' && details && (() => {
                    const modes = details.reconciled_modes || null;
                    // Flat-field fallbacks for legacy sessions (closed before reconciled_modes existed).
                    const cashExpected = parseFloat(details.expected_cash || '0');
                    const cashActual = parseFloat(details.actual_cash || '0');
                    const cashVar = details.cash_variance != null ? parseFloat(details.cash_variance) : null;

                    const momoExpected = parseFloat(details.total_momo_collected || '0');
                    const momoActual = parseFloat(details.actual_momo || '0');
                    const momoVar = details.momo_variance != null ? parseFloat(details.momo_variance) : null;

                    const bankExpected = parseFloat(details.total_bank_collected || '0');
                    const bankActual = parseFloat(details.actual_bank || '0');
                    const bankVar = details.bank_variance != null ? parseFloat(details.bank_variance) : null;

                    const cashMode = parseMode(modes, 'cash', cashExpected, cashActual, cashVar);
                    const momoMode = parseMode(modes, 'momo', momoExpected, momoActual, momoVar);
                    const bankMode = parseMode(modes, 'bank', bankExpected, bankActual, bankVar);
                    // ONLINE is display-only — surfaced only when reconciled_modes is present.
                    const onlineTotal = modes?.online?.total || details.total_online_collected || '0.00';
                    const allBalanced = cashMode.balanced && momoMode.balanced && bankMode.balanced;
                    
                    const isReviewed = session.status === 'REVIEWED';
                    const isBalanced = session.status === 'BALANCED';
                    
                    return (
                <div className="cashier-card">
                    <h3 style={{ color: '#94a3b8', fontSize: '0.875rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px', margin: 0, paddingBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        <Activity size={16} /> Reconciliation
                    </h3>
                    
                    {/* Overall status banner */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '16px', marginBottom: '24px',
                        background: isBalanced ? 'rgba(34, 197, 94, 0.1)' : isReviewed ? 'rgba(59, 130, 246, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                        border: `1px solid ${isBalanced ? 'rgba(34, 197, 94, 0.2)' : isReviewed ? 'rgba(59, 130, 246, 0.2)' : 'rgba(239, 68, 68, 0.2)'}`,
                        borderRadius: '12px' }}>
                        {isBalanced
                            ? <CheckCircle size={32} style={{ color: '#22c55e', flexShrink: 0 }} />
                            : isReviewed
                            ? <CheckCircle size={32} style={{ color: '#3b82f6', flexShrink: 0 }} />
                            : <ShieldAlert size={32} style={{ color: '#ef4444', flexShrink: 0 }} />
                        }
                        <div>
                            <h4 style={{ color: isBalanced ? '#22c55e' : isReviewed ? '#3b82f6' : '#ef4444', margin: '0 0 4px 0', fontSize: '1.125rem' }}>
                                {isBalanced ? 'Balanced' : isReviewed ? 'Reviewed & Resolved' : 'Discrepancy Noted'}
                            </h4>
                            <p style={{ color: '#94a3b8', margin: 0, fontSize: '0.875rem' }}>
                                {isBalanced ? 'All collection modes reconciled within tolerance.' :
                                 isReviewed ? `Resolved by supervisor. ${session.review_notes ? `— "${session.review_notes}"` : ''}` :
                                 'One or more modes are out of tolerance. Review required.'}
                            </p>
                        </div>
                    </div>
                        {/* Three-mode detail cards */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                        {['cash', 'momo', 'bank'].map(modeKey => {
                            const mode = modeKey === 'cash' ? cashMode : modeKey === 'momo' ? momoMode : bankMode;
                            const meta = MODE_META[modeKey];
                            const Icon = meta.icon;
                            const isCash = modeKey === 'cash';
                            return (
                                <div key={modeKey} style={{
                                    background: 'rgba(255,255,255,0.02)',
                                    border: `1px solid ${mode.balanced ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.2)'}`,
                                    borderRadius: '12px',
                                    padding: '16px',
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                                        <Icon size={16} style={{ color: meta.color }} />
                                        <span style={{ color: '#cbd5e1', fontSize: '0.8125rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{meta.label}</span>
                                        {isCash && <Lock size={12} style={{ color: '#64748b' }} title="Exact count required" />}
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem' }}>
                                            <span style={{ color: '#64748b' }}>Expected</span>
                                            <span style={{ color: '#e2e8f0' }}>GH₵ {mode.expected.toFixed(2)}</span>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem' }}>
                                            <span style={{ color: '#64748b' }}>Actual</span>
                                            <span style={{ color: '#e2e8f0' }}>GH₵ {mode.actual.toFixed(2)}</span>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem', paddingTop: '4px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                                            <span style={{ color: '#64748b' }}>Variance</span>
                                            <span style={{ color: mode.balanced ? '#22c55e' : '#ef4444', fontWeight: 600 }}>
                                                {mode.variance > 0 ? '+' : ''}{mode.variance.toFixed(2)}
                                                {mode.balanced ? ' ✅' : ' ⚠️'}
                                            </span>
                                        </div>
                                        <div style={{ fontSize: '0.6875rem', color: '#64748b', textAlign: 'right' }}>
                                            {isCash ? 'Exact count required' : `Tolerance: ±${mode.tolerance.toFixed(2)}`}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                        {/* Online — display-only bucket, never affects reconciliation */}
                        {parseFloat(onlineTotal) > 0 && (
                            <div style={{
                                background: 'rgba(255,255,255,0.02)',
                                border: '1px solid rgba(255,255,255,0.08)',
                                borderRadius: '12px',
                                padding: '16px',
                                opacity: 0.7,
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                                    <Globe size={16} style={{ color: '#94a3b8' }} />
                                    <span style={{ color: '#64748b', fontSize: '0.8125rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Online</span>
                                    <span style={{ fontSize: '0.625rem', color: '#475569', background: 'rgba(148,163,184,0.08)', padding: '1px 6px', borderRadius: '4px', marginLeft: 'auto' }}>Display Only</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem' }}>
                                    <span style={{ color: '#64748b' }}>Total</span>
                                    <span style={{ color: '#e2e8f0' }}>GH₵ {parseFloat(onlineTotal).toFixed(2)}</span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
                    );
                })()}
        </div>
    );
};

export default SessionDetail;
