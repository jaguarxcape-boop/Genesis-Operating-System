/**
 * Single source of truth for Sales pipeline vocabulary and presentation.
 *
 * The transition map MIRRORS `Website_Portal/marketing/workflow.py`. Keep the
 * two in sync — the frontend uses it to disable illegal drags/options; the
 * backend remains the authority (it rejects illegal transitions with HTTP 400).
 */

export const LEAD_STATUSES = [
    { value: 'PENDING', label: 'Pending Review' },
    { value: 'CONTACTED', label: 'Contacted' },
    { value: 'READY_FOR_APPROVAL', label: 'Ready for Approval' },
    { value: 'APPROVED', label: 'Approved' },
    { value: 'REJECTED', label: 'Rejected' },
];

export const LEAD_PRIORITIES = [
    { value: 'HIGH', label: 'High' },
    { value: 'MEDIUM', label: 'Medium' },
    { value: 'LOW', label: 'Low' },
];

export const LEAD_SOURCES = [
    { value: 'WEBSITE', label: 'Website / Inbound' },
    { value: 'REFERRAL', label: 'Referral' },
    { value: 'COLD_CALL', label: 'Cold Call / Outbound' },
    { value: 'EVENT', label: 'Event / Conference' },
];

export const INSTITUTION_LEVELS = [
    { value: 'early_childhood', label: 'Early Childhood (Nursery-KG)' },
    { value: 'primary', label: 'Primary Only (Basic 1-6)' },
    { value: 'jhs', label: 'Junior High Only (JHS 1-3)' },
    { value: 'basic', label: 'Basic School Composite (Nursery-JHS)' },
];

/**
 * Activity vocabulary, ordered for the logger's `<select>` (most routine first).
 *
 * `tone` is the *importance tier*, not the identity — it deliberately collapses
 * the six types onto four tiers ranked by sales intent:
 *
 *   demo    (emerald) — they watched the product. Hottest signal on the lead.
 *   meeting (cyan)    — a committed slot in someone's calendar.
 *   contact (gold)    — a real exchange: call, WhatsApp or email.
 *   note    (neutral) — internal thinking. Lowest signal, and the most common
 *                       type, so it is kept quiet on purpose: greying the
 *                       frequent case is what makes the rare one visible.
 *
 * Icons differentiate within a tier (see `LeadDetailPane`), so colour and shape
 * never encode the same thing twice.
 */
export const ACTIVITY_TYPES = [
    { value: 'NOTE', label: 'Note', tone: 'note' },
    { value: 'CALL', label: 'Call', tone: 'contact' },
    { value: 'EMAIL', label: 'Email', tone: 'contact' },
    { value: 'WHATSAPP', label: 'WhatsApp', tone: 'contact' },
    { value: 'MEETING', label: 'Meeting', tone: 'meeting' },
    { value: 'DEMO', label: 'Demo / Walkthrough', tone: 'demo' },
];

/**
 * Never throws on an unknown type: an activity written by an older client (or a
 * future enum value) renders as its own raw code in the neutral tier rather than
 * blanking the card.
 */
export const activityTypeMeta = (value) =>
    ACTIVITY_TYPES.find((type) => type.value === value) || {
        value,
        label: value,
        tone: 'note',
    };

export const activityTypeLabel = (value) => activityTypeMeta(value).label;

export const activityTone = (value) => activityTypeMeta(value).tone;

/** Kanban column order (APPROVED is terminal and not a droppable column). */
export const KANBAN_COLUMNS = ['PENDING', 'CONTACTED', 'READY_FOR_APPROVAL', 'REJECTED'];

export const LEAD_TRANSITIONS = {
    PENDING: ['CONTACTED', 'REJECTED'],
    CONTACTED: ['READY_FOR_APPROVAL', 'REJECTED', 'PENDING'],
    READY_FOR_APPROVAL: ['APPROVED', 'REJECTED', 'CONTACTED'],
    APPROVED: [],
    REJECTED: ['PENDING', 'CONTACTED'],
};

export const ADMIN_ONLY_STATUSES = ['APPROVED'];

export const isAdminUser = (user) =>
    Boolean(user && (user.role === 'ADMIN' || user.is_superuser));

export const isSalesUser = (user) =>
    Boolean(user && user.role === 'SALES');

export const SALES_CAMPAIGN_RECIPIENT_LIMIT = 50;

export const canTransition = (current, target) =>
    current === target || (LEAD_TRANSITIONS[current] || []).includes(target);

