import React, { useEffect, useRef, useState } from 'react';
import {
    CalendarClock,
    Mail,
    MessageCircle,
    Phone,
    Presentation,
    StickyNote,
    Users,
} from 'lucide-react';
import useSalesStore from '../../store/salesStore';
import { useAuth } from '../../hooks/useAuth';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { createLeadActivity } from '../../api/sales';
import { provisionLead } from '../../api/marketing';
import {
    ACTIVITY_TYPES,
    LEAD_PRIORITIES,
    STATUS_TONE,
    activityAgeLabel,
    activityTimeLabel,
    activityTone,
    activityTypeLabel,
    allowedTransitions,
    followUpLabel,
    followUpState,
    groupActivitiesByDay,
    isAdminUser,
    statusLabel,
    toIsoDateTime,
} from './salesConstants';

const EDITABLE_FIELDS = [
    'school_name', 'priority', 'admin_email', 'phone_number', 'location',
    'approximate_population', 'current_system', 'pain_points', 'modules_interested',
    'subdomain',
];

/**
 * Icons separate the six activity types *within* an importance tier, while the
 * tone class carries the tier itself — so shape and colour never encode the
 * same thing twice.
 */
const ACTIVITY_ICONS = {
    DEMO: Presentation,
    MEETING: Users,
    CALL: Phone,
    WHATSAPP: MessageCircle,
    EMAIL: Mail,
    NOTE: StickyNote,
};

const ActivityIcon = ({ type }) => {
    const Icon = ACTIVITY_ICONS[type] || StickyNote;
    return <Icon size={13} strokeWidth={2.25} aria-hidden="true" />;
};

/**
 * Slide-over lead detail pane.
 *
 * Replaces the old `alert()`-based feedback with the shared notification
 * context, renders server field errors inline, supports admin reassignment and
 * rep self-claiming, and is operable as a keyboard dialog (focus + Escape).
 */
