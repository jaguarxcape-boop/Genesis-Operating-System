import React, { useEffect, useState } from 'react';
import useCashierStore from '../../../store/cashierStore';
import { Users, Eye, RefreshCw } from 'lucide-react';
import SessionDetail from './SessionDetail';
import './CashierStyles.css';

const AllActiveSessions = () => {
    const { fetchAllActiveSessions, allActiveSessions, isLoading } = useCashierStore();
    const [selectedSession, setSelectedSession] = useState(null);

    useEffect(() => {
        fetchAllActiveSessions();
    }, [fetchAllActiveSessions]);

    if (selectedSession) {
        return <SessionDetail session={selectedSession} onNavigateBack={() => setSelectedSession(null)} />;
    }

    return (
        <div className="u-p-6">
            <div className="u-flex u-justify-between u-items-center u-mb-6">
                <div>
                    <h2 className="u-text-2xl u-font-bold u-text-white u-flex u-items-center u-gap-2">
                        <Users className="u-text-cyan-400" />
                        All Active Sessions
                    </h2>
                    <p className="u-text-slate-400">View real-time active sessions for all cashiers.</p>
                </div>
                
                <div className="u-flex u-gap-3">
                    <button className="genesis-btn genesis-btn-secondary" onClick={() => fetchAllActiveSessions()}>
                        <RefreshCw size={16} /> Refresh
                    </button>
                </div>
            </div>

            <div className="genesis-card u-overflow-hidden">
                {isLoading ? (
                    <div className="u-flex u-justify-center u-p-12">
                        <div className="u-animate-spin u-rounded-full u-h-8 u-w-8 u-border-b-2 u-border-cyan-500"></div>
                    </div>
                ) : allActiveSessions.length === 0 ? (
                    <div className="u-p-12 u-text-center u-text-slate-400">
                        <Users size={48} className="u-mx-auto u-mb-4 u-opacity-50" />
                        <p>No active cashier sessions right now.</p>
                    </div>
                ) : (
                    <div className="u-overflow-x-auto">
                        <table className="genesis-table u-w-full">
                            <thead>
                                <tr>
                                    <th>Session ID</th>
                                    <th>Cashier</th>
                                    <th>Opened At</th>
                                    <th>Opening Float</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {allActiveSessions.map(session => (
                                    <tr key={session.id}>
                                        <td className="u-font-mono">{session.session_number}</td>
                                        <td>{session.cashier || 'System User'}</td>
                                        <td>{new Date(session.opened_at).toLocaleString()}</td>
                                        <td>GH₵ {parseFloat(session.opening_float).toFixed(2)}</td>
                                        <td>
                                            <span className={`cashier-status-badge ${session.status}`}>
                                                {session.status}
                                            </span>
                                        </td>
                                        <td>
                                            <button 
                                                className="genesis-btn-icon"
                                                onClick={() => setSelectedSession(session)}
                                                title="View Live Details"
                                            >
                                                <Eye size={18} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default AllActiveSessions;
