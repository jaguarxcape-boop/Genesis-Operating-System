import React from 'react';
import useSalesStore from '../../store/salesStore';

const SalesTable = () => {
    const { leads, setSelectedLead, selectedLeadId } = useSalesStore();

    return (
        <div className="sales-table-container">
            <div className="glass-panel sales-table-wrapper">
                <table className="sales-table">
                    <thead>
                        <tr>
                            <th>School</th>
                            <th>Contact</th>
                            <th>Location</th>
                            <th>Priority</th>
                            <th>Status</th>
                            <th>Follow Up</th>
                        </tr>
                    </thead>
                    <tbody>
                        {leads.length === 0 ? (
                            <tr>
                                <td colSpan="6" style={{ textAlign: 'center', padding: '3rem 0', color: 'var(--text-muted)' }}>
                                    No leads found.
                                </td>
                            </tr>
                        ) : (
                            leads.map((lead) => {
                                const isSelected = selectedLeadId === lead.uuid;
                                
                                // Priority styling
                                let priorityClass = "low";
                                if (lead.priority === 'HIGH') priorityClass = "high";
                                if (lead.priority === 'MEDIUM') priorityClass = "medium";

                                // Status styling
                                let statusStyle = { color: 'var(--text-muted)', background: 'rgba(30, 41, 59, 1)' };
                                if (lead.status === 'PENDING') statusStyle = { color: 'var(--accent-gold)', background: 'rgba(245, 158, 11, 0.1)' };
                                if (lead.status === 'CONTACTED') statusStyle = { color: 'var(--primary-accent)', background: 'rgba(56, 189, 248, 0.1)' };
                                if (lead.status === 'READY_FOR_APPROVAL') statusStyle = { color: 'var(--accent-emerald)', background: 'rgba(16, 185, 129, 0.1)' };
                                if (lead.status === 'REJECTED') statusStyle = { color: '#ef4444', background: 'rgba(239, 68, 68, 0.1)' };

                                return (
                                    <tr 
                                        key={lead.uuid}
                                        onClick={() => setSelectedLead(lead.uuid)}
                                        className={`lead-row ${isSelected ? 'selected' : ''}`}
                                    >
                                        <td>
                                            <div style={{ fontWeight: '600', color: '#fff' }}>{lead.school_name}</div>
                                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{lead.institution_level}</div>
                                        </td>
                                        <td>
                                            <div style={{ color: '#cbd5e1' }}>{lead.admin_email}</div>
                                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{lead.phone_number}</div>
                                        </td>
                                        <td style={{ color: 'var(--text-muted)' }}>{lead.location}</td>
                                        <td>
                                            <span className={`sales-lead-card-priority ${priorityClass}`}>{lead.priority}</span>
                                        </td>
                                        <td>
                                            <span className="sales-table-status" style={statusStyle}>
                                                {lead.status}
                                            </span>
                                        </td>
                                        <td style={{ color: 'var(--text-muted)' }}>
                                            {lead.next_follow_up_date ? new Date(lead.next_follow_up_date).toLocaleDateString() : '-'}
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
