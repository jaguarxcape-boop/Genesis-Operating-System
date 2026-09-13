import React, { useState } from 'react';
import {
    INSTITUTION_LEVELS,
    LEAD_SOURCES,
    LEAD_STATUSES,
} from '../salesConstants';

const EMPTY_FORM = {
    title: '',
    sender_id: 'GenesisOs',
    message_template: 'Hello {school_name}, this is Genesis OS. ',
    target_statuses: [],
    target_lead_sources: [],
    target_institution_levels: [],
    only_with_demo_activity: false,
};

const MERGE_TAGS = ['{school_name}', '{subdomain}', '{location}', '{contact_email}'];
const MERGE_TAG_NAMES = MERGE_TAGS.map((tag) => tag.slice(1, -1));
const TOKEN_RE = /\{(\w+)\}/g;
const GSM7_EXTRA = new Set(['^', '{', '}', '\\', '[', '~', ']', '|']);

const sameList = (a, b) => (a || []).join('|') === (b || []).join('|');

const toggleInArray = (list, value) =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

const findUnknownTags = (template = '') => {
    const tags = new Set();
    for (const match of template.matchAll(TOKEN_RE)) {
        const tag = match[1].toLowerCase();
        if (!MERGE_TAG_NAMES.includes(tag)) tags.add(`{${match[1]}}`);
    }
    return [...tags];
};

const isGsm7Like = (text = '') => {
    for (const char of text) {
        const code = char.charCodeAt(0);
        if (code > 127 && char !== '\n' && char !== '\r') return false;
    }
    return true;
};

const estimateSms = (text = '') => {
    const gsm7 = isGsm7Like(text);
    if (!gsm7) {
        const length = text.length;
        return {
            encoding: 'UCS-2',
            length,
            segments: length <= 70 ? 1 : Math.ceil(length / 67),
        };
    }

    const units = [...text].reduce(
        (sum, char) => sum + (GSM7_EXTRA.has(char) ? 2 : 1),
        0
    );
    return {
        encoding: 'GSM-7',
        length: text.length,
        segments: units <= 160 ? 1 : Math.ceil(units / 153),
    };
};

/**
 * Draft composer for a targeted SMS campaign. Audience selection mirrors the
 * backend's `CampaignAudienceResolver` segment fields.
 */
