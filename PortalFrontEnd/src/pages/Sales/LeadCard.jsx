import React from 'react';
import { allowedTransitions, statusLabel } from './salesConstants';

const formatFollowUp = (lead) => {
    if (!lead.next_follow_up_date) return { text: 'No follow-up set', tone: 'muted' };
    const due = new Date(lead.next_follow_up_date);
    const today = new Date();
    const isPast = due < today && due.toDateString() !== today.toDateString();
    const isToday = due.toDateString() === today.toDateString();
    if (isPast) return { text: `Overdue: ${due.toLocaleDateString()}`, tone: 'danger' };
    if (isToday) return { text: 'Follow-up today', tone: 'warning' };
    return { text: `Next: ${due.toLocaleDateString()}`, tone: 'ok' };
};

const LeadCard = ({ lead, onOpen, onMove, user, selected, onToggleSelected, busy }) => {
    const priorityClass = (lead.priority || 'LOW').toLowerCase();
    const ageDays = Math.max(
        Math.floor((new Date() - new Date(lead.created_at)) / 86400000),
        0
    );
    const followUp = formatFollowUp(lead);
    const targets = allowedTransitions(lead.status, user);

    return (
        <div
            className={`glass-card sales-lead-card ${selected ? 'selected' : ''}`}
            data-testid={`lead-card-${lead.uuid}`}
        >
            <div className="sales-lead-card-header">
                <label className="sales-lead-card-select">
                    <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => onToggleSelected(lead.uuid)}
                        aria-label={`Select ${lead.school_name}`}
                    />
                </label>
                <button
                    type="button"
                    className="sales-lead-card-main"
                    onClick={() => onOpen(lead.uuid)}
                >
                    <h3 className="sales-lead-card-title" title={lead.school_name}>
                        {lead.school_name}
                    </h3>
                    <p className="sales-lead-card-location">{lead.location}</p>
                </button>
                <span className={`sales-lead-card-priority ${priorityClass}`}>
                    {lead.priority}
                </span>
            </div>

            <div className="sales-lead-card-details">
                <div className="sales-lead-card-detail-item">
                    <span title={lead.admin_email}>{lead.admin_email}</span>
                </div>
                <div className="sales-lead-card-detail-item">{lead.phone_number}</div>

                <div className="sales-lead-card-meta">
                    <span>{ageDays === 0 ? 'New today' : `${ageDays}d open`}</span>
                    <span className={`followup-${followUp.tone}`}>{followUp.text}</span>
                </div>

                <div className="sales-lead-card-assignee">
                    {lead.assigned_to_name ? `Assigned: ${lead.assigned_to_name}` : 'Unassigned'}
                </div>

                {/* Keyboard-accessible alternative to drag-and-drop */}
                <label className="sales-lead-card-move">
                    <span className="sales-visually-hidden">Move {lead.school_name}</span>
                    <select
                        className="sales-input"
                        value=""
                        disabled={busy || targets.length === 0}
                        onChange={(event) => {
                            if (event.target.value) onMove(lead, event.target.value);
                            event.target.value = '';
                        }}
                        aria-label={`Move ${lead.school_name} to another stage`}
                    >
                        <option value="">
                            {targets.length === 0 ? 'No further stages' : 'Move to...'}
                        </option>
                        {targets.map((target) => (
                            <option key={target} value={target}>{statusLabel(target)}</option>
                        ))}
                    </select>
                </label>
            </div>
        </div>
    );
};

export default LeadCard;
