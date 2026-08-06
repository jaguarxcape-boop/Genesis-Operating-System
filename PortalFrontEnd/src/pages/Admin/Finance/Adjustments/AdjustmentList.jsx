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
import './Adjustments.css';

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

    const filteredAdjustments = (adjustments || []).filter(adj => {
        if (!adj) return false;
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
                <div className="adjustment-actions-row">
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
                <div className="adjustment-toolbar">
                    <div className="adjustment-toolbar-search">
                        <Search size={14} className="search-icon" />
                        <input
                            type="text"
                            placeholder="Search adjustments..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="premium-input-sm"
                        />
                    </div>
                    <div className="adjustment-toolbar-filter">
                        <Filter size={14} className="filter-icon" />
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
                    <div className="adjustment-alert error">
                        {error}
                    </div>
                )}

                <div className="premium-table-scroll">
                    <table className="premium-table">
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
                                    <td colSpan="6" className="adjustment-cell-center">
                                        Loading adjustments...
                                    </td>
                                </tr>
                            ) : filteredAdjustments.length === 0 ? (
                                <tr>
                                    <td colSpan="6" className="adjustment-cell-center">
                                        No adjustments found matching your criteria.
                                    </td>
                                </tr>
                            ) : (
                                filteredAdjustments.map((adj) => (
                                    <tr key={adj.id}>
                                        <td>
                                            <div className="adjustment-reference">
                                                <FileText size={14} />
                                                <span>{adj.adjustment_number}</span>
                                            </div>
                                        </td>
                                        <td>
                                            <div className="adjustment-student-name">{adj.student_name}</div>
                                            <div className="adjustment-student-account">{adj.student_account_number}</div>
                                        </td>
                                        <td className="adjustment-muted">{adj.adjustment_type_display || adj.adjustment_type}</td>
                                        <td className="adjustment-value">
                                            {adj.percentage ? `${adj.percentage}%` : formatCurrency(adj.amount)}
                                        </td>
                                        <td>
                                            <span className={`adjustment-status-pill ${(adj.status || 'DRAFT').toLowerCase()}`}>
                                                {(STATUS_STYLES[adj.status] || STATUS_STYLES.DRAFT).label}
                                            </span>
                                        </td>
                                        <td className="adjustment-muted">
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
