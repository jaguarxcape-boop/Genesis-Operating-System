import React from 'react';
import useSalesStore from '../../store/salesStore';
import { useAuth } from '../../hooks/useAuth';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import LeadCard from './LeadCard';
import { KANBAN_COLUMNS, LEAD_STATUSES, canTransition, statusLabel } from './salesConstants';

const columnLabel = (value) =>
    LEAD_STATUSES.find((status) => status.value === value)?.label || value;

/**
 * Pipeline kanban. Drag-and-drop is advisory only — every move is re-checked
 * against the shared transition map before hitting the API, and each card also
 * exposes a "Move to..." select so the board is fully keyboard operable.
 */
const SalesKanban = () => {
    const leads = useSalesStore((state) => state.leads);
    const selectedIds = useSalesStore((state) => state.selectedIds);
    const toggleSelected = useSalesStore((state) => state.toggleSelected);
    const setSelectedLead = useSalesStore((state) => state.setSelectedLead);
    const updateLeadStatus = useSalesStore((state) => state.updateLeadStatus);
    const isMutating = useSalesStore((state) => state.isMutating);
    const { user } = useAuth();
    const { notify } = usePremiumNotification();

    const moveLead = async (lead, target) => {
        if (!canTransition(lead.status, target)) {
            notify(
                `Cannot move "${lead.school_name}" from ${columnLabel(lead.status)} to ${statusLabel(target)}.`,
                'warning'
            );
            return;
        }
        try {
            await updateLeadStatus(lead.uuid, target);
            notify(`"${lead.school_name}" moved to ${statusLabel(target)}.`, 'success');
        } catch (error) {
            notify(error.message || 'Failed to move lead.', 'error');
        }
    };

    const handleDragStart = (event, lead) => {
        event.dataTransfer.setData('leadId', lead.uuid);
        event.dataTransfer.effectAllowed = 'move';
    };

    const handleDrop = (event, targetStatus) => {
        event.preventDefault();
        const leadId = event.dataTransfer.getData('leadId');
        const lead = leads.find((item) => item.uuid === leadId);
        if (!lead || lead.status === targetStatus) return;
        moveLead(lead, targetStatus);
    };

    const hasApproved = leads.some((lead) => lead.status === 'APPROVED');

    return (
        <div className="sales-kanban-container">
            <div className="sales-kanban-board">
                {KANBAN_COLUMNS.map((column) => {
                    const columnLeads = leads.filter((lead) => lead.status === column);
                    return (
                        <section
                            key={column}
                            className="glass-panel sales-kanban-col"
                            onDragOver={(event) => event.preventDefault()}
                            onDrop={(event) => handleDrop(event, column)}
                            aria-label={`${columnLabel(column)} column`}
                        >
                            <div className="sales-kanban-col-header">
                                <h2>{columnLabel(column)}</h2>
                                <span className="sales-kanban-col-count">{columnLeads.length}</span>
                            </div>

                            <div className="sales-kanban-col-body custom-scrollbar">
                                {columnLeads.length === 0 ? (
                                    <div className="sales-kanban-empty">No leads in this stage</div>
                                ) : (
                                    columnLeads.map((lead) => (
                                        <div
                                            key={lead.uuid}
                                            draggable
                                            onDragStart={(event) => handleDragStart(event, lead)}
                                            className="sales-kanban-draggable"
                                        >
                                            <LeadCard
                                                lead={lead}
                                                user={user}
                                                selected={selectedIds.includes(lead.uuid)}
                                                onToggleSelected={toggleSelected}
                                                onOpen={setSelectedLead}
                                                onMove={moveLead}
                                                busy={isMutating}
                                            />
                                        </div>
                                    ))
                                )}
                            </div>
                        </section>
                    );
                })}
            </div>

            {hasApproved && (
                <p className="sales-kanban-approved-note">
                    Approved (onboarded) leads are not shown on the board — switch to List view to see them.
                </p>
            )}
        </div>
    );
};

export default SalesKanban;
