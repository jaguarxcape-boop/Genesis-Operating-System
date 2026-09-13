import React, { useEffect, useState } from 'react';
import useSalesStore from '../../store/salesStore';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import {
    INSTITUTION_LEVELS,
    LEAD_PRIORITIES,
    LEAD_SOURCES,
} from './salesConstants';

const EMPTY_FORM = {
    school_name: '',
    institution_level: 'basic',
    admin_email: '',
    phone_number: '',
    location: '',
    subdomain: '',
    approximate_population: '',
    current_system: '',
    pain_points: '',
    modules_interested: '',
    lead_source: 'COLD_CALL',
    priority: 'MEDIUM',
};

const REQUIRED = ['school_name', 'institution_level', 'admin_email', 'phone_number', 'location'];

/**
 * In-portal lead intake. Reports field-level server errors (from the API's 400
 * payload) inline, and falls back to client-side required-field validation.
 */
const LeadCreateModal = ({ isOpen, onClose }) => {
    const createLead = useSalesStore((state) => state.createLead);
    const isMutating = useSalesStore((state) => state.isMutating);
    const fieldErrors = useSalesStore((state) => state.fieldErrors);
    const clearError = useSalesStore((state) => state.clearError);
    const { notify, confirm } = usePremiumNotification();

    const [form, setForm] = useState(EMPTY_FORM);
    const [localErrors, setLocalErrors] = useState({});

    useEffect(() => {
        if (isOpen) {
            setForm(EMPTY_FORM);
            setLocalErrors({});
            clearError();
        }
    }, [isOpen, clearError]);

    const isDirty = JSON.stringify(form) !== JSON.stringify(EMPTY_FORM);

    const requestClose = async () => {
        if (isDirty) {
            const ok = await confirm(
                'Discard this lead?',
                'You have unsaved changes. They will be lost.',
                { confirmText: 'Discard', variant: 'danger' }
            );
            if (!ok) return;
        }
        onClose();
    };

    useEffect(() => {
        if (!isOpen) return undefined;
        const onKey = (event) => {
            if (event.key === 'Escape') requestClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, form]);

    if (!isOpen) return null;

    const handleChange = (event) => {
        const { name, value } = event.target;
        setForm((prev) => ({ ...prev, [name]: value }));
        setLocalErrors((prev) => ({ ...prev, [name]: undefined }));
    };

    const validate = () => {
        const errors = {};
        REQUIRED.forEach((field) => {
            if (!String(form[field] || '').trim()) {
                errors[field] = 'This field is required.';
            }
        });
        if (form.admin_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.admin_email)) {
            errors.admin_email = 'Enter a valid email address.';
        }
        setLocalErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (!validate()) return;

        const payload = { ...form };
        Object.keys(payload).forEach((key) => {
            if (payload[key] === '') delete payload[key];
        });
        if (payload.approximate_population !== undefined) {
            payload.approximate_population = Number(payload.approximate_population);
        }

        try {
            await createLead(payload);
            notify(`${form.school_name} added to the pipeline.`, 'success');
            onClose();
        } catch (error) {
            notify(error.message || 'Could not create the lead.', 'error');
        }
    };

    const errorFor = (field) => {
        const serverError = fieldErrors && fieldErrors[field];
        if (serverError) {
            return Array.isArray(serverError) ? serverError[0] : serverError;
        }
        return localErrors[field];
    };

    const renderError = (field) =>
        errorFor(field) ? <span className="sales-field-error">{errorFor(field)}</span> : null;

    return (
        <div className="sales-modal-overlay" onClick={requestClose}>
            <div
                className="sales-modal glass-panel"
                role="dialog"
                aria-modal="true"
                aria-label="Add lead"
                onClick={(event) => event.stopPropagation()}
            >
                <header className="sales-modal-header">
                    <div>
                        <h2 className="sales-modal-title">Add a lead</h2>
                        <p className="sales-modal-subtitle">Capture an outbound prospect.</p>
                    </div>
                    <button type="button" className="sales-detail-close" onClick={requestClose} aria-label="Close">
                        &times;
                    </button>
                </header>

                <form className="sales-modal-body" onSubmit={handleSubmit} noValidate>
                    <div className="sales-form-grid">
                        <label className="sales-form-group sales-form-group-wide">
                            <span>School name *</span>
                            <input name="school_name" value={form.school_name} onChange={handleChange} className="sales-input" />
                            {renderError('school_name')}
                        </label>

                        <label className="sales-form-group">
                            <span>Institution level *</span>
                            <select name="institution_level" value={form.institution_level} onChange={handleChange} className="sales-input">
                                {INSTITUTION_LEVELS.map((level) => (
                                    <option key={level.value} value={level.value}>{level.label}</option>
                                ))}
                            </select>
                            {renderError('institution_level')}
                        </label>

                        <label className="sales-form-group">
                            <span>Location *</span>
                            <input name="location" value={form.location} onChange={handleChange} className="sales-input" placeholder="e.g. Accra" />
                            {renderError('location')}
                        </label>

                        <label className="sales-form-group">
                            <span>Contact email *</span>
                            <input name="admin_email" type="email" value={form.admin_email} onChange={handleChange} className="sales-input" />
                            {renderError('admin_email')}
                        </label>

                        <label className="sales-form-group">
                            <span>Phone number *</span>
                            <input name="phone_number" value={form.phone_number} onChange={handleChange} className="sales-input" placeholder="e.g. 0500000000" />
                            {renderError('phone_number')}
                        </label>

                        <label className="sales-form-group">
                            <span>Desired subdomain</span>
                            <input name="subdomain" value={form.subdomain} onChange={handleChange} className="sales-input" placeholder="e.g. stfrancis" />
                        </label>

                        <label className="sales-form-group">
                            <span>Approx. population</span>
                            <input name="approximate_population" type="number" min="0" value={form.approximate_population} onChange={handleChange} className="sales-input" />
                        </label>

                        <label className="sales-form-group">
                            <span>Lead source</span>
                            <select name="lead_source" value={form.lead_source} onChange={handleChange} className="sales-input">
                                {LEAD_SOURCES.map((source) => (
                                    <option key={source.value} value={source.value}>{source.label}</option>
                                ))}
                            </select>
                        </label>

                        <label className="sales-form-group">
                            <span>Priority</span>
                            <select name="priority" value={form.priority} onChange={handleChange} className="sales-input">
                                {LEAD_PRIORITIES.map((priority) => (
                                    <option key={priority.value} value={priority.value}>{priority.label}</option>
                                ))}
                            </select>
                        </label>
                        <label className="sales-form-group sales-form-group-wide">
                            <span>Current system</span>
                            <input name="current_system" value={form.current_system} onChange={handleChange} className="sales-input" placeholder="What do they use today?" />
                        </label>

                        <label className="sales-form-group sales-form-group-wide">
                            <span>Modules of interest</span>
                            <input name="modules_interested" value={form.modules_interested} onChange={handleChange} className="sales-input" placeholder="e.g. Finance, Grading" />
                        </label>

                        <label className="sales-form-group sales-form-group-wide">
                            <span>Pain points</span>
                            <textarea name="pain_points" value={form.pain_points} onChange={handleChange} rows={3} className="sales-input sales-textarea" />
                        </label>
                    </div>

                    <footer className="sales-modal-footer">
                        <button type="button" className="sales-btn-secondary" onClick={requestClose} disabled={isMutating}>
                            Cancel
                        </button>
                        <button type="submit" className="sales-btn-primary sales-btn-inline" disabled={isMutating}>
                            {isMutating ? 'Saving...' : 'Add lead'}
                        </button>
                    </footer>
                </form>
            </div>
        </div>
    );
};

export default LeadCreateModal;
