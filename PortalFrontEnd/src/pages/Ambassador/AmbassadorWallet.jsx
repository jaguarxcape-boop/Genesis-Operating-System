import React, { useState, useEffect } from 'react';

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
                // Depending on pagination it might be data.results or just data
                setCommissions(data.results || data);
            } catch (err) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        };

        fetchCommissions();
    }, []);

    return (
        <div className="u-p-8 u-max-w-5xl u-mx-auto">
            <h1 className="u-text-3xl u-font-bold u-text-slate-900 u-mb-8">Wallet & Commissions</h1>

            <div className="u-bg-white u-rounded-xl u-shadow-sm u-border u-border-slate-200 u-overflow-hidden">
                {loading ? (
                    <div className="u-p-6">Loading commissions...</div>
                ) : error ? (
                    <div className="u-p-6 u-text-red-500">Error: {error}</div>
                ) : commissions.length === 0 ? (
                    <div className="u-p-12 u-text-center u-text-slate-500">
                        No commissions generated yet. Keep referring schools!
                    </div>
                ) : (
                    <table className="u-w-full u-text-left">
                        <thead className="u-bg-slate-50 u-border-b u-border-slate-200">
                            <tr>
                                <th className="u-p-4 u-font-semibold u-text-slate-600">Date</th>
                                <th className="u-p-4 u-font-semibold u-text-slate-600">Lead</th>
                                <th className="u-p-4 u-font-semibold u-text-slate-600">Amount</th>
                                <th className="u-p-4 u-font-semibold u-text-slate-600">Status</th>
                            </tr>
                        </thead>
                        <tbody className="u-divide-y u-divide-slate-200">
                            {commissions.map((comm) => (
                                <tr key={comm.id} className="hover:u-bg-slate-50">
                                    <td className="u-p-4 u-text-slate-600">
                                        {new Date(comm.created_at).toLocaleDateString()}
                                    </td>
                                    <td className="u-p-4 u-font-medium u-text-slate-900">
                                        {comm.lead_name || 'Unknown Lead'}
                                    </td>
                                    <td className="u-p-4 u-font-bold u-text-emerald-600">
                                        GH₵{comm.amount}
                                    </td>
                                    <td className="u-p-4">
                                        <span className={`u-px-3 u-py-1 u-rounded-full u-text-xs u-font-medium ${
                                            comm.status === 'CLEARED' ? 'u-bg-emerald-100 u-text-emerald-700' :
                                            comm.status === 'VOID' ? 'u-bg-red-100 u-text-red-700' :
                                            'u-bg-amber-100 u-text-amber-700'
                                        }`}>
                                            {comm.status}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
};

export default AmbassadorWallet;
