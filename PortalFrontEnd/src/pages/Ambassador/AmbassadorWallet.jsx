import React, { useState, useEffect } from 'react';
import { Wallet, CheckCircle, Clock, XCircle, ChevronRight, Coins } from 'lucide-react';
import './Ambassador.css';

const AmbassadorWallet = () => {
    const [commissions, setCommissions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchCommissions = async () => {
            try {
                const token = sessionStorage.getItem('accessToken');
                const res = await fetch('/api/ambassadors/commissions/', {
                    headers: {
                        'Authorization': `Bearer ${token}`
                    }
                });
                if (!res.ok) throw new Error('Failed to fetch commissions');
                const data = await res.json();
                setCommissions(data.results || data);
            } catch (err) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        };

        fetchCommissions();
    }, []);

    const renderStatusBadge = (status) => {
        if (status === 'CLEARED') {
            return (
                <span className="ambassador-status-badge badge-emerald">
                    <CheckCircle size={14} /> Cleared
                </span>
            );
        }
        if (status === 'VOID') {
            return (
                <span className="ambassador-status-badge badge-red">
                    <XCircle size={14} /> Void
                </span>
            );
        }
        return (
            <span className="ambassador-status-badge badge-amber">
                <Clock size={14} /> Pending
            </span>
        );
    };

    const totalBalance = commissions.reduce((sum, comm) => sum + parseFloat(comm.amount || 0), 0).toFixed(2);
    const clearedBalance = commissions.filter(c => c.status === 'CLEARED').reduce((sum, c) => sum + parseFloat(c.amount || 0), 0).toFixed(2);

    return (
        <div className="ambassador-page-container">
            {/* Header Section */}
            <div className="ambassador-page-header">
                <div>
                    <h1 className="ambassador-page-title">My Wallet</h1>
                    <p className="ambassador-page-subtitle">Track your earnings and payout history.</p>
                </div>
            </div>

            {/* Wallet Summary Card */}
            <div className="ambassador-wallet-summary-grid">
                <div className="ambassador-wallet-card">
                    <div className="ambassador-wallet-bg-icon">
                        <Wallet size={120} />
                    </div>
                    <div className="ambassador-wallet-content">
                        <div className="ambassador-wallet-header">
                            <Coins size={20} />
                            <span>Total Earnings</span>
                        </div>
                        <div className="ambassador-wallet-balance">
                            GH₵{totalBalance}
                        </div>
                        <p className="ambassador-wallet-cleared">
                            <CheckCircle size={16} /> GH₵{clearedBalance} Cleared for Payout
                        </p>
                    </div>
                </div>
            </div>

            {/* Transactions Table */}
            <div className="ambassador-card ambassador-table-card">
                <div className="ambassador-table-header">
                    <h2>Transaction History</h2>
                </div>

                {loading ? (
                    <div className="ambassador-table-empty">
                        <div className="ambassador-spinner-large"></div>
                        <p>Loading your wallet data...</p>
                    </div>
                ) : error ? (
                    <div className="ambassador-table-empty ambassador-error">
                        <XCircle size={48} className="empty-icon" />
                        <p>Error: {error}</p>
                    </div>
                ) : commissions.length === 0 ? (
                    <div className="ambassador-table-empty">
                        <div className="empty-icon-wrapper">
                            <Wallet size={48} />
                        </div>
                        <h3>No Commissions Yet</h3>
                        <p>
                            Share your referral link with schools and watch your earnings grow here!
                        </p>
                    </div>
                ) : (
                    <>
                        {/* Mobile Stacked Cards View */}
                        <div className="ambassador-mobile-list">
                            {commissions.map((comm) => (
                                <div key={comm.id} className="ambassador-mobile-item">
                                    <div className="item-row">
                                        <div className="item-title">
                                            {comm.lead_name || 'Unknown Lead'}
                                        </div>
                                        <div className="item-amount">
                                            +GH₵{comm.amount}
                                        </div>
                                    </div>
                                    <div className="item-footer">
                                        <div className="item-date">
                                            {new Date(comm.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                                        </div>
                                        <div>
                                            {renderStatusBadge(comm.status)}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Desktop Table View */}
                        <table className="ambassador-table">
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Lead / School</th>
                                    <th>Amount</th>
                                    <th className="text-right">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {commissions.map((comm) => (
                                    <tr key={comm.id}>
                                        <td className="col-date">
                                            {new Date(comm.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                                        </td>
                                        <td className="col-name">
                                            {comm.lead_name || 'Unknown Lead'}
                                        </td>
                                        <td className="col-amount">
                                            +GH₵{comm.amount}
                                        </td>
                                        <td className="text-right">
                                            {renderStatusBadge(comm.status)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </>
                )}
            </div>
        </div>
    );
};

export default AmbassadorWallet;
