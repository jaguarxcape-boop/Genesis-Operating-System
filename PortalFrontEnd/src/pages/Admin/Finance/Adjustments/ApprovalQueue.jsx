import React, { useEffect, useState } from 'react';
import { useAdjustmentStore } from '../../../../store/adjustmentStore';
import { Link } from 'react-router-dom';
import {
    CheckCircle,
    XCircle,
    ArrowLeft,
    Clock,
    User,
    FileText
} from 'lucide-react';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { useTitle } from '../../../../hooks/useTitle';
import { PATHS } from '../../../../routes/paths';
import './Adjustments.css';

const ApprovalQueue = () => {
    useTitle('Approval Queue');
    const { adjustments, fetchAdjustments, approveAdjustment, rejectAdjustment } = useAdjustmentStore();
    const [actionLoading, setActionLoading] = useState(false);
    const [rejectNotes, setRejectNotes] = useState('');
    const [selectedAdjustment, setSelectedAdjustment] = useState(null);

    useEffect(() => {
        fetchAdjustments('PENDING_APPROVAL');
    }, []);

    const pendingAdjustments = (adjustments || []).filter(adj => adj && adj.status === 'PENDING_APPROVAL');

    const handleApprove = async (id) => {
        if (!window.confirm("Are you sure you want to approve and apply this adjustment?")) return;
        setActionLoading(true);
        try {
            await approveAdjustment(id);
            fetchAdjustments('PENDING_APPROVAL');
        } catch (err) {
            console.error('Approval failed:', err);
        } finally {
            setActionLoading(false);
        }
    };

    const handleReject = async () => {
        if (!selectedAdjustment) return;
        setActionLoading(true);
        try {
            await rejectAdjustment(selectedAdjustment, rejectNotes);
            setSelectedAdjustment(null);
            setRejectNotes('');
            fetchAdjustments('PENDING_APPROVAL');
        } catch (err) {
            console.error('Rejection failed:', err);
        } finally {
            setActionLoading(false);
        }
    };

    const formatCurrency = (amount) => {
        return new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS' }).format(amount);
    };

    return (
        <div className="container-premium">
            <div className="admin-header">
                <div>
                    <h1 className="admin-title u-text-white">Approval Queue</h1>
                    <p className="admin-subtitle">Review and approve pending financial adjustments.</p>
                </div>
                <Link to={PATHS.ADMIN.FINANCE_ADJUSTMENTS}>
                    <PremiumButton variant="secondary" size="sm">
                        <ArrowLeft size={14} style={{ marginRight: '0.5rem' }} />
                        Back to Adjustments
                    </PremiumButton>
                </Link>
            </div>

            {pendingAdjustments.length === 0 ? (
                <GlassCard>
                    <div className="adjustment-empty-state">
                        <CheckCircle size={40} />
                        <p>No pending adjustments to review.</p>
                    </div>
                </GlassCard>
            ) : (
                <div className="adjustment-queue-list">
                    {pendingAdjustments.map((adj) => (
                        <GlassCard key={adj.id}>
                            <div className="adjustment-queue-card-body">
                                <div className="adjustment-queue-card-header">
                                    <div>
                                        <div className="adjustment-queue-ref">
                                            <FileText size={14} />
                                            <span>{adj.adjustment_number}</span>
                                        </div>
                                        <div className="adjustment-queue-student">
                                            <User size={12} />
                                            <span>{adj.student_name} ({adj.student_account_number})</span>
                                        </div>
                                    </div>
                                    <span className="adjustment-status-pill pending">
                                        <Clock size={10} />
                                        Pending
                                    </span>
                                </div>

                                <div className="adjustment-detail-grid">
                                    <div>
                                        <span className="adjustment-detail-label">Type</span>
                                        <span className="adjustment-detail-value">{adj.adjustment_type_display || adj.adjustment_type}</span>
                                    </div>
                                    <div>
                                        <span className="adjustment-detail-label">Value</span>
                                        <span className="adjustment-detail-value">{adj.percentage ? `${adj.percentage}%` : formatCurrency(adj.amount)}</span>
                                    </div>
                                    <div>
                                        <span className="adjustment-detail-label">Requested By</span>
                                        <span className="adjustment-detail-value">{adj.requested_by_name || 'System'}</span>
                                    </div>
                                </div>

                                {adj.reason && (
                                    <div className="adjustment-reason-box">
                                        <span className="adjustment-detail-label">Reason</span>
                                        {adj.reason}
                                    </div>
                                )}

                                {selectedAdjustment === adj.id ? (
                                    <div className="adjustment-actions-column">
                                        <textarea
                                            className="premium-input-sm"
                                            placeholder="Reason for rejection (optional)..."
                                            value={rejectNotes}
                                            onChange={(e) => setRejectNotes(e.target.value)}
                                            rows={2}
                                            style={{ resize: 'vertical' }}
                                        />
                                        <div className="adjustment-actions-row">
                                            <PremiumButton variant="danger" size="sm" onClick={handleReject} loading={actionLoading}>
                                                <XCircle size={14} style={{ marginRight: '0.25rem' }} />
                                                Confirm Rejection
                                            </PremiumButton>
                                            <PremiumButton variant="secondary" size="sm" onClick={() => { setSelectedAdjustment(null); setRejectNotes(''); }}>
                                                Cancel
                                            </PremiumButton>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="adjustment-actions-row">
                                        <PremiumButton variant="primary" size="sm" onClick={() => handleApprove(adj.id)} disabled={actionLoading}>
                                            <CheckCircle size={14} style={{ marginRight: '0.25rem' }} />
                                            Approve & Apply
                                        </PremiumButton>
                                        <PremiumButton variant="secondary" size="sm" onClick={() => setSelectedAdjustment(adj.id)} disabled={actionLoading}>
                                            <XCircle size={14} style={{ marginRight: '0.25rem' }} />
                                            Reject
                                        </PremiumButton>
                                    </div>
                                )}
                            </div>
                        </GlassCard>
                    ))}
                </div>
            )}
        </div>
    );
};

export default ApprovalQueue;
