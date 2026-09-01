import React, { useEffect } from 'react';
import useCashierStore from '../../../store/cashierStore';
import { useNavigate } from 'react-router-dom';
import { PATHS } from '../../../routes/paths';
import { Wallet, Coins, RefreshCw, LogOut, ArrowUpRight, Activity, DollarSign, Smartphone, Landmark, Globe, Hash, AlertTriangle } from 'lucide-react';
import './CashierStyles.css';

const ActiveSessionDashboard = ({ onNavigateToClose }) => {
    const navigate = useNavigate();
    const { activeSession, sessionSummary, fetchSessionSummary, isLoading } = useCashierStore();

    useEffect(() => {
        if (activeSession && !sessionSummary) {
            fetchSessionSummary(activeSession.id);
        }
    }, [activeSession, sessionSummary, fetchSessionSummary]);

    const handleRefresh = () => {
        if (activeSession) {
            fetchSessionSummary(activeSession.id);
        }
    };

    if (!activeSession) return null;

    const summary = sessionSummary || {};
    const expectedCash = summary.expected_cash || activeSession.opening_float;

    // Stale session detection: warn if open for more than 12 hours
    const sessionAgeMs = Date.now() - new Date(activeSession.opened_at).getTime();
    const isStaleSession = sessionAgeMs > 12 * 60 * 60 * 1000;
    const sessionAgeHours = Math.floor(sessionAgeMs / (1000 * 60 * 60));

    return (
        <div className="animate-fade-in" style={{ padding: '32px' }}>
            {isStaleSession && (
                <div className="cashier-alert-error animate-fade-in" style={{ marginBottom: '24px', background: 'rgba(245, 158, 11, 0.1)', borderColor: 'rgba(245, 158, 11, 0.3)', color: '#f59e0b' }}>
                    <AlertTriangle size={20} style={{ flexShrink: 0 }} />
                    <span>
                        <strong>Stale Session Warning:</strong> This session has been open for {sessionAgeHours} hours. 
                        Consider closing and reconciling to avoid discrepancies.
                    </span>
                </div>
            )}

            <div className="cashier-action-bar">
                <div className="cashier-session-info">
                    <div className="cashier-icon-box icon-box-primary">
                        <Activity size={24} />
                    </div>
                    <div>
                        <h2 className="cashier-session-title">
                            Session {activeSession.session_number}
                        </h2>
                        <div className="cashier-session-meta">
                            <span className="cashier-status-badge OPEN">
                                <div className="cashier-dot animate-pulse-dot"></div>
                                ACTIVE
                            </span>
                            <span className="cashier-session-time">
                                Opened: {new Date(activeSession.opened_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="cashier-action-buttons">
                    <button 
                        className="cashier-btn-secondary" 
                        onClick={handleRefresh}
                        disabled={isLoading}
                    >
                        <RefreshCw size={16} className={isLoading ? "animate-spin" : ""} style={{ animation: isLoading ? 'spin 1s linear infinite' : 'none' }} />
                        Refresh
                    </button>
                    <button 
                        className="cashier-btn-danger"
                        style={{ padding: '8px 16px', width: 'auto', borderRadius: '8px' }}
                        onClick={onNavigateToClose}
                    >
                        <LogOut size={16} />
                        Close Session
                    </button>
                </div>
            </div>

            <div className="cashier-dashboard-grid">
                {/* Opening Float */}
                <div className="cashier-metric-card glow-slate">
                    <div className="cashier-metric-header">
                        <div className="cashier-icon-box icon-box-slate">
                            <Coins size={24} />
                        </div>
                    </div>
                    <div className="cashier-metric-label">Opening Float</div>
                    <div className="cashier-metric-value">
                        <span className="cashier-currency-sm">GH₵</span>
                        {parseFloat(activeSession.opening_float).toFixed(2)}
                    </div>
                </div>

                {/* Total Cash Collected */}
                <div className="cashier-metric-card glow-primary" style={{ borderColor: 'rgba(6, 182, 212, 0.2)' }}>
                    <div className="cashier-metric-header">
                        <div className="cashier-icon-box icon-box-primary">
                            <Wallet size={24} />
                        </div>
                    </div>
                    <div className="cashier-metric-label" style={{ color: '#06b6d4' }}>Total Cash Collected</div>
                    <div className="cashier-metric-value highlight">
                        <span className="cashier-currency-sm">GH₵</span>
                        {parseFloat(summary.total_cash_collected || 0).toFixed(2)}
                    </div>
                </div>

                {/* Expected Cash in Drawer */}
                <div className="cashier-metric-card glow-success" style={{ borderColor: 'rgba(16, 185, 129, 0.2)' }}>
                    <div className="cashier-metric-header">
                        <div className="cashier-icon-box icon-box-success">
                            <DollarSign size={24} />
                        </div>
                    </div>
                    <div className="cashier-metric-label" style={{ color: '#10b981' }}>Expected Cash in Drawer</div>
                    <div className="cashier-metric-value success">
                        <span className="cashier-currency-sm">GH₵</span>
                        {parseFloat(expectedCash).toFixed(2)}
                    </div>
                </div>

                {/* MoMo Collected */}
                <div className="cashier-metric-card glow-slate" style={{ borderColor: 'rgba(251, 191, 36, 0.2)' }}>
                    <div className="cashier-metric-header">
                        <div className="cashier-icon-box" style={{ background: 'rgba(251, 191, 36, 0.1)', color: '#fbbf24' }}>
                            <Smartphone size={24} />
                        </div>
                    </div>
                    <div className="cashier-metric-label" style={{ color: '#fbbf24' }}>Mobile Money</div>
                    <div className="cashier-metric-value" style={{ color: '#fbbf24' }}>
                        <span className="cashier-currency-sm">GH₵</span>
                        {parseFloat(summary.total_momo_collected || 0).toFixed(2)}
                    </div>
                </div>

                {/* Bank Collected */}
                <div className="cashier-metric-card glow-slate" style={{ borderColor: 'rgba(139, 92, 246, 0.2)' }}>
                    <div className="cashier-metric-header">
                        <div className="cashier-icon-box" style={{ background: 'rgba(139, 92, 246, 0.1)', color: '#8b5cf6' }}>
                            <Landmark size={24} />
                        </div>
                    </div>
                    <div className="cashier-metric-label" style={{ color: '#8b5cf6' }}>Bank / Cheque</div>
                    <div className="cashier-metric-value" style={{ color: '#8b5cf6' }}>
                        <span className="cashier-currency-sm">GH₵</span>
                        {parseFloat(summary.total_bank_collected || 0).toFixed(2)}
                    </div>
                </div>

                {/* Transaction Count */}
                <div className="cashier-metric-card glow-slate" style={{ borderColor: 'rgba(244, 114, 182, 0.2)' }}>
                    <div className="cashier-metric-header">
                        <div className="cashier-icon-box" style={{ background: 'rgba(244, 114, 182, 0.1)', color: '#f472b6' }}>
                            <Hash size={24} />
                        </div>
                    </div>
                    <div className="cashier-metric-label" style={{ color: '#f472b6' }}>Transactions</div>
                    <div className="cashier-metric-value" style={{ color: '#f472b6' }}>
                        {summary.total_transactions || 0}
                    </div>
                </div>
            </div>

            <div className="cashier-card">
                <h3 className="cashier-section-title">Quick Actions</h3>
                <p className="cashier-section-subtitle">Manage transactions for the current session.</p>
                
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
                    <button 
                        className="cashier-quick-action"
                        onClick={() => navigate(PATHS.ADMIN.FINANCE_PAYMENTS || '/admin/finance/payments')}
                    >
                        <div className="cashier-quick-action-content">
                            <div className="cashier-icon-box icon-box-primary">
                                <DollarSign size={24} />
                            </div>
                            <div>
                                <div className="cashier-quick-action-title">Record New Payment</div>
                                <div className="cashier-quick-action-desc">Process student charges and fees</div>
                            </div>
                        </div>
                        <div className="cashier-quick-action-arrow">
                            <ArrowUpRight size={20} />
                        </div>
                    </button>
                </div>
            </div>
            <style>{`
                @keyframes spin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }
            `}</style>
        </div>
    );
};

export default ActiveSessionDashboard;
