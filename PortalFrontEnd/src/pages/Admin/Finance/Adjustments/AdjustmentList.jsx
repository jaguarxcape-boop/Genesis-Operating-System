import React, { useEffect, useState } from 'react';
import { useAdjustmentStore } from '../../../../store/adjustmentStore';
import { Link } from 'react-router-dom';
import { 
    FileText, 
    PlusCircle, 
    CheckCircle, 
    XCircle, 
    Clock, 
    Search,
    Filter
} from 'lucide-react';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { useTitle } from '../../../../hooks/useTitle';
import { PATHS } from '../../../../routes/paths';

const STATUS_STYLES = {
    PENDING_APPROVAL: { color: '#f59e0b', label: 'Pending' },
    APPROVED: { color: '#22c55e', label: 'Approved' },
    APPLIED: { color: '#22c55e', label: 'Applied' },
    REJECTED: { color: '#ef4444', label: 'Rejected' },
    CANCELLED: { color: '#94a3b8', label: 'Cancelled' },
    DRAFT: { color: '#94a3b8', label: 'Draft' },
};

const AdjustmentList = () => {
    useTitle('Financial Adjustments');
    const { adjustments, fetchAdjustments, loading, error } = useAdjustmentStore();
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');

    useEffect(() => {
        fetchAdjustments();
    }, []);

    const formatCurrency = (amount) => {
        return new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS' }).format(amount);
    };

    const filteredAdjustments = adjustments.filter(adj => {
        const matchesSearch = 
            (adj.adjustment_number || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (adj.student_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (adj.reason || '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'ALL' || adj.status === statusFilter;
        return matchesSearch && matchesStatus;
    });

    return (
        <div className="container-premium">
            <div className="admin-header">
                <div>
                    <h1 className="admin-title u-text-white">Financial Adjustments</h1>
                    <p className="admin-subtitle">Manage scholarships, discounts, and waivers.</p>
                </div>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <Link to={PATHS.ADMIN.FINANCE_ADJUSTMENTS + '/queue'}>
                        <PremiumButton variant="secondary" size="sm">
                            <CheckCircle size={14} style={{ marginRight: '0.5rem' }} />
                            Approval Queue
                        </PremiumButton>
                    </Link>
                    <Link to={PATHS.ADMIN.FINANCE_ADJUSTMENTS + '/create'}>
                        <PremiumButton variant="primary" size="sm">
                            <PlusCircle size={14} style={{ marginRight: '0.5rem' }} />
                            New Adjustment
                        </PremiumButton>
                    </Link>
                </div>
            </div>

            <GlassCard>
                <div style={{ padding: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                    <div style={{ position: 'relative', width: '16rem' }}>
                        <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
                        <input
                            type="text"
                            placeholder="Search adjustments..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="premium-input-sm"
                            style={{ paddingLeft: '2.25rem', width: '100%' }}
                        />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Filter size={14} style={{ opacity: 0.5 }} />
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="premium-input-sm"
                        >
                            <option value="ALL">All Statuses</option>
                            <option value="PENDING_APPROVAL">Pending Approval</option>
                            <option value="APPLIED">Applied</option>
                            <option value="REJECTED">Rejected</option>
                        </select>
                    </div>
                </div>

                {error && (
                    <div style={{ padding: '1rem', background: 'rgba(239,68,68,0.1)', color: '#ef4444', borderBottom: '1px solid rgba(239,68,68,0.2)' }}>
                        {error}
                    </div>
                )}

                <div style={{ overflowX: 'auto' }}>
                    <table className="premium-table" style={{ width: '100%' }}>
                        <thead>
                            <tr>
                                <th>Reference</th>
                                <th>Student</th>
                                <th>Type</th>
                                <th>Value</th>
                                <th>Status</th>
                                <th>Date</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading && adjustments.length === 0 ? (
                                <tr>
                                    <td colSpan="6" style={{ textAlign: 'center', padding: '2rem', opacity: 0.5 }}>
                                        Loading adjustments...
                                    </td>
                                </tr>
                            ) : filteredAdjustments.length === 0 ? (
                                <tr>
                                    <td colSpan="6" style={{ textAlign: 'center', padding: '2rem', opacity: 0.5 }}>
                                        No adjustments found matching your criteria.
                                    </td>
                                </tr>
                            ) : (
                                filteredAdjustments.map((adj) => (
                                    <tr key={adj.id}>
                                        <td>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                <FileText size={14} style={{ opacity: 0.4 }} />
                                                <span style={{ fontWeight: 500 }}>{adj.adjustment_number}</span>
                                            </div>
                                        </td>
                                        <td>
                                            <div style={{ fontWeight: 500 }}>{adj.student_name}</div>
                                            <div style={{ fontSize: '0.75rem', opacity: 0.5 }}>{adj.student_account_number}</div>
                                        </td>
                                        <td style={{ opacity: 0.7 }}>{adj.adjustment_type_display || adj.adjustment_type}</td>
                                        <td style={{ fontWeight: 500 }}>
                                            {adj.percentage ? `${adj.percentage}%` : formatCurrency(adj.amount)}
                                        </td>
                                        <td>
                                            <span style={{
                                                padding: '0.25rem 0.625rem',
                                                borderRadius: '999px',
                                                fontSize: '0.7rem',
                                                fontWeight: 600,
                                                background: `${(STATUS_STYLES[adj.status] || STATUS_STYLES.DRAFT).color}22`,
                                                color: (STATUS_STYLES[adj.status] || STATUS_STYLES.DRAFT).color,
                                                textTransform: 'uppercase',
                                                letterSpacing: '0.04em'
                                            }}>
                                                {(STATUS_STYLES[adj.status] || STATUS_STYLES.DRAFT).label}
                                            </span>
                                        </td>
                                        <td style={{ opacity: 0.7 }}>
                                            {new Date(adj.effective_date).toLocaleDateString()}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </GlassCard>
        </div>
    );
};

export default AdjustmentList;
