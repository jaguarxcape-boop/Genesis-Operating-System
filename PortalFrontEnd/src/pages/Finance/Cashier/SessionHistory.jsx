import React, { useEffect, useState } from 'react';
import useCashierStore from '../../../store/cashierStore';
import { History, Eye, Search, Filter, RefreshCw } from 'lucide-react';
import SessionDetail from './SessionDetail';
import './CashierStyles.css';

const SessionHistory = () => {
    const { fetchSessionHistory, sessionHistory, isLoading } = useCashierStore();
    const [selectedSession, setSelectedSession] = useState(null);

    useEffect(() => {
        fetchSessionHistory();
    }, []);

    if (selectedSession) {
        return <SessionDetail session={selectedSession} onNavigateBack={() => setSelectedSession(null)} />;
    }

    return (
        <div style={{ padding: '32px' }} className="animate-fade-in">
            <div className="cashier-action-bar" style={{ marginBottom: '32px' }}>
                <div className="cashier-session-info">
                    <div className="cashier-icon-box icon-box-primary">
                        <History size={24} />
                    </div>
                    <div>
                        <h2 className="cashier-session-title">
                            Cashier Session History
                        </h2>
                        <p className="cashier-session-time">View and audit all historical cashier sessions.</p>
                    </div>
                </div>
                
                <div className="cashier-action-buttons">
                    <button className="cashier-btn-secondary" style={{ background: 'transparent', borderColor: 'transparent' }}>
                        <Filter size={16} /> Filter
                    </button>
                    <button className="cashier-btn-secondary" onClick={() => fetchSessionHistory()}>
                        <RefreshCw size={16} className={isLoading ? "animate-spin" : ""} style={{ animation: isLoading ? 'spin 1s linear infinite' : 'none' }} /> 
                        Refresh
                    </button>
                </div>
            </div>

            <div className="cashier-card">
                {isLoading ? (
                    <div className="cashier-centered" style={{ padding: '48px 0' }}>
                        <div className="animate-spin" style={{ width: '32px', height: '32px', border: '2px solid rgba(6, 182, 212, 0.2)', borderTopColor: '#06b6d4', borderRadius: '50%', animation: 'spin 1s linear infinite' }}></div>
                    </div>
                ) : sessionHistory.length === 0 ? (
                    <div style={{ padding: '64px 0', textAlign: 'center', color: '#94a3b8' }}>
                        <History size={48} style={{ margin: '0 auto 16px auto', opacity: 0.5 }} />
                        <p style={{ margin: 0, fontSize: '1rem' }}>No historical sessions found.</p>
                    </div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="genesis-table" style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                                    <th style={{ padding: '16px', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Session ID</th>
                                    <th style={{ padding: '16px', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Cashier</th>
                                    <th style={{ padding: '16px', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Opened At</th>
                                    <th style={{ padding: '16px', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Closed At</th>
                                    <th style={{ padding: '16px', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Status</th>
                                    <th style={{ padding: '16px', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sessionHistory.map(session => (
                                    <tr key={session.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                                        <td style={{ padding: '16px', color: '#fff', fontFamily: 'monospace' }}>{session.session_number}</td>
                                        <td style={{ padding: '16px', color: '#cbd5e1' }}>{session.cashier_name || 'System User'}</td>
                                        <td style={{ padding: '16px', color: '#94a3b8' }}>{new Date(session.opened_at).toLocaleString()}</td>
                                        <td style={{ padding: '16px', color: '#94a3b8' }}>{session.closed_at ? new Date(session.closed_at).toLocaleString() : '-'}</td>
                                        <td style={{ padding: '16px' }}>
                                            <span className={`cashier-status-badge ${session.status}`}>
                                                {session.status}
                                            </span>
                                        </td>
                                        <td style={{ padding: '16px' }}>
                                            <button 
                                                className="cashier-icon-box"
                                                style={{ width: '32px', height: '32px', background: 'rgba(255,255,255,0.1)', color: '#fff', border: 'none', cursor: 'pointer', borderRadius: '8px' }}
                                                onClick={() => setSelectedSession(session)}
                                                title="View Details"
                                            >
                                                <Eye size={16} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
            <style>{`
                @keyframes spin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }
                .genesis-table tbody tr:hover {
                    background: rgba(255, 255, 255, 0.02);
                }
            `}</style>
        </div>
    );
};

export default SessionHistory;
