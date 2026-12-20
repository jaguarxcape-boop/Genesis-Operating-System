import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuthStore } from '../../store/authStore';
import { Copy, Clock, PlayCircle, Activity, Briefcase, Users, DollarSign, ShieldCheck, AlertCircle } from 'lucide-react';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { useSound } from '../../hooks/useSound';
import {
    Badge,
    Button,
    Card,
    CardContent,
    EmptyState,
    Input,
    PageHeader,
    Skeleton,
} from '../../components/ui';
import { pageTransition } from '../../motion/presets';

const AmbassadorDashboard = () => {
    const { user } = useAuthStore();
    const { notify } = usePremiumNotification();
    const { play } = useSound();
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
        play('success');
        notify('Referral link copied to clipboard!', 'success');
    };

    if (loading) {
        return (
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
                <Skeleton className="h-16 w-64 rounded-xl" />
                <Skeleton className="h-44 w-full rounded-xl" />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Skeleton className="h-28 rounded-xl" />
                    <Skeleton className="h-28 rounded-xl" />
                    <Skeleton className="h-28 rounded-xl" />
                    <Skeleton className="h-28 rounded-xl" />
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="mx-auto max-w-xl px-4 py-12">
                <EmptyState icon={AlertCircle} title="Unable to load Ambassador Hub" description={error} />
            </div>
        );
    }

    // --- Onboarding Flow States ---
    if (onboardingStatus === 'PENDING_VERIFICATION') {
        return (
            <motion.div {...pageTransition} className="mx-auto max-w-xl px-4 py-12">
                <Card>
                    <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
                            <Clock size={36} />
                        </div>
                        <h2 className="text-xl font-bold text-[var(--color-text)]">Verification Pending</h2>
                        <p className="text-sm leading-relaxed text-[var(--color-text-muted)]">
                            Your ambassador application is currently under review by our team.
                            We will notify you via email as soon as your account is approved!
                        </p>
                        <Badge variant="warning">Status: Pending Review</Badge>
                    </CardContent>
                </Card>
            </motion.div>
        );
    }

    if (onboardingStatus === 'VERIFICATION_SUCCESSFUL') {
        const fullLink = `${window.location.origin}/?ref=${referralLink?.code}`;

        return (
            <motion.div {...pageTransition} className="mx-auto max-w-xl px-4 py-12">
                <Card>
                    <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
                            <ShieldCheck size={36} />
                        </div>
                        <h2 className="text-xl font-bold text-[var(--color-text)]">Verification Successful!</h2>
                        <p className="text-sm leading-relaxed text-[var(--color-text-muted)]">
                            Congratulations, {user?.first_name || 'Ambassador'}! Your account has been verified. You can start referring schools right away by sharing your unique link below.
                        </p>

                        <div className="flex w-full flex-col gap-1.5 rounded-xl border border-blue-500/25 bg-blue-500/10 p-4 text-center">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                                Ambassador Training Module
                            </span>
                            <h3 className="text-base font-semibold text-[var(--color-text)]">🚀 Coming Soon!</h3>
                            <p className="text-xs leading-relaxed text-[var(--color-text-muted)]">
                                We are preparing a quick walkthrough to show you how to pitch Genesis OS and maximize your referral conversions. We&apos;ll email you the moment it goes live!
                            </p>
                        </div>

                        {referralLink && (
                            <div className="flex w-full flex-col gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4 sm:flex-row">
                                <Input type="text" readOnly value={fullLink} className="flex-1 font-mono text-xs" />
                                <Button variant="primary" onClick={() => handleCopy(fullLink)} className="gap-2">
                                    <Copy size={16} />
                                    <span>Copy Link</span>
                                </Button>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </motion.div>
        );
    }

    if (onboardingStatus === 'IN_TRAINING') {
        return (
            <motion.div {...pageTransition} className="mx-auto max-w-xl px-4 py-12">
                <Card>
                    <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-500">
                            <PlayCircle size={36} />
                        </div>
                        <h2 className="text-xl font-bold text-[var(--color-text)]">Training in Progress</h2>
                        <p className="text-sm leading-relaxed text-[var(--color-text-muted)]">
                            You are currently enrolled in the Ambassador Training program. Complete your training and pass the quick review to unlock your dashboard and referral link.
                        </p>
                        <Button variant="secondary">Continue Training</Button>
                    </CardContent>
                </Card>
            </motion.div>
        );
    }

    if (onboardingStatus === 'REJECTED') {
        return (
            <motion.div {...pageTransition} className="mx-auto max-w-xl px-4 py-12">
                <Card className="border-rose-500/30">
                    <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
                        <h2 className="text-xl font-bold text-rose-600 dark:text-rose-400">Application Not Approved</h2>
                        <p className="text-sm text-[var(--color-text-muted)]">
                            We are unable to approve your application at this time.
                        </p>
                    </CardContent>
                </Card>
            </motion.div>
        );
    }

    // --- ACTIVE State (Dashboard) ---
    const fullLink = `${window.location.origin}/?ref=${referralLink?.code}`;

    return (
        <motion.div
            {...pageTransition}
            className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8"
        >
            <PageHeader
                title="Ambassador Hub"
                description={`Welcome back, ${user?.first_name || 'Ambassador'}`}
                icon={Briefcase}
            />

            {/* Referral Link Card */}
            <Card className="border-[var(--color-primary)]/30 bg-gradient-to-br from-[var(--color-primary-soft)]/70 via-[var(--color-surface)] to-[var(--color-surface)]">
                <CardContent className="flex flex-col gap-4 p-6">
                    <div>
                        <h2 className="text-lg font-bold text-[var(--color-text)]">Your Invite Link</h2>
                        <p className="mt-1 text-sm text-[var(--color-text-muted)]">
                            Share this unique link with school administrators. When they sign up using your link, you&apos;ll earn a commission on their subscription.
                        </p>
                    </div>

                    <div className="flex flex-col gap-2.5 sm:flex-row">
                        <Input type="text" readOnly value={fullLink} className="flex-1 font-mono text-xs sm:text-sm" />
                        <Button variant="primary" onClick={() => handleCopy(fullLink)} className="gap-2">
                            <Copy size={16} />
                            <span>Copy Link</span>
                        </Button>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
                        <Activity size={15} className="text-[var(--color-primary)]" />
                        <span>
                            Link has been clicked <strong className="text-[var(--color-text)]">{referralLink?.clicks || 0} times</strong>
                        </span>
                    </div>
                </CardContent>
            </Card>

            {/* 4-column Stats Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                    title="Total Leads"
                    value={stats?.total_leads ?? 0}
                    icon={<Users size={20} />}
                    toneClass="bg-blue-500/15 text-blue-600 dark:text-blue-400"
                />
                <StatCard
                    title="Leads Pending"
                    value={stats?.leads_pending ?? 0}
                    icon={<Clock size={20} />}
                    toneClass="bg-amber-500/15 text-amber-600 dark:text-amber-400"
                />
                <StatCard
                    title="Leads Won"
                    value={stats?.leads_won ?? 0}
                    icon={<Briefcase size={20} />}
                    toneClass="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                />
                <StatCard
                    title="Earnings"
                    value={`GH₵${stats?.total_earnings || '0.00'}`}
                    isCurrency
                    icon={<DollarSign size={20} />}
                    toneClass="bg-indigo-500/15 text-indigo-600 dark:text-indigo-400"
                />
            </div>
        </motion.div>
    );
};

const StatCard = ({ title, value, isCurrency, icon, toneClass }) => (
    <Card>
        <CardContent className="flex flex-col gap-3 p-5">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${toneClass}`}>
                {icon}
            </div>
            <div>
                <h3 className="text-xs font-medium text-[var(--color-text-muted)]">{title}</h3>
                <p className={`mt-1 text-2xl font-bold ${isCurrency ? 'text-indigo-600 dark:text-indigo-400' : 'text-[var(--color-text)]'}`}>
                    {value}
                </p>
            </div>
        </CardContent>
    </Card>
);

export default AmbassadorDashboard;
