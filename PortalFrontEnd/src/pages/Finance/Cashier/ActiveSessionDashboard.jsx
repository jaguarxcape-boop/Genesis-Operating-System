import React, { useEffect } from 'react';
import useCashierStore from '../../../store/cashierStore';
import { useNavigate } from 'react-router-dom';
import { Wallet, Coins, RefreshCw, LogOut, ArrowRight, Activity, DollarSign } from 'lucide-react';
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
        <div className="cashier-container">
            <div className="cashier-action-bar u-mb-8">
                <div>
                    <h2 className="u-text-2xl u-font-bold u-text-white u-flex u-items-center u-gap-3">
                        <Activity className="u-text-cyan-400" />
                        Cashier Session: {activeSession.session_number}
                    </h2>
                    <div className="u-flex u-items-center u-gap-4 u-mt-2">
                        <span className="cashier-status-badge OPEN">
                            <span className="u-w-2 u-h-2 u-rounded-full u-bg-green-500 u-animate-pulse"></span>
                            ACTIVE
                        </span>
                        <span className="u-text-slate-400 u-text-sm">
                            Opened: {new Date(activeSession.opened_at).toLocaleTimeString()}
                        </span>
                    </div>
                </div>

                <div className="u-flex u-gap-3">
                    <button 
                        className="genesis-btn genesis-btn-secondary" 
                        onClick={handleRefresh}
                        disabled={isLoading}
                    >
                        <RefreshCw size={16} className={isLoading ? "u-animate-spin" : ""} />
                        Refresh
                    </button>
                    <button 
                        className="genesis-btn genesis-btn-danger"
                        onClick={onNavigateToClose}
                    >
                        <LogOut size={16} />
                        Close Session
                    </button>
                </div>
            </div>

            <div className="cashier-dashboard-grid">
                <div className="cashier-metric-card">
                    <div className="cashier-metric-label">Opening Float</div>
                    <div className="cashier-metric-value">
                        <Coins size={24} className="u-text-slate-500" />
                        GH₵ {parseFloat(activeSession.opening_float).toFixed(2)}
                    </div>
                </div>

                <div className="cashier-metric-card">
                    <div className="cashier-metric-label">Total Cash Collected</div>
                    <div className="cashier-metric-value highlight">
                        <Wallet size={24} className="u-text-cyan-500" />
                        GH₵ {parseFloat(summary.total_cash_collected || 0).toFixed(2)}
                    </div>
                </div>

                <div className="cashier-metric-card" style={{ borderColor: 'var(--accent-cyan)' }}>
                    <div className="cashier-metric-label">Expected Cash in Drawer</div>
                    <div className="cashier-metric-value success">
                        <DollarSign size={24} className="u-text-green-500" />
                        GH₵ {parseFloat(expectedCash).toFixed(2)}
                    </div>
                </div>
            </div>

            <div className="genesis-card u-p-6">
                <h3 className="u-text-xl u-font-semibold u-text-white u-mb-4">Quick Actions</h3>
                <div className="u-grid u-grid-cols-1 md:u-grid-cols-2 u-gap-4">
                    <button 
                        className="genesis-btn genesis-btn-primary u-justify-between u-py-4"
                        onClick={() => navigate('/admin/finance/collections')}
                    >
                        <span className="u-flex u-items-center u-gap-2">
                            <DollarSign size={20} />
                            Record New Payment
                        </span>
                        <ArrowRight size={20} />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ActiveSessionDashboard;