const LeadDetailPane = ({ leadId }) => {
    const leads = useSalesStore((state) => state.leads);
    const setSelectedLead = useSalesStore((state) => state.setSelectedLead);
    const updateLeadDetails = useSalesStore((state) => state.updateLeadDetails);
    const updateLeadStatus = useSalesStore((state) => state.updateLeadStatus);
    const assignLeadTo = useSalesStore((state) => state.assignLeadTo);
    const fetchLeads = useSalesStore((state) => state.fetchLeads);
    const fetchAnalytics = useSalesStore((state) => state.fetchAnalytics);
    const isMutating = useSalesStore((state) => state.isMutating);
    const assignees = useSalesStore((state) => state.assignees);
    const fieldErrors = useSalesStore((state) => state.fieldErrors);

    const { user } = useAuth();
    const { notify, confirm } = usePremiumNotification();
    const paneRef = useRef(null);

    const lead = leads.find((item) => item.uuid === leadId);

    const [isEditing, setIsEditing] = useState(false);
    const [editForm, setEditForm] = useState({});
    const [activityType, setActivityType] = useState('NOTE');
    const [activityDesc, setActivityDesc] = useState('');
    const [nextFollowUp, setNextFollowUp] = useState('');
    const [isSubmittingActivity, setIsSubmittingActivity] = useState(false);
    const [provisionResult, setProvisionResult] = useState(null);

    useEffect(() => {
        if (!lead) return;
        const next = {};
        EDITABLE_FIELDS.forEach((field) => {
            next[field] = lead[field] ?? '';
        });
        setEditForm(next);
        setIsEditing(false);
        setActivityDesc('');
        setNextFollowUp('');
    }, [leadId, lead]);

    // Focus + Escape-to-close for keyboard users.
    useEffect(() => {
        if (!lead) return undefined;
        paneRef.current?.focus();
        const onKey = (event) => {
            if (event.key === 'Escape') setSelectedLead(null);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [lead, setSelectedLead]);

    if (!lead) return null;

    const tone = STATUS_TONE[lead.status] || 'pending';
    const targets = allowedTransitions(lead.status, user);
    const isAdmin = isAdminUser(user);

    const activities = Array.isArray(lead.activities) ? lead.activities : [];

    // "Latest" is derived from the data rather than assumed to be `activities[0]`
    // (which only holds because the model orders by `-created_at`), so an
    // upstream ordering change cannot silently mislabel the emphasized entry.
    const latestId = activities.reduce(
        (newest, activity) =>
            !newest || new Date(activity.created_at) > new Date(newest.created_at)
                ? activity
                : newest,
        null
    )?.id;

    const serverError = (field) => {
        const value = fieldErrors && fieldErrors[field];
        if (!value) return null;
        return Array.isArray(value) ? value[0] : value;
    };

    const handleSaveDetails = async () => {
        const payload = { ...editForm };
        if (payload.approximate_population === '') payload.approximate_population = null;
        try {
            await updateLeadDetails(leadId, payload);
            setIsEditing(false);
            notify('Lead details saved.', 'success');
        } catch (error) {
            notify(error.message || 'Failed to save details.', 'error');
        }
    };

    const handleStatusChange = async (event) => {
        const target = event.target.value;
        if (!target || target === lead.status) return;
        try {
            await updateLeadStatus(leadId, target);
            notify(`Status set to ${statusLabel(target)}.`, 'success');
        } catch (error) {
            notify(error.message || 'Failed to update status.', 'error');
        }
    };

    const handleAssignChange = async (event) => {
        const value = event.target.value;
        try {
            await assignLeadTo(leadId, value === '' ? null : Number(value));
            notify('Lead reassigned.', 'success');
        } catch (error) {
            notify(error.message || 'Failed to reassign lead.', 'error');
        }
    };

    const claimLead = async () => {
        try {
            await updateLeadDetails(leadId, { assigned_to: user.id });
            notify('Lead claimed.', 'success');
        } catch (error) {
            notify(error.message || 'Failed to claim lead.', 'error');
        }
    };

    const handleProvision = async () => {
        const ok = await confirm(
            'Onboard this school?',
            `This creates the "${lead.school_name}" tenant and its administrator account, and emails the credentials.`,
            { confirmText: 'Onboard', variant: 'danger' }
        );
        if (!ok) return;
        try {
            const result = await provisionLead(lead.uuid);
            setProvisionResult(result);
            notify(`Tenant "${result.subdomain}" provisioned.`, 'success');
            await Promise.all([fetchLeads(), fetchAnalytics()]);
        } catch (error) {
            notify(error.message || 'Provisioning failed.', 'error');
        }
    };

    const submitActivity = async (event) => {
        event.preventDefault();
        if (!activityDesc.trim() || isSubmittingActivity) return;
        setIsSubmittingActivity(true);

        // Both follow-up fields are DateTimeFields and DRF parses ISO-8601 only,
        // so the raw `<input type="date">` value (`YYYY-MM-DD`) would 400 the
        // request and take the note down with it (audit M3).
        const followUpAt = toIsoDateTime(nextFollowUp);

        try {
            await createLeadActivity({
                lead: lead.uuid,
                activity_type: activityType,
                description: activityDesc.trim(),
                next_follow_up_at: followUpAt,
            });

            setActivityDesc('');
            setNextFollowUp('');

            // The note is already saved, so a follow-up sync failure must not be
            // reported as a lost activity — surface it on its own.
            if (followUpAt) {
                try {
                    await updateLeadDetails(leadId, { next_follow_up_date: followUpAt });
                } catch (error) {
                    notify(
                        `Activity logged, but the follow-up date could not be saved. ${
                            error.message || ''
                        }`.trim(),
                        'warning'
                    );
                }
            }

            await Promise.all([fetchLeads(), fetchAnalytics()]);
            notify('Activity logged.', 'success');
        } catch (error) {
            notify(error.message || 'Failed to log activity.', 'error');
        } finally {
            setIsSubmittingActivity(false);
        }
    };

    return (
        <aside
            className="sales-detail-pane"
            role="dialog"
            aria-modal="true"
            aria-label={`Lead details: ${lead.school_name}`}
            tabIndex={-1}
            ref={paneRef}
        >
            <div className="sales-detail-header">
                <div className="sales-detail-header-main">
                    {isEditing ? (
                        <input
                            value={editForm.school_name}
                            onChange={(event) => setEditForm({ ...editForm, school_name: event.target.value })}
                            className="sales-input"
                            aria-label="School name"
                        />
                    ) : (
                        <h2 className="sales-detail-title">{lead.school_name}</h2>
                    )}

                    <div className="sales-detail-badges">
                        <select
                            value={lead.status}
                            onChange={handleStatusChange}
                            className="sales-input"
                            aria-label="Lead status"
                        >
                            <option value={lead.status}>{statusLabel(lead.status)}</option>
                            {targets.map((target) => (
                                <option key={target} value={target}>{statusLabel(target)}</option>
                            ))}
                        </select>

                        <span className={`sales-table-status tone-${tone}`}>
                            {lead.days_open}d open
                        </span>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={() => setSelectedLead(null)}
                    className="sales-detail-close"
                    aria-label="Close details"
                >
                    &times;
                </button>
            </div>

            {/* Assignment */}
            <div className="sales-detail-section">
                <div className="sales-detail-section-header">
                    <h3 className="sales-detail-section-title">Assignment</h3>
                </div>
                <div className="sales-detail-grid">
                    <div className="sales-detail-grid-label">Assigned to</div>
                    <div>
                        {isAdmin ? (
                            <select
                                className="sales-input"
                                value={lead.assigned_to ?? ''}
                                onChange={handleAssignChange}
                                disabled={isMutating}
                                aria-label="Reassign lead"
                            >
                                <option value="">Unassigned</option>
                                {assignees.map((rep) => (
                                    <option key={rep.id} value={rep.id}>{rep.full_name}</option>
                                ))}
                            </select>
                        ) : (
                            <div className="sales-detail-assignee">
                                <span>{lead.assigned_to_name || 'Unassigned'}</span>
                                {!lead.assigned_to && (
                                    <button
                                        type="button"
                                        className="sales-btn-link"
                                        onClick={claimLead}
                                        disabled={isMutating}
                                    >
                                        Claim this lead
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Admin onboarding (Phase 4) */}
            {isAdmin && (
                <section className="sales-provision-panel">
                    <div className="sales-detail-section-header">
                        <h3 className="sales-detail-section-title">Institutional onboarding</h3>
                    </div>
                    {lead.status === 'APPROVED' ? (
                        <p className="sales-detail-pre">
                            This school has been onboarded. Subdomain: {lead.subdomain || 'n/a'}
                        </p>
                    ) : lead.status === 'READY_FOR_APPROVAL' ? (
                        <>
                            <p className="sales-detail-pre">
                                Approve to create the tenant and its administrator account. Credentials are
                                emailed to {lead.admin_email}.
                            </p>
                            <button
                                type="button"
                                className="sales-btn-primary sales-btn-inline"
                                onClick={handleProvision}
                                disabled={isMutating}
                            >
                                Approve &amp; provision
                            </button>
                        </>
                    ) : (
                        <p className="sales-detail-pre">
                            Move this lead to &ldquo;Ready for Approval&rdquo; before onboarding.
                        </p>
                    )}

                    {provisionResult && (
                        <div className="sales-provision-result">
                            <span>Subdomain: {provisionResult.subdomain}</span>
                            <span>Admin handle: {provisionResult.admin_handle}</span>
                            <span>New tenant: {provisionResult.is_new_school ? 'yes' : 'no (reused)'}</span>
                            <span>
                                Password emailed: {provisionResult.temp_password_issued ? 'yes' : 'no'}
                            </span>
                        </div>
                    )}
                </section>
            )}

            {/* Contact + qualification */}
            <div className="sales-detail-section">
                <div className="sales-detail-section-header">
                    <h3 className="sales-detail-section-title">Details</h3>
                    {isEditing ? (
                        <div className="sales-detail-inline-actions">
                            <button type="button" onClick={() => setIsEditing(false)} className="sales-btn-link cancel">Cancel</button>
                            <button type="button" onClick={handleSaveDetails} className="sales-btn-link" disabled={isMutating}>Save</button>
                        </div>
                    ) : (
                        <button type="button" onClick={() => setIsEditing(true)} className="sales-btn-link">Edit</button>
                    )}
                </div>

                <div className="sales-detail-grid">
                    <div className="sales-detail-grid-label">Priority</div>
                    <div>
                        {isEditing ? (
                            <select
                                value={editForm.priority}
                                onChange={(event) => setEditForm({ ...editForm, priority: event.target.value })}
                                className="sales-input"
                            >
                                {LEAD_PRIORITIES.map((priority) => (
                                    <option key={priority.value} value={priority.value}>{priority.label}</option>
                                ))}
                            </select>
                        ) : (
                            <span className={`sales-lead-card-priority ${(lead.priority || 'low').toLowerCase()}`}>
                                {lead.priority}
                            </span>
                        )}
                    </div>

                    <div className="sales-detail-grid-label">Email</div>
                    <div>
                        {isEditing ? (
                            <input value={editForm.admin_email} onChange={(event) => setEditForm({ ...editForm, admin_email: event.target.value })} className="sales-input" />
                        ) : (
                            <span>{lead.admin_email}</span>
                        )}
                        {serverError('admin_email') && <span className="sales-field-error">{serverError('admin_email')}</span>}
                    </div>

                    <div className="sales-detail-grid-label">Phone</div>
                    <div>
                        {isEditing ? (
                            <input value={editForm.phone_number} onChange={(event) => setEditForm({ ...editForm, phone_number: event.target.value })} className="sales-input" />
                        ) : (
                            <span>{lead.phone_number}</span>
                        )}
                        {serverError('phone_number') && <span className="sales-field-error">{serverError('phone_number')}</span>}
                    </div>

                    <div className="sales-detail-grid-label">Location</div>
                    <div>
                        {isEditing ? (
                            <input value={editForm.location} onChange={(event) => setEditForm({ ...editForm, location: event.target.value })} className="sales-input" />
                        ) : (
                            <span>{lead.location}</span>
                        )}
                    </div>

                    <div className="sales-detail-grid-label">Population</div>
                    <div>
                        {isEditing ? (
                            <input type="number" value={editForm.approximate_population} onChange={(event) => setEditForm({ ...editForm, approximate_population: event.target.value })} className="sales-input" />
                        ) : (
                            <span>{lead.approximate_population || '-'}</span>
                        )}
                    </div>
                    <div className="sales-detail-grid-label">Current system</div>
                    <div>
                        {isEditing ? (
                            <input value={editForm.current_system} onChange={(event) => setEditForm({ ...editForm, current_system: event.target.value })} className="sales-input" />
                        ) : (
                            <span>{lead.current_system || '-'}</span>
                        )}
                    </div>

                    <div className="sales-detail-grid-label">Modules</div>
                    <div>
                        {isEditing ? (
                            <input value={editForm.modules_interested} onChange={(event) => setEditForm({ ...editForm, modules_interested: event.target.value })} className="sales-input" />
                        ) : (
                            <span>{lead.modules_interested || '-'}</span>
                        )}
                    </div>

                    <div className="sales-detail-grid-label">Subdomain</div>
                    <div>
                        {isEditing ? (
                            <input value={editForm.subdomain} onChange={(event) => setEditForm({ ...editForm, subdomain: event.target.value })} className="sales-input" />
                        ) : (
                            <span>{lead.subdomain || '-'}</span>
                        )}
                    </div>

                    <div className="sales-detail-grid-label">Pain points</div>
                    <div>
                        {isEditing ? (
                            <textarea
                                value={editForm.pain_points}
                                onChange={(event) => setEditForm({ ...editForm, pain_points: event.target.value })}
                                rows={3}
                                className="sales-input sales-textarea"
                            />
                        ) : (
                            <span className="sales-detail-pre">{lead.pain_points || '-'}</span>
                        )}
                    </div>
                </div>
            </div>
            {/* Activity feed + logger */}
            <div className="sales-detail-activity">
                <div className="sales-detail-section-header">
                    <h3 className="sales-detail-section-title">Activity timeline</h3>
                    {activities.length > 0 && (
                        <span className="sales-activity-count">
                            {activities.length} {activities.length === 1 ? 'entry' : 'entries'}
                        </span>
                    )}
                </div>

                <div className="sales-activity-feed custom-scrollbar">
                    {activities.length === 0 ? (
                        <div className="sales-activity-empty">
                            <StickyNote size={22} strokeWidth={1.5} aria-hidden="true" />
                            <p>No activity yet. Log the first call, email or note below.</p>
                        </div>
                    ) : (
                        groupActivitiesByDay(activities).map((day) => (
                            <section key={day.key} className="sales-activity-day">
                                <h4 className="sales-activity-day-label">{day.label}</h4>

                                {day.items.map((activity, indexInDay) => {
                                    // Named `...Class` so it cannot shadow the imported
                                    // `activityTone()` helper it is derived from.
                                    const activityToneClass = activityTone(activity.activity_type);
                                    const promise = followUpState(activity.next_follow_up_at);
                                    const isLatest = activity.id === latestId;
                                    const isLastInDay = indexInDay === day.items.length - 1;

                                    return (
                                        <div
                                            key={activity.id}
                                            className={
                                                isLatest
                                                    ? 'sales-activity-item sales-activity-item--latest'
                                                    : 'sales-activity-item'
                                            }
                                        >
                                            <div className="sales-activity-timeline" aria-hidden="true">
                                                <span className={`sales-activity-dot tone-${activityToneClass}`}></span>
                                                {/* The rail stops at the last entry of a day
                                                    instead of dangling past it. */}
                                                {!isLastInDay && <span className="sales-activity-line"></span>}
                                            </div>

                                            <article className={`glass-card sales-activity-card tone-${activityToneClass}`}>
                                                <header className="sales-activity-card-header">
                                                    <span className={`sales-activity-type tone-${activityToneClass}`}>
                                                        <ActivityIcon type={activity.activity_type} />
                                                        {activityTypeLabel(activity.activity_type)}
                                                    </span>
                                                    {/* Relative age on the entry that just landed,
                                                        absolute clock time on the archive. */}
                                                    <time
                                                        className="sales-activity-date"
                                                        dateTime={activity.created_at}
                                                        title={new Date(activity.created_at).toLocaleString()}
                                                    >
                                                        {isLatest
                                                            ? activityAgeLabel(activity.created_at)
                                                            : activityTimeLabel(activity.created_at)}
                                                    </time>
                                                </header>

                                                <p className="sales-activity-desc">{activity.description}</p>

                                                <footer className="sales-activity-meta">
                                                    <span>Logged by {activity.created_by_name || 'System'}</span>
                                                    {promise && (
                                                        <span className={`sales-activity-promise tone-${promise}`}>
                                                            <CalendarClock size={11} strokeWidth={2.25} aria-hidden="true" />
                                                            {followUpLabel(activity.next_follow_up_at)}
                                                        </span>
                                                    )}
                                                </footer>
                                            </article>
                                        </div>
                                    );
                                })}
                            </section>
                        ))
                    )}
                </div>

                <div className="sales-activity-form-container glass-card">
                    <form onSubmit={submitActivity} className="sales-activity-form">
                        <div className="sales-activity-form-row">
                            <select
                                value={activityType}
                                onChange={(event) => setActivityType(event.target.value)}
                                className="sales-input"
                                aria-label="Activity type"
                            >
                                {ACTIVITY_TYPES.map((type) => (
                                    <option key={type.value} value={type.value}>{type.label}</option>
                                ))}
                            </select>

                            <input
                                type="date"
                                value={nextFollowUp}
                                onChange={(event) => setNextFollowUp(event.target.value)}
                                title="Next follow up date"
                                className="sales-input"
                                aria-label="Next follow-up date"
                            />
                        </div>

                        <textarea
                            value={activityDesc}
                            onChange={(event) => setActivityDesc(event.target.value)}
                            placeholder="Log your notes here..."
                            rows={3}
                            className="sales-input sales-textarea custom-scrollbar"
                            aria-label="Activity notes"
                        />

                        <button
                            type="submit"
                            disabled={!activityDesc.trim() || isSubmittingActivity}
                            className="sales-btn-primary"
                        >
                            {isSubmittingActivity ? 'Saving...' : 'Log activity'}
                        </button>
                    </form>
                </div>
            </div>
        </aside>
    );
};

export default LeadDetailPane;