/** Transition targets legal for this user (hides APPROVED from non-admins). */
export const allowedTransitions = (current, user) =>
    (LEAD_TRANSITIONS[current] || []).filter(
        (target) => !ADMIN_ONLY_STATUSES.includes(target) || isAdminUser(user)
    );

export const statusLabel = (value) =>
    LEAD_STATUSES.find((s) => s.value === value)?.label || value;

/** CSS modifier for status chips/badges. */
export const STATUS_TONE = {
    PENDING: 'pending',
    CONTACTED: 'contacted',
    READY_FOR_APPROVAL: 'ready',
    APPROVED: 'approved',
    REJECTED: 'rejected',
};

/**
 * Number of active filters in a `salesStore` query object. Kept next to the
 * constants so the filter bar's "Clear (n)" badge, the dashboard's empty-state
 * decision and the pagination guard cannot drift apart.
 */
export const countActiveFilters = (query = {}) =>
    [
        query.search,
        ...(query.status || []),
        ...(query.priority || []),
        ...(query.lead_source || []),
        ...(query.institution_level || []),
        query.assigned_to,
        query.needs_follow_up,
        query.overdue,
    ].filter(Boolean).length;

/** True when any filter narrows the pipeline (includes the `overdue` shortcut). */
export const hasActiveFilters = (query) => countActiveFilters(query) > 0;

// --- Label helpers --------------------------------------------------------
// One lookup per vocabulary so filter chips, tokens and (eventually) the table
// all render the same wording instead of raw enum values.

export const priorityLabel = (value) =>
    LEAD_PRIORITIES.find((p) => p.value === value)?.label || value;

export const sourceLabel = (value) =>
    LEAD_SOURCES.find((s) => s.value === value)?.label || value;

export const levelLabel = (value) =>
    INSTITUTION_LEVELS.find((l) => l.value === value)?.label || value;

// --- Activity timeline presentation --------------------------------------
// Pure date/label helpers for the notes feed. They live here so the "am I
// late?" rule and the day wording have exactly one definition, the same way
// the status/priority vocabularies above do.

const parseDate = (value) => {
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
};

/** Midnight local, so "today" means the rep's calendar day, not a UTC offset. */
const startOfLocalDay = (date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate());

/** Stable bucket key for grouping the feed, e.g. `2026-9-14`. */
export const activityDayKey = (value) => {
    const date = parseDate(value);
    if (!date) return 'unknown';
    return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
};

/** Section heading: "Today" / "Yesterday" / "14 Sep 2026". */
export const activityDayLabel = (value) => {
    const date = parseDate(value);
    if (!date) return 'Undated';
    const elapsedDays = Math.round(
        (startOfLocalDay(new Date()) - startOfLocalDay(date)) / 86400000
    );
    if (elapsedDays === 0) return 'Today';
    if (elapsedDays === 1) return 'Yesterday';
    return date.toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
};

/** Clock time of the entry, e.g. "14:05". */
export const activityTimeLabel = (value) => {
    const date = parseDate(value);
    if (!date) return '';
    return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
};

/**
 * Compact age for the newest entry only ("just now" / "5m ago" / "3h ago").
 *
 * The rest of the feed shows absolute clock times: relative wording on every
 * card is noise, but on the entry that just landed it is the fastest way to
 * read how stale the lead is.
 */
export const activityAgeLabel = (value) => {
    const date = parseDate(value);
    if (!date) return '';
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    const days = Math.floor(seconds / 86400);
    return days < 30 ? `${days}d ago` : activityDayLabel(value);
};

/**
 * State of a follow-up promise: `overdue` | `today` | `upcoming`, or `null`
 * when unset. Surfacing this is the whole point of storing a per-activity
 * follow-up — a promise you cannot see on the timeline is one you will break.
 */
export const followUpState = (value) => {
    const date = parseDate(value);
    if (!date) return null;
    const today = startOfLocalDay(new Date());
    const day = startOfLocalDay(date);
    if (day.getTime() === today.getTime()) return 'today';
    return day < today ? 'overdue' : 'upcoming';
};

/** Chip wording for a promise, e.g. "Follow-up overdue · 12 Sep". */
export const followUpLabel = (value) => {
    const state = followUpState(value);
    const date = parseDate(value);
    if (!state || !date) return '';
    if (state === 'today') return 'Follow-up today';
    const on = date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    return state === 'overdue' ? `Follow-up overdue · ${on}` : `Follow-up · ${on}`;
};

