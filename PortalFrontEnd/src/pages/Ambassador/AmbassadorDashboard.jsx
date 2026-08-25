import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../store/authStore';
import { Copy, CheckCircle, Clock, PlayCircle, Activity, Briefcase, Users, DollarSign, ExternalLink, ShieldCheck } from 'lucide-react';
import Swal from 'sweetalert2';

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

    const handleCopy = (link) => {
        navigator.clipboard.writeText(link);
        Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: 'Referral link copied!',
            showConfirmButton: false,
            timer: 2000,
            background: '#111827',
            color: '#fff'
        });
    };

    if (loading) return (
        <div className="u-flex u-items-center u-justify-center u-min-h-[50vh]">
            <div className="u-animate-spin u-rounded-full u-h-12 u-w-12 u-border-b-2 u-border-cyan-600"></div>
        </div>
    );
    
    if (error) return <div className="u-p-6 u-text-red-500 u-text-center u-font-medium">Error: {error}</div>;

    // --- Onboarding Flow States ---
    if (onboardingStatus === 'PENDING_VERIFICATION') {
        return (
            <div className="u-p-6 u-max-w-2xl u-mx-auto u-mt-12">
                <div className="u-bg-white/80 u-backdrop-blur-xl u-p-10 u-rounded-3xl u-shadow-[0_8px_30px_rgb(0,0,0,0.04)] u-border u-border-slate-100 u-text-center">
                    <div className="u-inline-flex u-p-4 u-bg-amber-50 u-text-amber-500 u-rounded-full u-mb-6">
                        <Clock size={40} />
                    </div>
                    <h2 className="u-text-2xl u-font-bold u-text-slate-900 u-mb-4">Verification Pending</h2>
                    <p className="u-text-slate-500 u-mb-6 u-leading-relaxed">
                        Your ambassador application is currently under review by our team. 
                        We will notify you via email as soon as your account is approved!
                    </p>
                    <div className="u-inline-flex u-items-center u-px-4 u-py-1.5 u-bg-amber-100 u-text-amber-700 u-rounded-full u-font-semibold u-text-sm">
                        Status: Pending Review
                    </div>
                </div>
            </div>
        );
    }

    if (onboardingStatus === 'VERIFICATION_SUCCESSFUL') {
        return (
            <div className="u-p-6 u-max-w-2xl u-mx-auto u-mt-12">
                <div className="u-bg-white/80 u-backdrop-blur-xl u-p-10 u-rounded-3xl u-shadow-[0_8px_30px_rgb(0,0,0,0.04)] u-border u-border-slate-100 u-text-center">
                    <div className="u-inline-flex u-p-4 u-bg-emerald-50 u-text-emerald-500 u-rounded-full u-mb-6">
                        <ShieldCheck size={40} />
                    </div>
                    <h2 className="u-text-2xl u-font-bold u-text-slate-900 u-mb-4">Verification Successful!</h2>
                    <p className="u-text-slate-500 u-mb-8 u-leading-relaxed">
                        Congratulations! Your account has been verified. The next step is to complete our short Ambassador Training module to get familiar with Genesis OS.
                    </p>
                    <button className="u-inline-flex u-items-center u-gap-2 u-px-8 u-py-3.5 u-bg-blue-600 hover:u-bg-blue-700 u-text-white u-rounded-xl u-font-semibold u-transition-colors u-shadow-md">
                        <PlayCircle size={20} /> Start Training
                    </button>
                </div>
            </div>
        );
    }

    if (onboardingStatus === 'IN_TRAINING') {
        return (
            <div className="u-p-6 u-max-w-2xl u-mx-auto u-mt-12">
                <div className="u-bg-white/80 u-backdrop-blur-xl u-p-10 u-rounded-3xl u-shadow-[0_8px_30px_rgb(0,0,0,0.04)] u-border u-border-slate-100 u-text-center">
                    <div className="u-inline-flex u-p-4 u-bg-blue-50 u-text-blue-500 u-rounded-full u-mb-6">
                        <PlayCircle size={40} />
                    </div>
                    <h2 className="u-text-2xl u-font-bold u-text-slate-900 u-mb-4">Training in Progress</h2>
                    <p className="u-text-slate-500 u-mb-8 u-leading-relaxed">
                        You are currently enrolled in the Ambassador Training program. Complete your training and pass the quick review to unlock your dashboard and referral link.
                    </p>
                    <button className="u-inline-flex u-items-center u-gap-2 u-px-8 u-py-3.5 u-bg-blue-100 hover:u-bg-blue-200 u-text-blue-700 u-rounded-xl u-font-semibold u-transition-colors">
                        Continue Training
                    </button>
                </div>
            </div>
        );
    }

    if (onboardingStatus === 'REJECTED') {
        return (
            <div className="u-p-6 u-max-w-2xl u-mx-auto u-mt-12">
                <div className="u-bg-red-50 u-p-10 u-rounded-3xl u-text-center u-border u-border-red-100">
                    <h2 className="u-text-xl u-font-bold u-text-red-800 u-mb-3">Application Not Approved</h2>
                    <p className="u-text-red-600">We are unable to approve your application at this time.</p>
                </div>
            </div>
        );
    }

    // --- ACTIVE State (Dashboard) ---
    const fullLink = `${window.location.origin}/apply?ref=${referralLink?.code}`;

    return (
        <div className="u-p-4 md:u-p-8 u-max-w-7xl u-mx-auto">
            <div className="u-flex u-flex-col md:u-flex-row md:u-items-center u-justify-between u-mb-8 u-gap-4">
                <div>
                    <h1 className="u-text-2xl md:u-text-3xl u-font-bold u-text-slate-900 u-tracking-tight">Dashboard</h1>
                    <p className="u-text-slate-500 u-mt-1">Welcome back, {user?.first_name || 'Ambassador'}</p>
                </div>
            </div>
            
            {/* Referral Link Card - Premium Mobile First */}
            <div className="u-relative u-overflow-hidden u-bg-white u-p-6 md:u-p-8 u-rounded-3xl u-shadow-[0_8px_30px_rgb(0,0,0,0.04)] u-border u-border-slate-100 u-mb-8">
                {/* Decorative background gradient */}
                <div className="u-absolute u-top-0 u-right-0 u-w-64 u-h-64 u-bg-gradient-to-br u-from-blue-50 u-to-cyan-50 u-rounded-full u-blur-3xl u-opacity-70 u--translate-y-1/2 u-translate-x-1/3 u-pointer-events-none"></div>
                
                <div className="u-relative u-z-10">
                    <h2 className="u-text-lg u-font-semibold u-text-slate-900 u-mb-1">Your Referral Link</h2>
                    <p className="u-text-sm u-text-slate-500 u-mb-5">Share this link with schools to track your leads securely.</p>
                    
                    <div className="u-flex u-flex-col sm:u-flex-row u-items-stretch sm:u-items-center u-gap-3">
                        <div className="u-flex-1 u-relative">
                            <input 
                                type="text" 
                                readOnly 
                                value={fullLink} 
                                className="u-w-full u-pl-4 u-pr-4 u-py-3.5 u-bg-slate-50/50 focus:u-bg-white u-border u-border-slate-200 u-rounded-xl u-font-mono u-text-sm u-text-slate-700 focus:u-outline-none focus:u-ring-2 focus:u-ring-blue-500/20 u-transition-all"
                            />
                        </div>
                        <button 
                            onClick={() => handleCopy(fullLink)}
                            className="u-flex u-items-center u-justify-center u-gap-2 u-px-6 u-py-3.5 u-bg-slate-900 hover:u-bg-slate-800 u-text-white u-rounded-xl u-font-medium u-transition-colors u-shadow-sm"
                        >
                            <Copy size={18} /> <span className="sm:u-hidden md:u-inline">Copy Link</span>
                        </button>
                    </div>
                    
                    <div className="u-mt-6 u-flex u-items-center u-gap-2 u-text-sm u-text-slate-500">
                        <Activity size={16} className="u-text-emerald-500" />
                        Link has been clicked <strong className="u-text-slate-700">{referralLink?.clicks || 0} times</strong>
                    </div>
                </div>
            </div>

            {/* 2x2 Stats Grid for Mobile (Consolidated View) */}
            <div className="u-grid u-grid-cols-2 lg:u-grid-cols-4 u-gap-4 md:u-gap-6">
                <StatCard 
                    title="Total Leads" 
                    value={stats?.total_leads} 
                    icon={<Users size={20} className="u-text-blue-500" />}
                    bgColor="u-bg-blue-50"
                />
                <StatCard 
                    title="Leads Pending" 
                    value={stats?.leads_pending} 
                    icon={<Clock size={20} className="u-text-amber-500" />}
                    bgColor="u-bg-amber-50"
                />
                <StatCard 
                    title="Leads Won" 
                    value={stats?.leads_won} 
                    icon={<Briefcase size={20} className="u-text-emerald-500" />}
                    bgColor="u-bg-emerald-50"
                />
                <StatCard 
                    title="Earnings" 
                    value={`GH₵${stats?.total_earnings || '0.00'}`} 
                    isCurrency 
                    icon={<DollarSign size={20} className="u-text-indigo-500" />}
                    bgColor="u-bg-indigo-50"
                />
            </div>
        </div>
    );
};

const StatCard = ({ title, value, isCurrency, icon, bgColor }) => (
    <div className="u-bg-white u-p-5 md:u-p-6 u-rounded-3xl u-shadow-[0_4px_20px_rgb(0,0,0,0.03)] u-border u-border-slate-100 u-flex u-flex-col u-justify-between u-transition-transform hover:u--translate-y-1">
        <div className="u-flex u-items-center u-justify-between u-mb-4">
            <div className={`u-p-2.5 ${bgColor} u-rounded-xl`}>
                {icon}
            </div>
        </div>
        <div>
            <h3 className="u-text-xs md:u-text-sm u-font-medium u-text-slate-500 u-mb-1">{title}</h3>
            <p className={`u-text-2xl md:u-text-3xl u-font-bold u-tracking-tight ${isCurrency ? 'u-text-indigo-600' : 'u-text-slate-900'}`}>
                {value}
            </p>
        </div>
    </div>
);

export default AmbassadorDashboard;
