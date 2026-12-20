import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Briefcase, Building, Layers, ShieldCheck, Clock, Users, ShieldAlert, Search, Filter, AlertCircle } from 'lucide-react';
import {
    Badge,
    Card,
    CardContent,
    EmptyState,
    Input,
    PageHeader,
    Skeleton,
} from '../../components/ui';
import { pageTransition } from '../../motion/presets';

const AmbassadorLeads = () => {
    const [leads, setLeads] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Filter & Sort State
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [sortOption, setSortOption] = useState('NAME_ASC');

    useEffect(() => {
        const fetchLeads = async () => {
            try {
                const token = sessionStorage.getItem('accessToken');
                const res = await fetch('/api/ambassadors/leads/', {
                    headers: {
                        'Authorization': `Bearer ${token}`
                    }
                });
                if (!res.ok) throw new Error('Failed to fetch leads');
                const data = await res.json();

                if (data.results) {
                    setLeads(data.results);
                } else if (Array.isArray(data)) {
                    setLeads(data);
                }
            } catch (err) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        };

        fetchLeads();
    }, []);

    const getStatusDetails = (status) => {
        switch (status) {
            case 'PENDING':
                return { label: 'Pending Review', variant: 'warning', icon: <Clock size={12} /> };
            case 'CONTACTED':
                return { label: 'Contacted', variant: 'primary', icon: <Briefcase size={12} /> };
            case 'READY_FOR_APPROVAL':
                return { label: 'Ready for Approval', variant: 'primary', icon: <ShieldCheck size={12} /> };
            case 'APPROVED':
                return { label: 'Won', variant: 'success', icon: <ShieldCheck size={12} /> };
            case 'REJECTED':
                return { label: 'Lost', variant: 'danger', icon: <ShieldAlert size={12} /> };
            default:
                return { label: status, variant: 'neutral', icon: null };
        }
    };

    const getLevelDisplay = (level) => {
        const levels = {
            'early_childhood': 'Pre-School',
            'primary': 'Primary Only',
            'jhs': 'Junior High Only',
            'basic': 'Basic School'
        };
        return levels[level] || level;
    };

    if (loading) {
        return (
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
                <Skeleton className="h-16 w-64 rounded-xl" />
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Skeleton className="h-20 rounded-xl" />
                    <Skeleton className="h-20 rounded-xl" />
                    <Skeleton className="h-20 rounded-xl" />
                    <Skeleton className="h-20 rounded-xl" />
                </div>
                <Skeleton className="h-72 w-full rounded-xl" />
            </div>
        );
    }

    if (error) {
        return (
            <div className="mx-auto max-w-xl px-4 py-12">
                <EmptyState icon={AlertCircle} title="Unable to load leads" description={error} />
            </div>
        );
    }

    // Derived Analytics
    const totalLeads = leads.length;
    const pendingLeads = leads.filter(l => l.status === 'PENDING').length;
    const wonLeads = leads.filter(l => l.status === 'APPROVED').length;
    const lostLeads = leads.filter(l => l.status === 'REJECTED').length;

    // Filter and Sort Logic
    const filteredAndSortedLeads = leads.filter(lead => {
        const matchesSearch = lead.school_name.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesStatus = statusFilter === 'ALL' || lead.status === statusFilter;
        return matchesSearch && matchesStatus;
    }).sort((a, b) => {
        if (sortOption === 'NAME_ASC') {
            return a.school_name.localeCompare(b.school_name);
        } else if (sortOption === 'NAME_DESC') {
            return b.school_name.localeCompare(a.school_name);
        } else if (sortOption === 'STATUS') {
            return a.status.localeCompare(b.status);
        }
        return 0;
    });

    const selectClass =
        'h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/40';

    return (
        <motion.div
            {...pageTransition}
            className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8"
        >
            <PageHeader
                title="My Referred Leads"
                description="Track the status of schools that signed up using your link."
                icon={Users}
            />

            {/* Analytics Overview */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Card>
                    <CardContent className="flex flex-col gap-1 p-4">
                        <span className="text-2xl font-bold text-[var(--color-text)]">{totalLeads}</span>
                        <span className="text-xs text-[var(--color-text-muted)]">Total Leads</span>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="flex flex-col gap-1 p-4">
                        <span className="text-2xl font-bold text-amber-600 dark:text-amber-400">{pendingLeads}</span>
                        <span className="text-xs text-[var(--color-text-muted)]">Pending</span>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="flex flex-col gap-1 p-4">
                        <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{wonLeads}</span>
                        <span className="text-xs text-[var(--color-text-muted)]">Won</span>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="flex flex-col gap-1 p-4">
                        <span className="text-2xl font-bold text-rose-600 dark:text-rose-400">{lostLeads}</span>
                        <span className="text-xs text-[var(--color-text-muted)]">Lost</span>
                    </CardContent>
                </Card>
            </div>

            {/* Controls Row */}
            <Card>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1">
                        <Search
                            size={16}
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                        />
                        <Input
                            type="text"
                            placeholder="Search schools..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-9"
                        />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1.5">
                            <Filter size={15} className="text-[var(--color-text-muted)]" />
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className={selectClass}
                            >
                                <option value="ALL">All Statuses</option>
                                <option value="PENDING">Pending Review</option>
                                <option value="CONTACTED">Contacted</option>
                                <option value="READY_FOR_APPROVAL">Ready for Approval</option>
                                <option value="APPROVED">Won</option>
                                <option value="REJECTED">Lost</option>
                            </select>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="text-xs text-[var(--color-text-muted)]">Sort:</span>
                            <select
                                value={sortOption}
                                onChange={(e) => setSortOption(e.target.value)}
                                className={selectClass}
                            >
                                <option value="NAME_ASC">Name (A-Z)</option>
                                <option value="NAME_DESC">Name (Z-A)</option>
                                <option value="STATUS">Status</option>
                            </select>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card className="overflow-hidden">
                {filteredAndSortedLeads.length === 0 ? (
                    <CardContent className="p-8">
                        <EmptyState
                            icon={Users}
                            title="No leads found"
                            description={
                                leads.length === 0
                                    ? 'Share your referral link from the dashboard to start earning commissions when schools sign up.'
                                    : 'Try adjusting your search or filter criteria.'
                            }
                        />
                    </CardContent>
                ) : (
                    <>
                        {/* Desktop Table View */}
                        <div className="hidden overflow-x-auto sm:block">
                            <table className="w-full border-collapse text-sm">
                                <thead>
                                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-left text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                                        <th className="px-6 py-3">School Information</th>
                                        <th className="px-6 py-3">Institution Level</th>
                                        <th className="px-6 py-3">Current Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--color-border)]">
                                    {filteredAndSortedLeads.map((lead) => {
                                        const statusDetails = getStatusDetails(lead.status);
                                        return (
                                            <tr key={lead.uuid} className="hover:bg-[var(--color-surface-subtle)]/50">
                                                <td className="px-6 py-3.5">
                                                    <div className="flex items-center gap-3">
                                                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                                                            <Building size={15} />
                                                        </div>
                                                        <span className="font-semibold text-[var(--color-text)]">{lead.school_name}</span>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-3.5">
                                                    <div className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
                                                        <Layers size={14} className="opacity-60" />
                                                        <span>{getLevelDisplay(lead.institution_level)}</span>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-3.5">
                                                    <Badge variant={statusDetails.variant} className="gap-1">
                                                        {statusDetails.icon}
                                                        <span>{statusDetails.label}</span>
                                                    </Badge>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile List View */}
                        <div className="divide-y divide-[var(--color-border)] sm:hidden">
                            {filteredAndSortedLeads.map((lead) => {
                                const statusDetails = getStatusDetails(lead.status);
                                return (
                                    <div key={lead.uuid} className="flex flex-col gap-2 p-4">
                                        <div className="flex items-center gap-2.5">
                                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                                                <Building size={15} />
                                            </div>
                                            <span className="font-semibold text-[var(--color-text)]">{lead.school_name}</span>
                                        </div>
                                        <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
                                            <div className="flex items-center gap-1.5">
                                                <Layers size={13} className="opacity-60" />
                                                <span>{getLevelDisplay(lead.institution_level)}</span>
                                            </div>
                                            <Badge variant={statusDetails.variant} className="gap-1">
                                                {statusDetails.icon}
                                                <span>{statusDetails.label}</span>
                                            </Badge>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </>
                )}
            </Card>
        </motion.div>
    );
};

export default AmbassadorLeads;
