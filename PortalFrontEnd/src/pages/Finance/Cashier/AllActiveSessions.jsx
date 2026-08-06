import React, { useEffect, useState } from 'react';
import useCashierStore from '../../../store/cashierStore';
import { Users, Eye, RefreshCw, LogOut } from 'lucide-react';
import SessionDetail from './SessionDetail';
import './CashierStyles.css';

const AllActiveSessions = ({ onNavigateToClose }) => {
    const { fetchAllActiveSessions, allActiveSessions, isLoading, activeSession } = useCashierStore();
    const [selectedSession, setSelectedSession] = useState(null);

    useEffect(() => {
        fetchAllActiveSessions();
    }, []);

    if (selectedSession) {
        return <SessionDetail session={selectedSession} onNavigateBack={() => setSelectedSession(null)} />;
    }

    return (
        <div style={{ padding: '32px' }} className="animate-fade-in">
            <div className="cashier-action-bar" style={{ marginBottom: '32px' }}>
                <div className="cashier-session-info">
                    <div className="cashier-icon-box icon-box-primary">
                        <Users size={24} />
                    </div>
                    <div>
                        <h2 className="cashier-session-title">
                            All Active Sessions
                        </h2>
                        <p className="cashier-session-time">View real-time active sessions for all cashiers.</p>
                    </div>
                </div>
                
                <div className="cashier-action-buttons">
                    <button className="cashier-btn-secondary" onClick={() => fetchAllActiveSessions()}>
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
                ) : allActiveSessions.length === 0 ? (
                    <div style={{ padding: '64px 0', textAlign: 'center', color: '#94a3b8' }}>
                        <Users size={48} style={{ margin: '0 auto 16px auto', opacity: 0.5 }} />
                        <p style={{ margin: 0, fontSize: '1rem' }}>No active cashier sessions right now.</p>
                    </div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="genesis-table" style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                                    <th style={{ padding: '16px', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Session ID</th>
                                    <th style={{ padding: '16px', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Cashier</th>
                                    <th style={{ padding: '16px', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Opened At</th>
                                    <th style={{ padding: '16px', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Opening Float</th>
                                    <th style={{ padding: '16px', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Status</th>
                                    <th style={{ padding: '16px', color: '#94a3b8', fontWeight: 600, fontSize: '0.875rem' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {allActiveSessions.map(session => (
                                    <tr key={session.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                                        <td style={{ padding: '16px', color: '#fff', fontFamily: 'monospace' }}>{session.session_number}</td>
                                        <td style={{ padding: '16px', color: '#cbd5e1' }}>{session.cashier || 'System User'}</td>
                                        <td style={{ padding: '16px', color: '#94a3b8' }}>{new Date(session.opened_at).toLocaleString()}</td>
                                        <td style={{ padding: '16px', color: '#fff', fontWeight: 500 }}>GH₵ {parseFloat(session.opening_float).toFixed(2)}</td>
                                        <td style={{ padding: '16px' }}>
                                            <span className={`cashier-status-badge ${session.status}`}>
                                                <div className="cashier-dot animate-pulse-dot"></div>
                                                {session.status}
                                            </span>
                                        </td>
                                        <td style={{ padding: '16px', display: 'flex', gap: '8px' }}>
                                            <button 
                                                className="cashier-icon-box"
                                                style={{ width: '32px', height: '32px', background: 'rgba(255,255,255,0.1)', color: '#fff', border: 'none', cursor: 'pointer', borderRadius: '8px' }}
                                                onClick={() => setSelectedSession(session)}
                                                title="View Live Details"
                                            >
                                                <Eye size={16} />
                                            </button>
                                            {activeSession && activeSession.id === session.id && (
                                                <button 
                                                    className="cashier-icon-box"
                                                    style={{ width: '32px', height: '32px', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none', cursor: 'pointer', borderRadius: '8px' }}
                                                    onClick={onNavigateToClose}
                                                    title="Close Session"
                                                >
                                                    <LogOut size={16} />
                                                </button>
                                            )}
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

export default AllActiveSessions;
