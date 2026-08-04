import React, { useEffect, useState } from 'react';
import { useAdjustmentStore } from '../../../../store/adjustmentStore';
import { Link } from 'react-router-dom';
import { 
    CheckCircle, 
    XCircle, 
    ArrowLeft,
    Clock,
    User,
    FileText,
    AlertCircle
} from 'lucide-react';
import GlassCard from '../../../../components/Common/GlassCard';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { useTitle } from '../../../../hooks/useTitle';
import { PATHS } from '../../../../routes/paths';

const ApprovalQueue = () => {
    useTitle('Approval Queue');
    const { adjustments, fetchAdjustments, approveAdjustment, rejectAdjustment, loading } = useAdjustmentStore();
    const [actionLoading, setActionLoading] = useState(false);
    const [rejectNotes, setRejectNotes] = useState('');
    const [selectedAdjustment, setSelectedAdjustment] = useState(null);

    useEffect(() => {
        fetchAdjustments('PENDING_APPROVAL');
    }, []);

    const pendingAdjustments = adjustments.filter(adj => adj.status === 'PENDING_APPROVAL');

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
                    <div style={{ padding: '3rem', textAlign: 'center', opacity: 0.5 }}>
                        <CheckCircle size={40} style={{ marginBottom: '1rem', opacity: 0.3 }} />
                        <p>No pending adjustments to review.</p>
                    </div>
                </GlassCard>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {pendingAdjustments.map((adj) => (
                        <GlassCard key={adj.id}>
                            <div style={{ padding: '1.25rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                                            <FileText size={14} style={{ opacity: 0.4 }} />
                                            <span style={{ fontWeight: 600 }}>{adj.adjustment_number}</span>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', opacity: 0.7 }}>
                                            <User size={12} />
                                            <span>{adj.student_name} ({adj.student_account_number})</span>
                                        </div>
                                    </div>
                                    <span style={{
                                        padding: '0.25rem 0.625rem',
                                        borderRadius: '999px',
                                        fontSize: '0.7rem',
                                        fontWeight: 600,
                                        background: 'rgba(245,158,11,0.15)',
                                        color: '#f59e0b',
                                        textTransform: 'uppercase',
                                        letterSpacing: '0.04em'
                                    }}>
                                        <Clock size={10} style={{ marginRight: '0.25rem', display: 'inline' }} />
                                        Pending
                                    </span>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginBottom: '1rem', fontSize: '0.875rem' }}>
                                    <div>
                                        <span style={{ opacity: 0.5, display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>Type</span>
                                        <span style={{ fontWeight: 500 }}>{adj.adjustment_type_display || adj.adjustment_type}</span>
                                    </div>
                                    <div>
                                        <span style={{ opacity: 0.5, display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>Value</span>
                                        <span style={{ fontWeight: 500 }}>{adj.percentage ? `${adj.percentage}%` : formatCurrency(adj.amount)}</span>
                                    </div>
                                    <div>
                                        <span style={{ opacity: 0.5, display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>Requested By</span>
                                        <span style={{ fontWeight: 500 }}>{adj.requested_by_name || 'System'}</span>
                                    </div>
                                </div>

                                {adj.reason && (
                                    <div style={{ padding: '0.75rem', background: 'rgba(255,255,255,0.03)', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.875rem' }}>
                                        <span style={{ opacity: 0.5, fontSize: '0.75rem', display: 'block', marginBottom: '0.25rem' }}>Reason</span>
                                        {adj.reason}
                                    </div>
                                )}

                                {selectedAdjustment === adj.id ? (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                        <textarea
                                            className="premium-input-sm"
                                            placeholder="Reason for rejection (optional)..."
                                            value={rejectNotes}
                                            onChange={(e) => setRejectNotes(e.target.value)}
                                            rows={2}
                                            style={{ resize: 'vertical' }}
                                        />
                                        <div style={{ display: 'flex', gap: '0.5rem' }}>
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
                                    <div style={{ display: 'flex', gap: '0.5rem' }}>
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
