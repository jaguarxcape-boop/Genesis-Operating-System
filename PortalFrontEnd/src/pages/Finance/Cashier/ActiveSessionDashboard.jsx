import React, { useEffect } from 'react';
import useCashierStore from '../../../store/cashierStore';
import { useNavigate } from 'react-router-dom';
import { PATHS } from '../../../routes/paths';
import { Wallet, Coins, RefreshCw, LogOut, ArrowUpRight, Activity, DollarSign } from 'lucide-react';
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

    return (
        <div className="animate-fade-in" style={{ padding: '32px' }}>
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
