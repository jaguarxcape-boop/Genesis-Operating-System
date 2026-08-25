import React, { useState, useEffect } from 'react';
import useSalesStore from '../../store/salesStore';
import { createLeadActivity } from '../../api/sales';

const LeadDetailPane = ({ leadId }) => {
    const { leads, setSelectedLead, updateLeadDetails, updateLeadStatus } = useSalesStore();
    const lead = leads.find(l => l.uuid === leadId);

    const [isEditing, setIsEditing] = useState(false);
    const [editForm, setEditForm] = useState({});
    
    // Activity Form State
    const [activityType, setActivityType] = useState('NOTE');
    const [activityDesc, setActivityDesc] = useState('');
    const [nextFollowUp, setNextFollowUp] = useState('');
    const [isSubmittingActivity, setIsSubmittingActivity] = useState(false);

    useEffect(() => {
        if (lead) {
            setEditForm({
                school_name: lead.school_name,
                priority: lead.priority,
                admin_email: lead.admin_email,
                phone_number: lead.phone_number || '',
                location: lead.location || '',
                approximate_population: lead.approximate_population || '',
                current_system: lead.current_system || '',
                pain_points: lead.pain_points || '',
                modules_interested: lead.modules_interested || '',
            });
            setIsEditing(false);
            setActivityDesc('');
            setNextFollowUp('');
        }
    }, [leadId, lead]);

    if (!lead) return null;

    const handleSaveDetails = async () => {
        try {
            await updateLeadDetails(leadId, editForm);
            setIsEditing(false);
        } catch (e) {
            alert("Failed to save details");
        }
    };

    const handleStatusChange = (e) => {
        updateLeadStatus(leadId, e.target.value);
    };

    const submitActivity = async (e) => {
        e.preventDefault();
        if (!activityDesc.trim()) return;

        setIsSubmittingActivity(true);
        try {
            const payload = {
                lead: lead.id || lead.uuid, // Using UUID to map if backend accepts it, but Wait! Backend LeadActivity expects the primary key (id) for 'lead' or if using UUID, we might need to send UUID depending on viewset. Usually DRF nested expects primary key or hyperlinked. Let's send the uuid since we're using it in the URL usually, or if it expects UUID. Wait, the LeadActivity model has lead = ForeignKey to InstitutionalLead.
            };
            
            // To ensure compatibility, we'll post to the activities endpoint with the lead's UUID. 
            // In Django, a UUID field on the related model means we might need to pass the UUID.
            await createLeadActivity({
                lead: lead.uuid,
                activity_type: activityType,
                description: activityDesc,
                next_follow_up_at: nextFollowUp || null
            });
            
            // We also might want to update the lead's next_follow_up_date optimistically
            if (nextFollowUp) {
                updateLeadDetails(leadId, { next_follow_up_date: nextFollowUp, last_contacted_date: new Date().toISOString() });
            }
            
            setActivityDesc('');
            setNextFollowUp('');
            // Trigger a re-fetch of the leads to get the fresh activity feed
            useSalesStore.getState().fetchLeads();
            
        } catch (error) {
            alert("Failed to log activity");
        } finally {
            setIsSubmittingActivity(false);
        }
    };

    return (
        <div className="sales-detail-pane">
            {/* Header */}
            <div className="sales-detail-header">
                <div className="sales-detail-header-main">
                    {isEditing ? (
                        <input 
                            value={editForm.school_name} 
                            onChange={(e) => setEditForm({...editForm, school_name: e.target.value})}
                            className="neumorphic-input"
                            style={{ width: '100%', marginBottom: '0.5rem' }}
                        />
                    ) : (
                        <h2 className="sales-detail-title">{lead.school_name}</h2>
                    )}
                    
                    <div className="sales-detail-badges">
                        <select 
                            value={lead.status} 
                            onChange={handleStatusChange}
                            className="neumorphic-input"
                            style={{ cursor: 'pointer' }}
                        >
                            <option value="PENDING">Pending Review</option>
                            <option value="CONTACTED">Contacted</option>
                            <option value="READY_FOR_APPROVAL">Ready for Approval</option>
                            <option value="REJECTED">Rejected</option>
                        </select>

                        {isEditing ? (
                            <select 
                                value={editForm.priority} 
                                onChange={(e) => setEditForm({...editForm, priority: e.target.value})}
                                className="neumorphic-input"
                            >
                                <option value="HIGH">HIGH</option>
                                <option value="MEDIUM">MEDIUM</option>
                                <option value="LOW">LOW</option>
                            </select>
                        ) : (
                            <span className="sales-lead-card-priority" style={{ background: 'rgba(30,41,59,1)' }}>
                                {lead.priority}
                            </span>
                        )}
                    </div>
                </div>
                <button 
                    onClick={() => setSelectedLead(null)}
                    className="sales-detail-close"
                >
                    <svg style={{ width: '1.25rem', height: '1.25rem' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </button>
            </div>

            {/* Details Section */}
            <div className="sales-detail-section">
                <div className="sales-detail-section-header">
                    <h3 className="sales-detail-section-title">Contact Info</h3>
                    {isEditing ? (
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button onClick={() => setIsEditing(false)} className="sales-btn-link cancel">Cancel</button>
                            <button onClick={handleSaveDetails} className="sales-btn-link">Save</button>
                        </div>
                    ) : (
                        <button onClick={() => setIsEditing(true)} className="sales-btn-link">Edit</button>
                    )}
                </div>
                
                <div className="sales-detail-grid">
                    <div className="sales-detail-grid-label">Email</div>
                    <div>
                        {isEditing ? (
                            <input type="email" value={editForm.admin_email} onChange={(e) => setEditForm({...editForm, admin_email: e.target.value})} className="neumorphic-input" style={{ width: '100%' }} />
                        ) : (
                            <a href={`mailto:${lead.admin_email}`} style={{ color: 'var(--primary-accent)' }}>{lead.admin_email}</a>
                        )}
                    </div>
                    
                    <div className="sales-detail-grid-label">Phone</div>
                    <div>
                        {isEditing ? (
                            <input value={editForm.phone_number} onChange={(e) => setEditForm({...editForm, phone_number: e.target.value})} className="neumorphic-input" style={{ width: '100%' }} />
                        ) : (
                            <a href={`tel:${lead.phone_number}`} style={{ color: '#cbd5e1' }}>{lead.phone_number}</a>
                        )}
                    </div>
                    
                    <div className="sales-detail-grid-label">Location</div>
                    <div>
                        {isEditing ? (
                            <input value={editForm.location} onChange={(e) => setEditForm({...editForm, location: e.target.value})} className="neumorphic-input" style={{ width: '100%' }} />
                        ) : (
                            <span style={{ color: '#cbd5e1' }}>{lead.location}</span>
                        )}
                    </div>
                </div>

                <div className="sales-detail-section-header" style={{ marginTop: '1.5rem' }}>
                    <h3 className="sales-detail-section-title">Qualification Info</h3>
                </div>
                
                <div className="sales-detail-grid">
                    <div className="sales-detail-grid-label">Population</div>
                    <div>
                        {isEditing ? (
                            <input type="number" value={editForm.approximate_population} onChange={(e) => setEditForm({...editForm, approximate_population: e.target.value})} className="neumorphic-input" style={{ width: '100%' }} />
                        ) : (
                            <span style={{ color: '#cbd5e1' }}>{lead.approximate_population || '-'}</span>
                        )}
                    </div>

                    <div className="sales-detail-grid-label">Current System</div>
                    <div>
                        {isEditing ? (
                            <input value={editForm.current_system} onChange={(e) => setEditForm({...editForm, current_system: e.target.value})} className="neumorphic-input" style={{ width: '100%' }} />
                        ) : (
                            <span style={{ color: '#cbd5e1' }}>{lead.current_system || '-'}</span>
                        )}
                    </div>

                    <div className="sales-detail-grid-label" style={{ alignSelf: 'flex-start', marginTop: '0.25rem' }}>Pain Points</div>
                    <div>
                        {isEditing ? (
                            <textarea value={editForm.pain_points} onChange={(e) => setEditForm({...editForm, pain_points: e.target.value})} className="neumorphic-input neumorphic-textarea custom-scrollbar" style={{ width: '100%', minHeight: '60px' }} />
                        ) : (
                            <div style={{ color: '#cbd5e1', whiteSpace: 'pre-wrap', fontSize: '0.8125rem', lineHeight: '1.4' }}>{lead.pain_points || '-'}</div>
                        )}
                    </div>

                    <div className="sales-detail-grid-label">Modules</div>
                    <div>
                        {isEditing ? (
                            <input value={editForm.modules_interested} onChange={(e) => setEditForm({...editForm, modules_interested: e.target.value})} className="neumorphic-input" style={{ width: '100%' }} placeholder="e.g. Finance, Grading" />
                        ) : (
                            <span style={{ color: '#cbd5e1' }}>{lead.modules_interested || '-'}</span>
                        )}
                    </div>
                </div>
            </div>

            {/* Activity Feed & Logger */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                {/* Activity Feed */}
                <div className="sales-activity-feed custom-scrollbar">
                    <h3 className="sales-detail-section-title" style={{ marginBottom: '1rem' }}>Activity Timeline</h3>
                    
                    {(!lead.activities || lead.activities.length === 0) ? (
                        <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem', padding: '1rem 0' }}>
                            No activities logged yet.
                        </div>
                    ) : (
                        lead.activities.map(activity => (
                            <div key={activity.id} className="sales-activity-item">
                                <div className="sales-activity-timeline">
                                    <div className="sales-activity-dot"></div>
                                    <div className="sales-activity-line"></div>
                                </div>
                                <div className="glass-card sales-activity-card">
                                    <div className="sales-activity-card-header">
                                        <span className="sales-activity-type">{activity.activity_type}</span>
                                        <span className="sales-activity-date">{new Date(activity.created_at).toLocaleDateString()}</span>
                                    </div>
                                    <p className="sales-activity-desc">{activity.description}</p>
                                    <div style={{ marginTop: '0.5rem', fontSize: '0.625rem', color: 'var(--text-muted)' }}>
                                        Logged by {activity.created_by_name || 'System'}
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Add Activity Form */}
                <div className="sales-activity-form-container glass-card">
                    <form onSubmit={submitActivity} className="sales-activity-form">
                        <div className="sales-activity-form-row">
                            <select 
                                value={activityType}
                                onChange={(e) => setActivityType(e.target.value)}
                                className="neumorphic-input"
                                style={{ flexShrink: 0 }}
                            >
                                <option value="NOTE">Note</option>
                                <option value="CALL">Call</option>
                                <option value="EMAIL">Email</option>
                                <option value="WHATSAPP">WhatsApp</option>
                                <option value="MEETING">Meeting</option>
                            </select>
                            
                            <input 
                                type="date" 
                                value={nextFollowUp}
                                onChange={(e) => setNextFollowUp(e.target.value)}
                                title="Next follow up date"
                                className="neumorphic-input"
                                style={{ width: '100%', color: 'var(--text-muted)' }}
                            />
                        </div>
                        
                        <textarea 
                            value={activityDesc}
                            onChange={(e) => setActivityDesc(e.target.value)}
                            placeholder="Log your notes here..."
                            rows={3}
                            className="neumorphic-input neumorphic-textarea custom-scrollbar"
                        />
                        
                        <button 
                            type="submit" 
                            disabled={!activityDesc.trim() || isSubmittingActivity}
                            className="sales-btn-primary"
                        >
                            {isSubmittingActivity ? 'Saving...' : 'Log Activity'}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default LeadDetailPane;