const CampaignComposer = ({ initial, onSave, onCancel, saving }) => {
    const [form, setForm] = useState(() => ({ ...EMPTY_FORM, ...(initial || {}) }));
    const [error, setError] = useState(null);
    const [broadAudienceAccepted, setBroadAudienceAccepted] = useState(false);
    const [pinnedCleared, setPinnedCleared] = useState(false);

    const isCreate = !initial;

    const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));

    const appendTag = (tag) =>
        set({ message_template: `${form.message_template || ''}${tag}` });

    const submit = async (event) => {
        event.preventDefault();
        const payload = {
            ...form,
            title: (form.title || '').trim(),
            sender_id: (form.sender_id || '').trim(),
            message_template: (form.message_template || '').trim(),
        };
        // Strip server-owned fields before sending. They are read-only anyway,
        // but target_lead_ids is the dangerous one: re-sending it makes the
        // server re-run its visibility validator, which rejects an otherwise
        // fine message edit when the editor cannot see every pinned lead.
        delete payload.id;
        delete payload.status;
        delete payload.created_at;
        delete payload.updated_at;
        delete payload.total_matched;
        delete payload.total_sent;
        delete payload.total_failed;
        delete payload.target_summary;
        delete payload.progress_percent;
        delete payload.created_by;
        delete payload.created_by_name;
        delete payload.target_lead_ids;

        // Un-pinning is the only case where we intentionally send an empty set.
        if (pinnedCleared) {
            payload.target_lead_ids = [];
        }

        const unknownTags = findUnknownTags(payload.message_template);

        if (!payload.title || !payload.sender_id || !payload.message_template) {
            setError('Title, Sender ID and message template are all required.');
            return;
        }
        if (!/^[A-Za-z0-9]{1,11}$/.test(payload.sender_id)) {
            setError('Sender ID must use letters and numbers only, up to 11 characters.');
            return;
        }
        if (unknownTags.length) {
            setError(`Unknown merge tag(s): ${unknownTags.join(', ')}.`);
            return;
        }
        if (requiresBroadAcknowledgement && !broadAudienceAccepted) {
            setError('Confirm the broad audience before saving this draft.');
            return;
        }

        setError(null);
        try {
            await onSave(payload);
        } catch (err) {
            setError(err.message || 'Could not save the campaign.');
        }
    };

    const lockedLeadCount = pinnedCleared ? 0 : (form.target_lead_ids || []).length;
    const isLockedAudience = lockedLeadCount > 0;
    const isBroadAudience = !isLockedAudience &&
        !(form.target_statuses || []).length &&
        !(form.target_lead_sources || []).length &&
        !(form.target_institution_levels || []).length &&
        !form.only_with_demo_activity;
    // Did the user actually change the audience? Only then do we re-ask for the
    // broad-audience acknowledgement — a message-only edit does not change the
    // audience, so demanding it again would block the save for no safety gain.
    // Launch keeps its own guards (explicit-target check + recipient limit).
    const audienceChanged = isCreate || pinnedCleared ||
        !sameList(form.target_statuses, initial?.target_statuses) ||
        !sameList(form.target_lead_sources, initial?.target_lead_sources) ||
        !sameList(form.target_institution_levels, initial?.target_institution_levels) ||
        Boolean(form.only_with_demo_activity) !== Boolean(initial?.only_with_demo_activity);
    const requiresBroadAcknowledgement = isBroadAudience && (isCreate || audienceChanged);

    const messageStats = estimateSms(form.message_template);
    const unknownTags = findUnknownTags(form.message_template);

    return (
        <form className="campaign-composer glass-panel" onSubmit={submit} noValidate>
            <div className="sales-form-grid">
                <label className="sales-form-group">
                    <span>Title *</span>
                    <input
                        className="sales-input"
                        value={form.title}
                        onChange={(event) => set({ title: event.target.value })}
                    />
                </label>

                <label className="sales-form-group">
                    <span>Sender ID * (max 11)</span>
                    <input
                        className="sales-input"
                        maxLength={11}
                        value={form.sender_id}
                        onChange={(event) => set({ sender_id: event.target.value })}
                    />
                </label>

                <label className="sales-form-group sales-form-group-wide">
                    <span>Message template *</span>
                    <textarea
                        className="sales-input sales-textarea"
                        rows={4}
                        value={form.message_template}
                        onChange={(event) => set({ message_template: event.target.value })}
                    />
                    <span className="campaign-composer-meter">
                        {messageStats.length} chars / {messageStats.encoding} / {messageStats.segments} segment(s)
                    </span>
                </label>
            </div>

            <div className="campaign-merge-tags">
                <span className="sales-filters-label">Insert</span>
                {MERGE_TAGS.map((tag) => (
                    <button
                        key={tag}
                        type="button"
                        className="sales-chip"
                        onClick={() => appendTag(tag)}
                    >
                        {tag}
                    </button>
                ))}
            </div>

            {isLockedAudience && (
                <div className="campaign-audience-notice">
                    <span>
                        This draft targets {lockedLeadCount} selected lead(s). Segment filters are locked so the hand-picked audience stays exact.
                    </span>
                    <button
                        type="button"
                        className="sales-btn-link"
                        onClick={() => setPinnedCleared(true)}
                    >
                        Clear pinned leads and use filters
                    </button>
                </div>
            )}

            {requiresBroadAcknowledgement && (
                <label className="campaign-audience-notice warning">
                    <input
                        type="checkbox"
                        checked={broadAudienceAccepted}
                        onChange={(event) => setBroadAudienceAccepted(event.target.checked)}
                    />
                    <span>This draft targets every lead in your campaign scope. Confirm to save it.</span>
                </label>
            )}

            {isBroadAudience && !requiresBroadAcknowledgement && (
                <div className="campaign-audience-notice">
                    This draft targets every lead in your campaign scope. Sales launches
                    need a targeted audience or an administrator.
                </div>
            )}

            {unknownTags.length > 0 && (
                <div className="campaign-audience-notice danger">
                    Unknown merge tag(s): {unknownTags.join(', ')}
                </div>
            )}

            <div className="sales-filters-row sales-filters-chips">
                <span className="sales-filters-label">Status</span>
                {LEAD_STATUSES.map((status) => (
                    <button
                        key={status.value}
                        type="button"
                        className={`sales-chip ${form.target_statuses.includes(status.value) ? 'active' : ''}`}
                        aria-pressed={form.target_statuses.includes(status.value)}
                        disabled={isLockedAudience}
                        onClick={() => set({ target_statuses: toggleInArray(form.target_statuses, status.value) })}
                    >
                        {status.label}
                    </button>
                ))}
            </div>

            <div className="sales-filters-row sales-filters-chips">
                <span className="sales-filters-label">Source</span>
                {LEAD_SOURCES.map((source) => (
                    <button
                        key={source.value}
                        type="button"
                        className={`sales-chip ${form.target_lead_sources.includes(source.value) ? 'active' : ''}`}
                        aria-pressed={form.target_lead_sources.includes(source.value)}
                        disabled={isLockedAudience}
                        onClick={() => set({ target_lead_sources: toggleInArray(form.target_lead_sources, source.value) })}
                    >
                        {source.label}
                    </button>
                ))}
            </div>

            <div className="sales-filters-row sales-filters-chips">
                <span className="sales-filters-label">Level</span>
                {INSTITUTION_LEVELS.map((level) => (
                    <button
                        key={level.value}
                        type="button"
                        className={`sales-chip ${form.target_institution_levels.includes(level.value) ? 'active' : ''}`}
                        aria-pressed={form.target_institution_levels.includes(level.value)}
                        disabled={isLockedAudience}
                        onClick={() => set({ target_institution_levels: toggleInArray(form.target_institution_levels, level.value) })}
                    >
                        {level.label}
                    </button>
                ))}
            </div>

            <label className="sales-filters-toggle">
                <input
                    type="checkbox"
                    checked={form.only_with_demo_activity}
                    disabled={isLockedAudience}
                    onChange={(event) => set({ only_with_demo_activity: event.target.checked })}
                />
                <span>Only leads with a logged demo/meeting</span>
            </label>

            {error && <p className="sales-field-error">{error}</p>}

            <div className="sales-modal-footer">
                <button type="button" className="sales-btn-secondary" onClick={onCancel} disabled={saving}>
                    Cancel
                </button>
                <button type="submit" className="sales-btn-primary sales-btn-inline" disabled={saving}>
                    {saving ? 'Saving...' : 'Save draft'}
                </button>
            </div>
        </form>
    );
};

export default CampaignComposer;
