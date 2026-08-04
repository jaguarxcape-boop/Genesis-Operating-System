import React, { useEffect, useState } from 'react';
import useCashierStore from '../../../store/cashierStore';
import { History, Eye, Search, Filter } from 'lucide-react';
import SessionDetail from './SessionDetail';
import './CashierStyles.css';

const SessionHistory = () => {
    const { fetchSessionHistory, sessionHistory, isLoading } = useCashierStore();
    const [selectedSession, setSelectedSession] = useState(null);

    useEffect(() => {
        fetchSessionHistory();
    }, [fetchSessionHistory]);

    if (selectedSession) {
        return <SessionDetail session={selectedSession} onNavigateBack={() => setSelectedSession(null)} />;
    }

    return (
        <div className="u-p-6">
            <div className="u-flex u-justify-between u-items-center u-mb-6">
                <div>
                    <h2 className="u-text-2xl u-font-bold u-text-white u-flex u-items-center u-gap-2">
                        <History className="u-text-cyan-400" />
                        Cashier Session History
                    </h2>
                    <p className="u-text-slate-400">View and audit all historical cashier sessions.</p>
                </div>
                
                <div className="u-flex u-gap-3">
                    <button className="genesis-btn genesis-btn-secondary">
                        <Filter size={16} /> Filter
                    </button>
                    <button className="genesis-btn genesis-btn-secondary" onClick={() => fetchSessionHistory()}>
                        Refresh
                    </button>
                </div>
            </div>

            <div className="genesis-card u-overflow-hidden">
                {isLoading ? (
                    <div className="u-flex u-justify-center u-p-12">
                        <div className="u-animate-spin u-rounded-full u-h-8 u-w-8 u-border-b-2 u-border-cyan-500"></div>
                    </div>
                ) : sessionHistory.length === 0 ? (
                    <div className="u-p-12 u-text-center u-text-slate-400">
                        <History size={48} className="u-mx-auto u-mb-4 u-opacity-50" />
                        <p>No historical sessions found.</p>
                    </div>
                ) : (
                    <div className="u-overflow-x-auto">
                        <table className="genesis-table u-w-full">
                            <thead>
                                <tr>
                                    <th>Session ID</th>
                                    <th>Cashier</th>
                                    <th>Opened At</th>
                                    <th>Closed At</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sessionHistory.map(session => (
                                    <tr key={session.id}>
                                        <td className="u-font-mono">{session.session_number}</td>
                                        <td>{session.cashier_name || 'System User'}</td>
                                        <td>{new Date(session.opened_at).toLocaleString()}</td>
                                        <td>{session.closed_at ? new Date(session.closed_at).toLocaleString() : '-'}</td>
                                        <td>
                                            <span className={`cashier-status-badge ${session.status}`}>
                                                {session.status}
                                            </span>
                                        </td>
                                        <td>
                                            <button 
                                                className="genesis-btn-icon"
                                                onClick={() => setSelectedSession(session)}
                                                title="View Details"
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

export default SessionHistory;
