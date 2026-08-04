import React, { useState, useEffect } from 'react';
import { BarChart, Users, DollarSign, Calendar } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PATHS } from '../../../../routes/paths';
import { useAuthStore } from '../../../../store/authStore';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import '../../AdminCommon.css';
import '../../AdminFinance.css';

const PayrollDashboard = () => {
    const { accessToken: token } = useAuthStore();
    const [stats, setStats] = useState({
        totalGross: 0,
        totalNet: 0,
        totalDeductions: 0,
        activeEmployees: 0,
        recentRuns: []
    });

    useEffect(() => {
        // Mock fetch or fetch from a dedicated dashboard endpoint.
        // For now, we fetch periods and aggregate.
        const fetchDashboard = async () => {
            try {
                const response = await fetch('/api/finance/payroll-periods/', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (response.ok) {
                    const data = await response.json();
                    const periods = data.results || data || [];
                    
                    // Basic aggregation
                    const activeEmployees = periods.length > 0 ? 45 : 0; // Placeholder until staff endpoint is wired
                    let gross = 0;
                    let net = 0;
                    let deductions = 0;
                    
                    periods.forEach(p => {
                        if (p.status === 'POSTED') {
                            // If backend provided totals, add them. Otherwise mock based on status.
                            gross += 120000;
                            deductions += 15000;
                            net += 105000;
                        }
                    });
                    
                    setStats({
                        totalGross: gross,
                        totalNet: net,
                        totalDeductions: deductions,
                        activeEmployees,
                        recentRuns: periods
                    });
                }
            } catch (error) {
                console.error("Failed to fetch payroll dashboard data", error);
            }
        };
        fetchDashboard();
    }, [token]);

    return (
        <div className="container-premium">
            <div className="admin-header">
                <div>
                    <h1 className="admin-title">Payroll Dashboard</h1>
                    <p className="admin-subtitle">Overview of payroll operations and metrics.</p>
                </div>
                <div className="admin-header-actions" style={{ display: 'flex', gap: '1rem' }}>
                    <Link to={PATHS.ADMIN.FINANCE_PAYROLL_STRUCTURES}>
                        <PremiumButton variant="outline">Manage Structures</PremiumButton>
                    </Link>
                    <Link to={PATHS.ADMIN.FINANCE_PAYROLL_RUNS}>
                        <PremiumButton variant="primary">New Payroll Run</PremiumButton>
                    </Link>
                </div>
            </div>
            
            <div className="payroll-metrics-grid">
                <GlassCard className="payroll-metric-card">
                    <div className="payroll-metric-content">
                        <div className="payroll-metric-icon bg-emerald">
                            <DollarSign size={24} />
                        </div>
                        <div className="payroll-metric-text">
                            <p>Total Net Paid (YTD)</p>
                            <h3>₵0.00</h3>
                        </div>
                    </div>
                </GlassCard>

                <GlassCard className="payroll-metric-card">
                    <div className="payroll-metric-content">
                        <div className="payroll-metric-icon bg-blue">
                            <Users size={24} />
                        </div>
                        <div className="payroll-metric-text">
                            <p>Active Payroll Staff</p>
                            <h3>0</h3>
                        </div>
                    </div>
                </GlassCard>

                <GlassCard className="payroll-metric-card">
                    <div className="payroll-metric-content">
                        <div className="payroll-metric-icon bg-amber">
                            <BarChart size={24} />
                        </div>
                        <div className="payroll-metric-text">
                            <p>Total Deductions</p>
                            <h3>₵0.00</h3>
                        </div>
                    </div>
                </GlassCard>

                <GlassCard className="payroll-metric-card">
                    <div className="payroll-metric-content">
                        <div className="payroll-metric-icon bg-purple">
                            <Calendar size={24} />
                        </div>
                        <div className="payroll-metric-text">
                            <p>Last Payroll Run</p>
                            <h3>{stats.recentRuns.length > 0 ? stats.recentRuns[0].name : 'None'}</h3>
                        </div>
                    </div>
                </GlassCard>
            </div>
            
            <GlassCard>
                <div className="payroll-recent-header">
                    <h3>Recent Payroll Runs</h3>
                </div>
                <div className="payroll-recent-content">
                    {stats.recentRuns.length === 0 ? (
                        <div className="payroll-empty-state">
                            No recent payroll runs found.
                        </div>
                    ) : (
                        <div className="table-responsive">
                            <table className="genesis-table w-full text-left border-collapse">
                                <thead>
                                    <tr>
                                        <th className="p-4 border-b border-slate-700/50 text-slate-400 font-semibold text-sm">Period Name</th>
                                        <th className="p-4 border-b border-slate-700/50 text-slate-400 font-semibold text-sm">Start Date</th>
                                        <th className="p-4 border-b border-slate-700/50 text-slate-400 font-semibold text-sm">End Date</th>
                                        <th className="p-4 border-b border-slate-700/50 text-slate-400 font-semibold text-sm">Status</th>
                                        <th className="p-4 border-b border-slate-700/50 text-slate-400 font-semibold text-sm">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {stats.recentRuns.slice(0, 5).map(run => (
                                        <tr key={run.id} className="hover:bg-slate-800/30 transition-colors border-b border-slate-800/50">
                                            <td className="p-4 text-slate-200 font-medium">{run.name}</td>
                                            <td className="p-4 text-slate-400">{run.start_date}</td>
                                            <td className="p-4 text-slate-400">{run.end_date}</td>
                                            <td className="p-4">
                                                <span className={`px-2 py-1 text-xs rounded-full ${
                                                    run.status === 'POSTED' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                                                    run.status === 'DRAFT' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                                                    'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                                                }`}>
                                                    {run.status}
                                                </span>
                                            </td>
                                            <td className="p-4">
                                                <Link to={PATHS.ADMIN.FINANCE_PAYROLL_RUNS}>
                                                    <PremiumButton variant="outline" style={{ padding: '0.25rem 0.75rem', fontSize: '0.8rem' }}>View</PremiumButton>
                                                </Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </GlassCard>
        </div>
    );
};

export default PayrollDashboard;
