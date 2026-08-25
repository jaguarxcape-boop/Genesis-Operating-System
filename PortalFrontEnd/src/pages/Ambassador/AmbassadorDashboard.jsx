import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../store/authStore';

const AmbassadorDashboard = () => {
    const { user } = useAuthStore();
    const [stats, setStats] = useState(null);
    const [referralLink, setReferralLink] = useState(null);
    const [onboardingStatus, setOnboardingStatus] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchDashboard = async () => {
            try {
                // Assuming standard fetch wrapper exists in the project; here we use raw fetch for now with token
                const token = sessionStorage.getItem('access');
                const res = await fetch('/api/ambassadors/dashboard/', {
                    headers: {
                        'Authorization': `Bearer ${token}`
                    }
                });
                if (!res.ok) throw new Error('Failed to fetch stats');
                const data = await res.json();
                setStats(data.stats);
                setReferralLink(data.referral_link);
                setOnboardingStatus(data.onboarding_status);
            } catch (err) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        };

        fetchDashboard();
    }, []);

    if (loading) return <div className="u-p-6">Loading dashboard...</div>;
    if (error) return <div className="u-p-6 u-text-red-500">Error: {error}</div>;

    if (onboardingStatus && onboardingStatus !== 'ACTIVE') {
        return (
            <div className="u-p-8 u-max-w-3xl u-mx-auto u-text-center u-mt-12">
                <div className="u-bg-white u-p-8 u-rounded-2xl u-shadow-sm u-border u-border-slate-200">
                    <h2 className="u-text-2xl u-font-bold u-text-slate-900 u-mb-4">Account Pending Verification</h2>
                    <p className="u-text-slate-600 u-mb-6">
                        Your ambassador application is currently being reviewed by our team. 
                        Once approved, you'll gain access to your referral link and dashboard.
                    </p>
                    <div className="u-inline-flex u-items-center u-px-4 u-py-2 u-bg-amber-100 u-text-amber-800 u-rounded-full u-font-medium u-text-sm">
                        Status: {onboardingStatus.replace('_', ' ')}
                    </div>
                </div>
            </div>
        );
    }

    const fullLink = `${window.location.origin}/apply?ref=${referralLink?.code}`;

    return (
        <div className="u-p-8 u-max-w-7xl u-mx-auto">
            <h1 className="u-text-3xl u-font-bold u-text-slate-900 u-mb-8">Ambassador Dashboard</h1>
            
            {/* Referral Link Card */}
            <div className="u-bg-white u-p-6 u-rounded-xl u-shadow-sm u-border u-border-slate-200 u-mb-8">
                <h2 className="u-text-xl u-font-semibold u-mb-4">Your Referral Link</h2>
                <div className="u-flex u-items-center u-gap-4">
                    <input 
                        type="text" 
                        readOnly 
                        value={fullLink} 
                        className="u-flex-1 u-p-3 u-bg-slate-50 u-border u-border-slate-300 u-rounded-lg u-font-mono u-text-sm"
                    />
                    <button 
                        onClick={() => navigator.clipboard.writeText(fullLink)}
                        className="u-px-6 u-py-3 u-bg-cyan-600 u-text-white u-rounded-lg u-font-medium hover:u-bg-cyan-700"
                    >
                        Copy Link
                    </button>
                </div>
                <p className="u-mt-3 u-text-sm u-text-slate-500">
                    Clicks: <span className="u-font-semibold">{referralLink?.clicks}</span>
                </p>
            </div>

            {/* Stats Grid */}
            <div className="u-grid u-grid-cols-1 md:u-grid-cols-2 lg:u-grid-cols-4 u-gap-6">
                <StatCard title="Total Leads" value={stats?.total_leads} />
                <StatCard title="Leads Pending" value={stats?.leads_pending} />
                <StatCard title="Leads Won" value={stats?.leads_won} />
                <StatCard title="Total Earnings" value={`GH₵${stats?.total_earnings}`} isCurrency />
            </div>
        </div>
    );
};

const StatCard = ({ title, value, isCurrency }) => (
    <div className="u-bg-white u-p-6 u-rounded-xl u-shadow-sm u-border u-border-slate-200">
        <h3 className="u-text-sm u-font-medium u-text-slate-500 u-mb-2">{title}</h3>
        <p className={`u-text-3xl u-font-bold ${isCurrency ? 'u-text-emerald-600' : 'u-text-slate-900'}`}>
            {value}
        </p>
    </div>
);

export default AmbassadorDashboard;
