import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Wallet, CheckCircle, Clock, XCircle, Coins } from 'lucide-react';
import {
    Badge,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    EmptyState,
    PageHeader,
    Skeleton,
} from '../../components/ui';
import { pageTransition } from '../../motion/presets';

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
                <Badge variant="success" className="gap-1">
                    <CheckCircle size={12} /> Cleared
                </Badge>
            );
        }
        if (status === 'VOID') {
            return (
                <Badge variant="danger" className="gap-1">
                    <XCircle size={12} /> Void
                </Badge>
            );
        }
        return (
            <Badge variant="warning" className="gap-1">
                <Clock size={12} /> Pending
            </Badge>
        );
    };

    const totalBalance = commissions.reduce((sum, comm) => sum + parseFloat(comm.amount || 0), 0).toFixed(2);
    const clearedBalance = commissions.filter(c => c.status === 'CLEARED').reduce((sum, c) => sum + parseFloat(c.amount || 0), 0).toFixed(2);

    return (
        <motion.div
            {...pageTransition}
            className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8"
        >
            <PageHeader
                title="My Wallet"
                description="Track your earnings and payout history."
                icon={Wallet}
            />

            {/* Wallet Summary Card */}
            <Card className="relative overflow-hidden border-[var(--color-primary)]/30 bg-gradient-to-br from-[var(--color-primary-soft)] via-[var(--color-surface)] to-[var(--color-surface)]">
                <div className="pointer-events-none absolute -right-4 -top-4 text-[var(--color-primary)] opacity-10">
                    <Wallet size={120} />
                </div>
                <CardContent className="relative flex flex-col gap-2 p-6">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-primary)]">
                        <Coins size={18} />
                        <span>Total Earnings</span>
                    </div>
                    <div className="text-3xl font-bold tracking-tight text-[var(--color-text)] sm:text-4xl">
                        GH₵{totalBalance}
                    </div>
                    <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckCircle size={15} /> GH₵{clearedBalance} Cleared for Payout
                    </p>
                </CardContent>
            </Card>

            {/* Transactions Table */}
            <Card>
                <CardHeader>
                    <CardTitle>Transaction History</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    {loading ? (
                        <div className="flex flex-col gap-3 p-6">
                            <Skeleton className="h-12 w-full rounded-lg" />
                            <Skeleton className="h-12 w-full rounded-lg" />
                            <Skeleton className="h-12 w-full rounded-lg" />
                        </div>
                    ) : error ? (
                        <div className="p-6">
                            <EmptyState
                                icon={XCircle}
                                title="Unable to load wallet"
                                description={error}
                            />
                        </div>
                    ) : commissions.length === 0 ? (
                        <div className="p-8">
                            <EmptyState
                                icon={Wallet}
                                title="No Commissions Yet"
                                description="Share your referral link with schools and watch your earnings grow here!"
                            />
                        </div>
                    ) : (
                        <>
                            {/* Mobile Stacked Cards View */}
                            <div className="divide-y divide-[var(--color-border)] sm:hidden">
                                {commissions.map((comm) => (
                                    <div key={comm.id} className="flex flex-col gap-2 p-4">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-semibold text-[var(--color-text)]">
                                                {comm.lead_name || 'Unknown Lead'}
                                            </span>
                                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                                +GH₵{comm.amount}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                                            <span>
                                                {new Date(comm.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                                            </span>
                                            {renderStatusBadge(comm.status)}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Desktop Table View */}
                            <div className="hidden overflow-x-auto sm:block">
                                <table className="w-full border-collapse text-sm">
                                    <thead>
                                        <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-left text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                                            <th className="px-6 py-3">Date</th>
                                            <th className="px-6 py-3">Lead / School</th>
                                            <th className="px-6 py-3">Amount</th>
                                            <th className="px-6 py-3 text-right">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--color-border)]">
                                        {commissions.map((comm) => (
                                            <tr key={comm.id} className="hover:bg-[var(--color-surface-subtle)]/50">
                                                <td className="px-6 py-3.5 text-[var(--color-text-muted)]">
                                                    {new Date(comm.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                                                </td>
                                                <td className="px-6 py-3.5 font-medium text-[var(--color-text)]">
                                                    {comm.lead_name || 'Unknown Lead'}
                                                </td>
                                                <td className="px-6 py-3.5 font-semibold text-emerald-600 dark:text-emerald-400">
                                                    +GH₵{comm.amount}
                                                </td>
                                                <td className="px-6 py-3.5 text-right">
                                                    {renderStatusBadge(comm.status)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                </CardContent>
            </Card>
        </motion.div>
    );
};

export default AmbassadorWallet;
