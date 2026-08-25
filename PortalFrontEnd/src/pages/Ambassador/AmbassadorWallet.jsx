import React, { useState, useEffect } from 'react';
import { Wallet, SearchX, CheckCircle, Clock, XCircle, ArrowUpRight } from 'lucide-react';

const AmbassadorWallet = () => {
    const [commissions, setCommissions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchCommissions = async () => {
            try {
                const token = sessionStorage.getItem('access');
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
                <span className="u-inline-flex u-items-center u-gap-1.5 u-px-3 u-py-1 u-rounded-full u-text-xs u-font-semibold u-bg-emerald-100 u-text-emerald-700">
                    <CheckCircle size={14} /> Cleared
                </span>
            );
        }
        if (status === 'VOID') {
            return (
                <span className="u-inline-flex u-items-center u-gap-1.5 u-px-3 u-py-1 u-rounded-full u-text-xs u-font-semibold u-bg-red-100 u-text-red-700">
                    <XCircle size={14} /> Void
                </span>
            );
        }
        return (
            <span className="u-inline-flex u-items-center u-gap-1.5 u-px-3 u-py-1 u-rounded-full u-text-xs u-font-semibold u-bg-amber-100 u-text-amber-700">
                <Clock size={14} /> Pending
            </span>
        );
    };

    return (
        <div className="u-p-4 md:u-p-8 u-max-w-5xl u-mx-auto">
            <div className="u-flex u-flex-col md:u-flex-row md:u-items-center u-justify-between u-mb-8 u-gap-4">
                <div>
                    <h1 className="u-text-2xl md:u-text-3xl u-font-bold u-text-slate-900 u-tracking-tight">Wallet & Commissions</h1>
                    <p className="u-text-slate-500 u-mt-1">Track your earnings and payout history.</p>
                </div>
            </div>

            <div className="u-bg-white u-rounded-3xl u-shadow-[0_8px_30px_rgb(0,0,0,0.04)] u-border u-border-slate-100 u-overflow-hidden">
                {loading ? (
                    <div className="u-p-12 u-flex u-flex-col u-items-center u-justify-center u-text-slate-500">
                        <div className="u-animate-spin u-rounded-full u-h-12 u-w-12 u-border-b-2 u-border-cyan-600 u-mb-4"></div>
                        <p>Loading your wallet data...</p>
                    </div>
                ) : error ? (
                    <div className="u-p-12 u-text-center u-text-red-500">
                        <XCircle size={48} className="u-mx-auto u-mb-4 u-opacity-50" />
                        <p className="u-font-medium">Error: {error}</p>
                    </div>
                ) : commissions.length === 0 ? (
                    <div className="u-p-12 md:u-p-20 u-text-center">
                        <div className="u-inline-flex u-p-6 u-bg-slate-50 u-rounded-full u-mb-6">
                            <Wallet size={48} className="u-text-slate-300" />
                        </div>
                        <h3 className="u-text-xl u-font-bold u-text-slate-900 u-mb-2">No Commissions Yet</h3>
                        <p className="u-text-slate-500 u-max-w-md u-mx-auto">
                            Share your referral link with schools and watch your earnings grow here!
                        </p>
                    </div>
                ) : (
                    <>
                        {/* Mobile Stacked Cards View */}
                        <div className="md:u-hidden u-flex u-flex-col u-gap-4 u-p-4">
                            {commissions.map((comm) => (
                                <div key={comm.id} className="u-bg-slate-50 u-p-5 u-rounded-2xl u-border u-border-slate-200 u-flex u-flex-col u-gap-3">
                                    <div className="u-flex u-items-center u-justify-between">
                                        <div className="u-font-bold u-text-slate-900 u-truncate u-pr-4">
                                            {comm.lead_name || 'Unknown Lead'}
                                        </div>
                                        <div className="u-font-bold u-text-lg u-text-emerald-600">
                                            GH₵{comm.amount}
                                        </div>
                                    </div>
                                    <div className="u-flex u-items-center u-justify-between u-border-t u-border-slate-200 u-pt-3 u-mt-1">
                                        <div className="u-text-sm u-text-slate-500 u-font-medium">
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
                        <table className="u-hidden md:u-table u-w-full u-text-left">
                            <thead className="u-bg-slate-50/80 u-border-b u-border-slate-100">
                                <tr>
                                    <th className="u-p-5 u-font-semibold u-text-slate-500 u-text-sm u-tracking-wide u-uppercase">Date</th>
                                    <th className="u-p-5 u-font-semibold u-text-slate-500 u-text-sm u-tracking-wide u-uppercase">Lead</th>
                                    <th className="u-p-5 u-font-semibold u-text-slate-500 u-text-sm u-tracking-wide u-uppercase">Amount</th>
                                    <th className="u-p-5 u-font-semibold u-text-slate-500 u-text-sm u-tracking-wide u-uppercase">Status</th>
                                </tr>
                            </thead>
                            <tbody className="u-divide-y u-divide-slate-100">
                                {commissions.map((comm) => (
                                    <tr key={comm.id} className="hover:u-bg-slate-50/50 u-transition-colors">
                                        <td className="u-p-5 u-text-slate-500 u-font-medium">
                                            {new Date(comm.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                                        </td>
                                        <td className="u-p-5 u-font-bold u-text-slate-900">
                                            {comm.lead_name || 'Unknown Lead'}
                                        </td>
                                        <td className="u-p-5 u-font-bold u-text-emerald-600">
                                            GH₵{comm.amount}
                                        </td>
                                        <td className="u-p-5">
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