/**
 * Bucket activities into day sections, newest day first.
 *
 * Order *within* a day is left exactly as the server sent it
 * (`LeadActivity.Meta.ordering = ['-created_at']`), so grouping never silently
 * re-sorts what the API already decided.
 */
export const groupActivitiesByDay = (activities = []) => {
    const groups = [];
    const byKey = new Map();

    activities.forEach((activity) => {
        const key = activityDayKey(activity?.created_at);
        if (!byKey.has(key)) {
            const group = {
                key,
                label: activityDayLabel(activity?.created_at),
                items: [],
            };
            byKey.set(key, group);
            groups.push(group);
        }
        byKey.get(key).items.push(activity);
    });

    return groups;
};


export const isCampaignBroadAudience = (campaign) => {
    const target = campaign || {};
    return !(
        (target.target_lead_ids || []).length ||
        (target.target_statuses || []).length ||
        (target.target_lead_sources || []).length ||
        (target.target_institution_levels || []).length ||
        target.only_with_demo_activity
    );
};

/**
 * "Focus" facets — what needs attention, rather than a database column.
 *
 * Each entry owns its own activation test and toggle patch because they are not
 * uniform: `overdue`/`needs_follow_up` are booleans on the query while
 * `unassigned` rides on `assigned_to`.
 *
 * NOTE: the analytics payload also exposes `needs_attention.stale_14_days`, but
 * `InstitutionalLeadFilter` has no `stale` filter, so it is deliberately NOT
 * offered here — a chip that cannot filter anything would be a lie.
 */
export const FOCUS_FACETS = [
    {
        id: 'overdue',
        label: 'Overdue follow-ups',
        countKey: 'overdue_followups',
        isActive: (query) => Boolean(query.overdue),
        patchFor: (query) => ({ overdue: !query.overdue }),
    },
    {
        id: 'needs_follow_up',
        label: 'Needs follow-up',
        isActive: (query) => Boolean(query.needs_follow_up),
        patchFor: (query) => ({ needs_follow_up: !query.needs_follow_up }),
    },
    {
        id: 'unassigned',
        label: 'Unassigned',
        countKey: 'unassigned',
        isActive: (query) => query.assigned_to === 'unassigned',
        patchFor: (query) => ({
            assigned_to: query.assigned_to === 'unassigned' ? '' : 'unassigned',
        }),
    },
];

/**
 * Number of FACETS with at least one value — i.e. how many controls the user has
 * touched, not how many values they picked. Deliberately separate from
 * `countActiveFilters` (which counts values) because the two answer different
 * questions: this one drives the "Filters (n)" badge, that one drives the
 * empty-state / pagination guards.
 */
export const countActiveFacets = (query = {}) =>
    [
        Boolean(query.search),
        (query.status || []).length > 0,
        (query.priority || []).length > 0,
        (query.lead_source || []).length > 0,
        (query.institution_level || []).length > 0,
        Boolean(query.assigned_to),
        Boolean(query.needs_follow_up),
        Boolean(query.overdue),
    ].filter(Boolean).length;

/**
 * Normalise the analytics payload into `Record<value, count>` maps for the
 * convenient facets. Everything here is already in the store — the filter UI
 * makes no extra requests.
 *
 * IMPORTANT: these counts describe the user's WHOLE scoped pipeline, not the
 * current result set, so they must be presented as pipeline totals (see the
 * `title` on the count badge) and never as "results if you click this".
 */
export const buildFacetCounts = (analytics) => {
    const status = {};
    const priority = {};
    const lead_source = {};

    (analytics?.funnel || []).forEach((row) => {
        if (row?.status) status[row.status] = row.count ?? 0;
    });
    (analytics?.by_priority || []).forEach((row) => {
        if (row?.priority) priority[row.priority] = row.count ?? 0;
    });
    (analytics?.by_source || []).forEach((row) => {
        if (row?.lead_source) lead_source[row.lead_source] = row.count ?? 0;
    });

    return {
        status,
        priority,
        lead_source,
        needs_attention: analytics?.needs_attention || {},
        all: analytics?.totals?.all ?? 0,
    };
};

/**
 * Describe the active query as an ordered list of removable tokens — the single
 * source of truth for the applied-filter rail, the "Clear all" affordance and
 * per-value removal.
 *
 * @typedef {Object} FilterToken
 * @property {string} id        Stable React key.
 * @property {string} facet     Query key the token belongs to.
 * @property {*}      [value]   Value to remove (absent for scalar facets).
 * @property {string} label     Long label, e.g. 'Stage: Pending Review'.
 * @property {string} shortLabel Compact label used inside the pill.
 */
