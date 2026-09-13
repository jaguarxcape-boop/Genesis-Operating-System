import React from 'react';
import useSalesStore from '../../store/salesStore';
import { STATUS_TONE, statusLabel } from './salesConstants';

const COLUMNS = [
    { key: 'school_name', label: 'School', sortable: true },
    { key: 'contact', label: 'Contact', sortable: false },
    { key: 'location', label: 'Location', sortable: false },
    { key: 'priority', label: 'Priority', sortable: true },
    { key: 'status', label: 'Status', sortable: true },
    { key: 'assignee', label: 'Assignee', sortable: false },
    { key: 'next_follow_up_date', label: 'Follow up', sortable: true },
];

const SortHeader = ({ column }) => {
    const query = useSalesStore((state) => state.query);
    const setQuery = useSalesStore((state) => state.setQuery);

    if (!column.sortable) {
        return <th scope="col">{column.label}</th>;
    }

    const isActive = query.ordering === column.key || query.ordering === `-${column.key}`;
    const isDesc = query.ordering === `-${column.key}`;

    return (
        <th scope="col" aria-sort={isActive ? (isDesc ? 'descending' : 'ascending') : 'none'}>
            <button
                type="button"
                className={`sales-th-sort ${isActive ? 'active' : ''}`}
                onClick={() =>
                    setQuery({ ordering: isActive && !isDesc ? `-${column.key}` : column.key })
                }
            >
                {column.label}
                <span aria-hidden="true">{isActive ? (isDesc ? ' \u25BC' : ' \u25B2') : ''}</span>
            </button>
        </th>
    );
};

const SalesTable = () => {
    const leads = useSalesStore((state) => state.leads);
    const selectedIds = useSalesStore((state) => state.selectedIds);
    const toggleSelected = useSalesStore((state) => state.toggleSelected);
    const selectAll = useSalesStore((state) => state.selectAll);
    const setSelectedLead = useSalesStore((state) => state.setSelectedLead);
    const selectedLeadId = useSalesStore((state) => state.selectedLeadId);

    const allSelected = leads.length > 0 && selectedIds.length === leads.length;

    return (
        <div className="sales-table-container">
            <div className="glass-panel sales-table-wrapper">
                <table className="sales-table">
                    <thead>
                        <tr>
                            <th scope="col" className="sales-table-check">
                                <input
                                    type="checkbox"
                                    checked={allSelected}
                                    onChange={() =>
                                        selectAll(allSelected ? [] : leads.map((lead) => lead.uuid))
                                    }
                                    aria-label="Select all leads"
                                />
                            </th>
                            {COLUMNS.map((column) => (
                                <SortHeader key={column.key} column={column} />
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {leads.length === 0 ? (
                            <tr>
                                <td colSpan={COLUMNS.length + 1} className="sales-table-empty">
                                    No leads match your filters.
                                </td>
                            </tr>
                        ) : (
                            leads.map((lead) => {
                                const isSelected = selectedLeadId === lead.uuid;
                                const priorityClass = (lead.priority || 'LOW').toLowerCase();
                                const tone = STATUS_TONE[lead.status] || 'pending';

                                return (
                                    <tr
                                        key={lead.uuid}
                                        className={`lead-row ${isSelected ? 'selected' : ''}`}
                                        onClick={() => setSelectedLead(lead.uuid)}
                                    >
                                        {/* Ticking the bulk-select box must not also open the
                                            pane, so the click is stopped at the cell. */}
                                        <td
                                            className="sales-table-check"
                                            onClick={(event) => event.stopPropagation()}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={selectedIds.includes(lead.uuid)}
                                                onChange={() => toggleSelected(lead.uuid)}
                                                aria-label={`Select ${lead.school_name}`}
                                            />
                                        </td>
                                        <td>
                                            {/* The row is clickable for pointer users; this button
                                                stays the keyboard- and screen-reader-operable
                                                control for the same action. */}
                                            <button
                                                type="button"
                                                className="sales-table-link"
                                                onClick={() => setSelectedLead(lead.uuid)}
                                            >
                                                {lead.school_name}
                                            </button>
                                            <div className="sales-table-sub">{lead.institution_level}</div>
                                        </td>
                                        <td>
                                            <div>{lead.admin_email}</div>
                                            <div className="sales-table-sub">{lead.phone_number}</div>
                                        </td>
                                        <td>{lead.location}</td>
                                        <td>
                                            <span className={`sales-lead-card-priority ${priorityClass}`}>
                                                {lead.priority}
                                            </span>
                                        </td>
                                        <td>
                                            <span className={`sales-table-status tone-${tone}`}>
                                                {statusLabel(lead.status)}
                                            </span>
                                        </td>
                                        <td>{lead.assigned_to_name || 'Unassigned'}</td>
                                        <td>
                                            {lead.next_follow_up_date
                                                ? new Date(lead.next_follow_up_date).toLocaleDateString()
                                                : '-'}
                                            {lead.is_overdue && (
                                                <span className="sales-overdue-flag">Overdue</span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default SalesTable;
