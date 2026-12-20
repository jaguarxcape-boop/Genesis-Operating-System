import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { FileText, Download } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { API_BASE_URL } from '../../../api/config';
import {
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    EmptyState,
    PageHeader,
} from '../../../components/ui';
import { pageTransition } from '../../../motion/presets';
import { useSound } from '../../../hooks/useSound';

const MyPayslips = () => {
    const { accessToken: token } = useAuthStore();
    const { play } = useSound();
    const [payslips, setPayslips] = useState([]);

    useEffect(() => {
        const fetchPayslips = async () => {
            try {
                // The backend PayrollItemViewSet filters this to just the logged-in user's payslips
                const response = await fetch(`${API_BASE_URL}/finance/payroll-items/`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (response.ok) {
                    const data = await response.json();
                    setPayslips(data.results || []);
                }
            } catch (error) {
                console.error("Failed to fetch payslips", error);
            }
        };
        fetchPayslips();
    }, [token]);

    return (
        <motion.div
            {...pageTransition}
            className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8"
        >
            <PageHeader
                title="My Payslips"
                description="Review your monthly salary statements and employment payment history."
                icon={FileText}
            />

            <Card>
                <CardHeader>
                    <CardTitle>Employment Records</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    {payslips.length === 0 ? (
                        <div className="p-8">
                            <EmptyState
                                icon={FileText}
                                title="No payslips found for your account"
                                description="If you believe this is an error, please contact Human Resources."
                            />
                        </div>
                    ) : (
                        <div className="divide-y divide-[var(--color-border)]">
                            {payslips.map(payslip => (
                                <div
                                    key={payslip.id}
                                    className="flex flex-col items-start justify-between gap-4 p-6 transition-colors hover:bg-[var(--color-surface-subtle)]/50 sm:flex-row sm:items-center"
                                >
                                    <div>
                                        <h3 className="text-base font-bold text-[var(--color-text)]">
                                            {payslip.period_month} {payslip.period_year}
                                        </h3>
                                        <div className="mt-1.5 flex flex-wrap items-center gap-4 text-sm text-[var(--color-text-muted)]">
                                            <span>
                                                Net Pay:{' '}
                                                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                                    ₵{payslip.net_salary}
                                                </span>
                                            </span>
                                            <span>Gross: ₵{payslip.gross_salary}</span>
                                        </div>
                                    </div>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => play('tap')}
                                        className="gap-2"
                                    >
                                        <Download size={16} />
                                        <span>Download PDF</span>
                                    </Button>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>
        </motion.div>
    );
};

export default MyPayslips;