export const buildFilterTokens = (query = {}, { assignees = [] } = {}) => {
    const tokens = [];
    const push = (token) => tokens.push(token);

    if (query.search) {
        push({
            id: 'search',
            facet: 'search',
            label: `Search: “${query.search}”`,
            shortLabel: `“${query.search}”`,
        });
    }

    (query.status || []).forEach((value) =>
        push({
            id: `status:${value}`,
            facet: 'status',
            value,
            label: `Stage: ${statusLabel(value)}`,
            shortLabel: statusLabel(value),
            tone: STATUS_TONE[value],
        })
    );

    // Focus facets read as plain statements rather than "key: value".
    if (query.overdue) {
        push({
            id: 'overdue',
            facet: 'overdue',
            label: 'Overdue follow-ups',
            shortLabel: 'Overdue',
        });
    }
    if (query.needs_follow_up) {
        push({
            id: 'needs_follow_up',
            facet: 'needs_follow_up',
            label: 'Needs follow-up',
            shortLabel: 'Needs follow-up',
        });
    }
    if (query.assigned_to === 'unassigned') {
        push({
            id: 'assigned_to:unassigned',
            facet: 'assigned_to',
            value: 'unassigned',
            label: 'Unassigned',
            shortLabel: 'Unassigned',
        });
    }

    (query.priority || []).forEach((value) =>
        push({
            id: `priority:${value}`,
            facet: 'priority',
            value,
            label: `Priority: ${priorityLabel(value)}`,
            shortLabel: priorityLabel(value),
        })
    );

    (query.lead_source || []).forEach((value) =>
        push({
            id: `lead_source:${value}`,
            facet: 'lead_source',
            value,
            label: `Source: ${sourceLabel(value)}`,
            shortLabel: sourceLabel(value),
        })
    );

    (query.institution_level || []).forEach((value) =>
        push({
            id: `institution_level:${value}`,
            facet: 'institution_level',
            value,
            label: `Level: ${levelLabel(value)}`,
            shortLabel: levelLabel(value),
        })
    );

    if (query.assigned_to && query.assigned_to !== 'unassigned') {
        let label = 'Assignee';
        if (query.assigned_to === 'me') {
            label = 'Assigned to me';
        } else {
            const match = assignees.find(
                (user) => String(user.id) === String(query.assigned_to)
            );
            if (match) label = match.full_name || match.username || label;
        }
        push({
            id: `assigned_to:${query.assigned_to}`,
            facet: 'assigned_to',
            value: query.assigned_to,
            label: `Assignee: ${label}`,
            shortLabel: label,
        });
    }

    return tokens;
};

/**
 * Build the `setQuery` patch that removes exactly one applied value.
 *
 * Arrays drop the single value (other selections in the same facet survive);
 * scalars return to their `DEFAULT_QUERY` value.
 */
export const clearFacet = (query = {}, facet, value) => {
    switch (facet) {
        case 'search':
            return { search: '' };
        case 'status':
        case 'priority':
        case 'lead_source':
        case 'institution_level':
            return {
                [facet]: (query[facet] || []).filter((item) => item !== value),
            };
        case 'overdue':
            return { overdue: false };
        case 'needs_follow_up':
            return { needs_follow_up: false };
        case 'assigned_to':
            return { assigned_to: '' };
        default:
            return {};
    }
};

/**
 * Convert an `<input type="date">` value into an ISO-8601 datetime string.
 *
 * Both follow-up fields — `LeadActivity.next_follow_up_at` and
 * `InstitutionalLead.next_follow_up_date` — are `DateTimeField`s, and DRF parses
 * ISO-8601 datetimes only, so a bare `YYYY-MM-DD` is rejected with a 400. On the
 * activity POST that discards the whole note, not just the date (audit M3).
 *
 * The time component is pinned by string concatenation rather than through
 * `new Date(...)`/`toISOString()`, so the calendar day the user picked can never
 * shift across a timezone. DRF resolves the resulting naive value in the project
 * timezone (`Africa/Accra`), which keeps the day intact on the way back out.
 *
 * Values that already carry a time are passed through untouched; empty input
 * becomes `null` so the field is simply omitted from the payload.
 */
export const toIsoDateTime = (value) => {
    const raw = String(value ?? '').trim();
    if (!raw) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T00:00:00`;
    return raw;
};

