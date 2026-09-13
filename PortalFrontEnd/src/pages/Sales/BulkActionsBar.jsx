import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageSquare } from 'lucide-react';
import useSalesStore from '../../store/salesStore';
import { useAuth } from '../../hooks/useAuth';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { createCampaign } from '../../api/marketing';
import { PATHS } from '../../routes/paths';
import { allowedTransitions, isAdminUser, statusLabel } from './salesConstants';

/**
 * Appears when rows are selected. Bulk status changes are restricted to the
 * union of transitions that are legal for EVERY selected lead, and to statuses
 * the current user is permitted to set.
 */
const BulkActionsBar = () => {
    const leads = useSalesStore((state) => state.leads);
    const selectedIds = useSalesStore((state) => state.selectedIds);
    const clearSelection = useSalesStore((state) => state.clearSelection);
    const bulkUpdateStatus = useSalesStore((state) => state.bulkUpdateStatus);
    const { user } = useAuth();
    const { notify, confirm } = usePremiumNotification();
    const navigate = useNavigate();
    const [busy, setBusy] = useState(false);

    const selectedLeads = leads.filter((lead) => selectedIds.includes(lead.uuid));
    if (!selectedLeads.length) return null;

    // Intersection of legally-reachable targets for the current user.
    const candidateTargets = allowedTransitions(selectedLeads[0].status, user);
    const legalTargets = candidateTargets.filter((target) =>
        selectedLeads.every((lead) => allowedTransitions(lead.status, user).includes(target))
    );

    const handleSelectedCampaign = async () => {
        const targetLeadIds = selectedLeads.map((lead) => lead.id).filter(Boolean);
        if (targetLeadIds.length !== selectedLeads.length) {
            notify('Selected leads cannot be converted into an SMS audience yet. Refresh the pipeline and try again.', 'error');
            return;
        }

        const ok = await confirm(
            'Draft SMS campaign?',
            `Create a campaign draft for ${selectedLeads.length} selected lead(s). You will preview the audience before sending.`,
            { confirmText: 'Create draft' }
        );
        if (!ok) return;

        setBusy(true);
        try {
            const created = await createCampaign({
                title: `Selected outreach - ${new Date().toLocaleDateString()}`,
                sender_id: 'GenesisOS',
                message_template: 'Hello {school_name}, this is Genesis OS. ',
                target_lead_ids: targetLeadIds,
            });
            clearSelection();
            notify(`Campaign "${created.title}" drafted.`, 'success');
            navigate(PATHS.SALES.CAMPAIGN(created.id));
        } catch (error) {
            notify(error.message || 'Could not create the campaign draft.', 'error');
        } finally {
            setBusy(false);
        }
    };

    const handleBulkStatus = async (target) => {
        if (!target) return;
        const ok = await confirm(
            'Update selected leads?',
            `Move ${selectedLeads.length} lead(s) to "${statusLabel(target)}".`,
            { confirmText: 'Update' }
        );
        if (!ok) return;

        setBusy(true);
        try {
            const result = await bulkUpdateStatus(target);
            if (result.failed === 0) {
                notify(`Updated ${result.updated} lead(s).`, 'success');
            } else {
                notify(
                    `Updated ${result.updated}, failed ${result.failed}. ${result.failures[0]?.message || ''}`,
                    'warning'
                );
            }
        } catch (error) {
            notify(error.message || 'Bulk update failed.', 'error');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="sales-bulk-bar glass-panel" role="region" aria-label="Bulk actions">
            <span className="sales-bulk-count">
                {selectedLeads.length} selected
            </span>

            <button
                type="button"
                className="sales-btn-secondary sales-btn-inline"
                onClick={handleSelectedCampaign}
                disabled={busy}
            >
                <MessageSquare size={14} aria-hidden="true" />
                <span>Draft SMS</span>
            </button>

            <label className="sales-bulk-field">
                Set status
                <select
                    className="sales-input"
                    defaultValue=""
                    disabled={busy || legalTargets.length === 0}
                    onChange={(event) => {
                        handleBulkStatus(event.target.value);
                        event.target.value = '';
                    }}
                    aria-label="Bulk status change"
                >
                    <option value="">
                        {legalTargets.length === 0 ? 'No shared transition' : 'Choose status...'}
                    </option>
                    {legalTargets.map((target) => (
                        <option key={target} value={target}>{statusLabel(target)}</option>
                    ))}
                </select>
            </label>

            {isAdminUser(user) && (
                <span className="sales-bulk-hint">Use a lead's detail pane to reassign it.</span>
            )}

            <button type="button" className="sales-btn-link" onClick={clearSelection} disabled={busy}>
                Clear selection
            </button>
        </div>
    );
};

export default BulkActionsBar;
