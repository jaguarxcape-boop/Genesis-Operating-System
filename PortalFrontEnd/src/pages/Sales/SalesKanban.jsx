import React from 'react';
import useSalesStore from '../../store/salesStore';

const COLUMN_DEF = [
    { id: 'PENDING', title: 'Pending Review' },
    { id: 'CONTACTED', title: 'Contacted' },
    { id: 'READY_FOR_APPROVAL', title: 'Qualified / Ready' },
    { id: 'REJECTED', title: 'Rejected' },
];

const LeadCard = ({ lead, onClick }) => {
    // Determine priority class
    let priorityClass = 'low';
    if (lead.priority === 'HIGH') priorityClass = 'high';
    if (lead.priority === 'MEDIUM') priorityClass = 'medium';
    
    // Calculate Age
    const ageDays = Math.floor((new Date() - new Date(lead.created_at)) / (1000 * 60 * 60 * 24));
    
    // Next Follow Up
    const followUp = lead.next_follow_up_date ? new Date(lead.next_follow_up_date) : null;
    let followUpText = "No follow-up set";
    let followUpStyle = { color: 'var(--text-muted)' };
    
    if (followUp) {
        const today = new Date();
        const isPast = followUp < today && followUp.toDateString() !== today.toDateString();
        const isToday = followUp.toDateString() === today.toDateString();
        
        if (isPast) {
            followUpText = `Overdue: ${followUp.toLocaleDateString()}`;
            followUpStyle = { color: '#fb7185', fontWeight: '500' };
        } else if (isToday) {
            followUpText = `Follow-up Today!`;
            followUpStyle = { color: 'var(--accent-gold)', fontWeight: '700' };
        } else {
            followUpText = `Next: ${followUp.toLocaleDateString()}`;
            followUpStyle = { color: 'var(--accent-emerald)' };
        }
    }

    return (
        <div onClick={onClick} className="glass-card sales-lead-card">
            <div className="sales-lead-card-header">
                <div>
                    <h3 className="sales-lead-card-title" title={lead.school_name}>
                        {lead.school_name}
                    </h3>
                    <p className="sales-lead-card-location">{lead.location}</p>
                </div>
                <span className={`sales-lead-card-priority ${priorityClass}`}>
                    {lead.priority}
                </span>
            </div>
            
            <div className="sales-lead-card-details">
                <div className="sales-lead-card-detail-item">
                    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    <span title={lead.admin_email} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {lead.admin_email}
                    </span>
                </div>
                <div className="sales-lead-card-detail-item">
                    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                    </svg>
                    {lead.phone_number}
                </div>
                
                <div className="sales-lead-card-footer">
                    <div style={{ color: 'var(--text-muted)' }}>
                        {ageDays === 0 ? 'New today' : `${ageDays} days ago`}
                    </div>
                    <div style={followUpStyle}>
                        {followUpText}
                    </div>
                </div>
            </div>
        </div>
    );
};

const SalesKanban = () => {
    const { leads, setSelectedLead, updateLeadStatus } = useSalesStore();

    const handleDragStart = (e, leadId) => {
        e.dataTransfer.setData('leadId', leadId);
    };

    const handleDragOver = (e) => {
        e.preventDefault();
    };

    const handleDrop = (e, targetStatus) => {
        e.preventDefault();
        const leadId = e.dataTransfer.getData('leadId');
        const lead = leads.find(l => l.uuid === leadId);
        
        if (lead && lead.status !== targetStatus && targetStatus !== 'APPROVED') {
            updateLeadStatus(leadId, targetStatus);
        }
    };

    return (
        <div className="sales-kanban-container">
            <div className="sales-kanban-board">
                {COLUMN_DEF.map(col => {
                    const colLeads = leads.filter(l => l.status === col.id);
                    
                    return (
                        <div 
                            key={col.id} 
                            className="glass-panel sales-kanban-col"
                            onDragOver={handleDragOver}
                            onDrop={(e) => handleDrop(e, col.id)}
                        >
                            <div className="sales-kanban-col-header">
                                <h2>{col.title}</h2>
                                <span className="sales-kanban-col-count">
                                    {colLeads.length}
                                </span>
                            </div>
                            
                            <div className="sales-kanban-col-body custom-scrollbar">
                                {colLeads.length === 0 ? (
                                    <div className="sales-kanban-empty">
                                        Drop leads here
                                    </div>
                                ) : (
                                    colLeads.map(lead => (
                                        <div 
                                            key={lead.uuid}
                                            draggable
                                            onDragStart={(e) => handleDragStart(e, lead.uuid)}
                                            className="sales-kanban-draggable"
                                        >
                                            <LeadCard 
                                                lead={lead} 
                                                onClick={() => setSelectedLead(lead.uuid)} 
                                            />
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default SalesKanban;
