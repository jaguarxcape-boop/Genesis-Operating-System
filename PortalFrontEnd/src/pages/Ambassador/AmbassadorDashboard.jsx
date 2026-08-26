import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../store/authStore';
import { Copy, Clock, PlayCircle, Activity, Briefcase, Users, DollarSign, ShieldCheck } from 'lucide-react';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import './Ambassador.css';

const AmbassadorDashboard = () => {
    const { user } = useAuthStore();
    const { notify } = usePremiumNotification();
    const [stats, setStats] = useState(null);
    const [referralLink, setReferralLink] = useState(null);
    const [onboardingStatus, setOnboardingStatus] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchDashboard = async () => {
            try {
                const token = sessionStorage.getItem('accessToken');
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
        notify('Referral link copied to clipboard!', 'success');
    };

    if (loading) return (
        <div className="ambassador-loading-container">
            <div className="ambassador-spinner-large"></div>
        </div>
    );
    
    if (error) return <div className="ambassador-error-msg">Error: {error}</div>;

    // --- Onboarding Flow States ---
    if (onboardingStatus === 'PENDING_VERIFICATION') {
        return (
            <div className="ambassador-onboarding-container">
                <div className="ambassador-onboarding-card">
                    <div className="ambassador-icon-badge amber-badge">
                        <Clock size={40} />
                    </div>
                    <h2 className="ambassador-onboarding-title">Verification Pending</h2>
                    <p className="ambassador-onboarding-desc">
                        Your ambassador application is currently under review by our team. 
                        We will notify you via email as soon as your account is approved!
                    </p>
                    <div className="ambassador-status-pill amber-pill">
                        Status: Pending Review
                    </div>
                </div>
            </div>
        );
    }

    if (onboardingStatus === 'VERIFICATION_SUCCESSFUL') {
        const fullLink = `${window.location.origin}/?ref=${referralLink?.code}`;

        return (
            <div className="ambassador-onboarding-container">
                <div className="ambassador-onboarding-card">
                    <div className="ambassador-icon-badge emerald-badge">
                        <ShieldCheck size={40} />
                    </div>
                    <h2 className="ambassador-onboarding-title">Verification Successful!</h2>
                    <p className="ambassador-onboarding-desc">
                        Congratulations, {user?.first_name || 'Ambassador'}! Your account has been verified. You can start referring schools right away by sharing your unique link below.
                    </p>

                    <div style={{ 
                        margin: '1.5rem auto', 
                        padding: '1.25rem', 
                        background: 'rgba(59, 130, 246, 0.08)', 
                        border: '1px solid rgba(59, 130, 246, 0.2)', 
                        borderRadius: '12px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.5rem',
                        textAlign: 'center',
                        maxWidth: '450px'
                    }}>
                        <span style={{ 
                            color: '#60a5fa', 
                            fontSize: '0.75rem', 
                            fontWeight: '700',
                            textTransform: 'uppercase',
                            letterSpacing: '0.1em'
                        }}>
                            Ambassador Training Module
                        </span>
                        <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#ffffff', fontWeight: '600' }}>
                            🚀 Coming Soon!
                        </h3>
                        <p style={{ margin: 0, fontSize: '0.85rem', color: '#94a3b8', lineHeight: '1.4' }}>
                            We are preparing a quick walkthrough to show you how to pitch Genesis OS and maximize your referral conversions. We'll email you the moment it goes live!
                        </p>
                    </div>
                    
                    {referralLink && (
                        <div className="ambassador-referral-actions" style={{ justifyContent: 'center', marginTop: '1.5rem', background: 'rgba(0,0,0,0.2)', padding: '1.5rem', borderRadius: '1rem', border: '1px solid rgba(255,255,255,0.05)' }}>
                            <div className="ambassador-referral-input-wrapper">
                                <input 
                                    type="text" 
                                    readOnly 
                                    value={fullLink} 
                                    className="ambassador-referral-input"
                                    style={{ borderColor: 'rgba(255,255,255,0.2)' }}
                                />
                            </div>
                            <button 
                                onClick={() => handleCopy(fullLink)}
                                className="ambassador-btn ambassador-btn-accent"
                            >
                                <Copy size={18} /> <span>Copy Link</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    if (onboardingStatus === 'IN_TRAINING') {
        return (
            <div className="ambassador-onboarding-container">
                <div className="ambassador-onboarding-card">
                    <div className="ambassador-icon-badge blue-badge">
                        <PlayCircle size={40} />
                    </div>
                    <h2 className="ambassador-onboarding-title">Training in Progress</h2>
                    <p className="ambassador-onboarding-desc">
                        You are currently enrolled in the Ambassador Training program. Complete your training and pass the quick review to unlock your dashboard and referral link.
                    </p>
                    <button className="ambassador-btn ambassador-btn-secondary">
                        Continue Training
                    </button>
                </div>
            </div>
        );
    }

    if (onboardingStatus === 'REJECTED') {
        return (
            <div className="ambassador-onboarding-container">
                <div className="ambassador-onboarding-card red-card">
                    <h2 className="ambassador-onboarding-title red-title">Application Not Approved</h2>
                    <p className="ambassador-onboarding-desc red-desc">We are unable to approve your application at this time.</p>
                </div>
            </div>
        );
    }

    // --- ACTIVE State (Dashboard) ---
    const fullLink = `${window.location.origin}/?ref=${referralLink?.code}`;

    return (
        <div className="ambassador-page-container">
            <div className="ambassador-page-header">
                <div>
                    <h1 className="ambassador-page-title">Ambassador Hub</h1>
                    <p className="ambassador-page-subtitle">Welcome back, {user?.first_name || 'Ambassador'}</p>
                </div>
            </div>
            
            {/* Referral Link Card - Premium Redesign */}
            <div className="ambassador-referral-banner">
                {/* Decorative background glow */}
                <div className="ambassador-referral-glow"></div>
                
                <div className="ambassador-referral-content">
                    <h2 className="ambassador-banner-title">Your Invite Link</h2>
                    <p className="ambassador-banner-desc">
                        Share this unique link with school administrators. When they sign up using your link, you'll earn a commission on their subscription.
                    </p>
                    
                    <div className="ambassador-referral-actions">
                        <div className="ambassador-referral-input-wrapper">
                            <input 
                                type="text" 
                                readOnly 
                                value={fullLink} 
                                className="ambassador-referral-input"
                            />
                        </div>
                        <button 
                            onClick={() => handleCopy(fullLink)}
                            className="ambassador-btn ambassador-btn-accent"
                        >
                            <Copy size={18} /> <span>Copy Link</span>
                        </button>
                    </div>
                    
                    <div className="ambassador-referral-stats">
                        <Activity size={16} />
                        <span>Link has been clicked <strong>{referralLink?.clicks || 0} times</strong></span>
                    </div>
                </div>
            </div>

            {/* 4-column Stats Grid */}
            <div className="ambassador-stats-grid">
                <StatCard 
                    title="Total Leads" 
                    value={stats?.total_leads} 
                    icon={<Users size={20} className="icon-blue" />}
                    badgeClass="bg-blue-light"
                />
                <StatCard 
                    title="Leads Pending" 
                    value={stats?.leads_pending} 
                    icon={<Clock size={20} className="icon-amber" />}
                    badgeClass="bg-amber-light"
                />
                <StatCard 
                    title="Leads Won" 
                    value={stats?.leads_won} 
                    icon={<Briefcase size={20} className="icon-emerald" />}
                    badgeClass="bg-emerald-light"
                />
                <StatCard 
                    title="Earnings" 
                    value={`GH₵${stats?.total_earnings || '0.00'}`} 
                    isCurrency 
                    icon={<DollarSign size={20} className="icon-indigo" />}
                    badgeClass="bg-indigo-light"
                />
            </div>
        </div>
    );
};

const StatCard = ({ title, value, isCurrency, icon, badgeClass }) => (
    <div className="ambassador-stat-card">
        <div className="ambassador-stat-header">
            <div className={`ambassador-stat-icon-wrapper ${badgeClass}`}>
                {icon}
            </div>
        </div>
        <div className="ambassador-stat-body">
            <h3 className="ambassador-stat-title">{title}</h3>
            <p className={`ambassador-stat-value ${isCurrency ? 'text-indigo' : 'text-primary'}`}>
                {value}
            </p>
        </div>
    </div>
);

export default AmbassadorDashboard;
