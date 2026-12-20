import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { adminGetSecurityLogs } from '../../api/admin/system';
import { Shield, Search, AlertCircle } from 'lucide-react';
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

export default function AdminSecurityLogs() {
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [eventType, setEventType] = useState('');
    const [pagination, setPagination] = useState({
        count: 0,
        next: null,
        previous: null,
        currentPage: 1,
    });

    const fetchLogs = async (page = 1) => {
        setLoading(true);
        setError(null);
        try {
            const params = { page };
            if (searchTerm) params.search = searchTerm;
            if (eventType) params.event_type = eventType;

            const data = await adminGetSecurityLogs(params);
            setLogs(data.results || data);
            setPagination({
                count: data.count || 0,
                next: data.next,
                previous: data.previous,
                currentPage: page,
            });
        } catch (err) {
            console.error('Failed to fetch security logs:', err);
            setError('Failed to load security logs. You may not have the required permissions.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            fetchLogs(1);
        }, 500);
        return () => clearTimeout(timeoutId);
    }, [searchTerm, eventType]);

    const handleNextPage = () => {
        if (pagination.next) fetchLogs(pagination.currentPage + 1);
    };

    const handlePrevPage = () => {
        if (pagination.previous) fetchLogs(pagination.currentPage - 1);
    };

    const formatDate = (dateStr) => {
        return new Date(dateStr).toLocaleString('en-GB', {
            day: '2-digit', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit', second: '2-digit'
        });
    };

    const getOutcomeVariant = (outcome = '') => {
        const lower = outcome.toLowerCase();
        if (lower === 'success' || lower === 'allowed') return 'success';
        if (lower === 'failure' || lower === 'denied' || lower === 'blocked') return 'danger';
        return 'warning';
    };

    return (
        <motion.div
            {...pageTransition}
            className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8"
        >
            <PageHeader
                title="System Security Logs"
                description="Immutable audit trail of authentication and security events across the tenant."
                icon={Shield}
            />

            <Card>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1">
                        <Search
                            size={16}
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                        />
                        <Input
                            type="text"
                            placeholder="Search by username, email, or description..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-9"
                        />
                    </div>
                    <select
                        value={eventType}
                        onChange={(e) => setEventType(e.target.value)}
                        className="h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/40"
                    >
                        <option value="">All Event Types</option>
                        <option value="LOGIN">Login</option>
                        <option value="LOGOUT">Logout</option>
                        <option value="LOCKOUT">Lockout</option>
                        <option value="PASSWORD_CHANGE">Password Change</option>
                        <option value="PASSWORD_RESET">Password Reset</option>
                        <option value="IDENTITY_CHANGE">Identity Change</option>
                        <option value="FAILURE">Failure</option>
                    </select>
                </CardContent>
            </Card>

            {error ? (
                <Card>
                    <CardContent className="p-8">
                        <EmptyState icon={AlertCircle} title="Access Error" description={error} />
                    </CardContent>
                </Card>
            ) : loading && logs.length === 0 ? (
                <div className="flex flex-col gap-3">
                    <Skeleton className="h-12 w-full rounded-xl" />
                    <Skeleton className="h-12 w-full rounded-xl" />
                    <Skeleton className="h-12 w-full rounded-xl" />
                </div>
            ) : (
                <Card className="overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-sm">
                            <thead>
                                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-left text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                                    <th className="px-4 py-3">Timestamp</th>
                                    <th className="px-4 py-3">Event Type</th>
                                    <th className="px-4 py-3">Outcome</th>
                                    <th className="px-4 py-3">User / Identifier</th>
                                    <th className="px-4 py-3">IP Address</th>
                                    <th className="px-4 py-3">Description</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--color-border)]">
                                {logs.length > 0 ? (
                                    logs.map((log) => (
                                        <tr key={log.id} className="hover:bg-[var(--color-surface-subtle)]/50">
                                            <td className="whitespace-nowrap px-4 py-3 text-xs text-[var(--color-text-muted)]">
                                                {formatDate(log.created_at)}
                                            </td>
                                            <td className="px-4 py-3">
                                                <Badge variant="neutral">{log.event_type}</Badge>
                                            </td>
                                            <td className="px-4 py-3">
                                                <Badge variant={getOutcomeVariant(log.outcome)}>{log.outcome}</Badge>
                                            </td>
                                            <td className="px-4 py-3">
                                                {log.user_name ? (
                                                    <div>
                                                        <strong className="text-[var(--color-text)]">{log.user_name}</strong>
                                                        <div className="text-xs text-[var(--color-text-muted)]">
                                                            {log.identifier}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span className="text-[var(--color-text)]">{log.identifier}</span>
                                                )}
                                            </td>
                                            <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[var(--color-text-muted)]">
                                                {log.ip_address || 'N/A'}
                                            </td>
                                            <td className="px-4 py-3 text-[var(--color-text)]">{log.description}</td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan="6" className="px-4 py-12 text-center text-sm text-[var(--color-text-muted)]">
                                            No security logs found matching your criteria.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--color-border)] px-4 py-3 text-xs text-[var(--color-text-muted)] sm:flex-row">
                        <div>
                            Showing page <strong className="text-[var(--color-text)]">{pagination.currentPage}</strong> (Total records:{' '}
                            <strong className="text-[var(--color-text)]">{pagination.count}</strong>)
                        </div>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handlePrevPage}
                                disabled={!pagination.previous || loading}
                            >
                                Previous
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleNextPage}
                                disabled={!pagination.next || loading}
                            >
                                Next
                            </Button>
                        </div>
                    </div>
                </Card>
            )}
        </motion.div>
    );
}
