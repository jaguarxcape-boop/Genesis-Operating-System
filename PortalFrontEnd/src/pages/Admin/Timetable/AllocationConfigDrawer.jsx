import React, { useState } from 'react';
import { AlertCircle, GraduationCap, Plus, Save, Trash2, X } from 'lucide-react';
import PremiumButton from '../../../components/Common/PremiumButton';
import {
  createSubjectAllocation,
  deleteSubjectAllocation,
  updateSubjectAllocation,
} from '../../../api/admin/academics';

const emptyForm = {
  form: '',
  subject: '',
  periods_per_week: 4,
  allow_double_periods: false,
};

const parseApiError = (err) => {
  const data = err?.data ?? err?.body ?? null;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const parts = Object.entries(data).map(([key, value]) => {
      const text = Array.isArray(value) ? value.join(' ') : String(value);
      return key === 'detail' || key === 'non_field_errors' ? text : `${key}: ${text}`;
    });
    if (parts.length) return parts.join(' · ');
  }
  return err?.message || 'The server rejected this change.';
};

/** Subjects whose curriculum includes the given form id (empty id => all). */
const subjectsForForm = (subjects, formId) => {
  if (!formId) return subjects;
  return subjects.filter((subject) => {
    const offered = subject.forms_detail || subject.forms;
    if (!Array.isArray(offered) || offered.length === 0) return true;
    return offered.some((form) => {
      const id = typeof form === 'object' ? form?.id : form;
      return String(id) === String(formId);
    });
  });
};

/**
 * Drawer for CRUD over the term's weekly subject allocation rules — the input the
 * auto-generator reads. Rules whose (form, subject) pair has no teacher in Staff
 * Assignments are flagged, because the engine reports them as unplaced rather
 * than guessing a teacher.
 */
export default function AllocationConfigDrawer({
  open,
  onClose,
  termId,
  allocations = [],
  forms = [],
  subjects = [],
  notify,
  onChanged,
}) {
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const termAllocations = termId
    ? allocations.filter((row) => String(row.term) === String(termId))
    : allocations;

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setError('');
  };

  const submit = async () => {
    if (!termId) {
      setError('Select an academic term first.');
      return;
    }
    if (!form.form || !form.subject || !form.periods_per_week) {
      setError('Class, subject and periods per week are all required.');
      return;
    }

    const payload = {
      term: Number(termId),
      form: Number(form.form),
      subject: Number(form.subject),
      periods_per_week: Number(form.periods_per_week),
      allow_double_periods: Boolean(form.allow_double_periods),
    };

    setBusy(true);
    setError('');
    try {
      if (editingId) await updateSubjectAllocation(editingId, payload);
      else await createSubjectAllocation(payload);
      if (notify) notify(editingId ? 'Allocation updated.' : 'Allocation created.', 'success');
      resetForm();
      if (onChanged) await onChanged();
    } catch (err) {
      const message = parseApiError(err);
      setError(message);
      if (notify) notify(message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (allocation) => {
    setBusy(true);
    setError('');
    try {
      await deleteSubjectAllocation(allocation.id);
      if (notify) notify('Allocation retired.', 'success');
      if (editingId === allocation.id) resetForm();
      if (onChanged) await onChanged();
    } catch (err) {
      const message = parseApiError(err);
      setError(message);
      if (notify) notify(message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tt-overlay tt-overlay--right" role="presentation" onClick={onClose}>
      <div
        className="tt-panel tt-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Subject allocations"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="tt-panel-head">
          <div className="tt-panel-title">
            <GraduationCap size={17} /> Subject allocations
          </div>
          <button type="button" className="tt-icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="tt-panel-body">
          {error ? (
            <div className="tt-banner tt-banner--error">
              <AlertCircle size={15} /> <span>{error}</span>
            </div>
          ) : null}

          <p className="tt-hint">
            How many periods each subject needs per week, per class, for the selected term.
            The generator places exactly this many lessons where it can.
          </p>

          <AllocationTable
            allocations={termAllocations}
            busy={busy}
            onEdit={(allocation) => {
              setEditingId(allocation.id);
              setForm({
                form: String(allocation.form),
                subject: String(allocation.subject),
                periods_per_week: allocation.periods_per_week,
                allow_double_periods: Boolean(allocation.allow_double_periods),
              });
              setError('');
            }}
            onRemove={remove}
          />

          <AllocationForm
            form={form}
            setForm={setForm}
            forms={forms}
            subjects={subjects}
            editingId={editingId}
            busy={busy}
            onReset={resetForm}
            onSubmit={submit}
          />
        </div>

        <div className="tt-panel-foot">
          <PremiumButton variant="glass" size="sm" onClick={onClose}>Close</PremiumButton>
        </div>
      </div>
    </div>
  );
}

/** Rules table for the selected term, with per-row edit/retire actions. */
function AllocationTable({ allocations, busy, onEdit, onRemove }) {
  return (
    <table className="tt-table">
      <thead>
        <tr>
          <th scope="col">Class</th>
          <th scope="col">Subject</th>
          <th scope="col">/week</th>
          <th scope="col">Double</th>
          <th scope="col">Teacher</th>
          <th scope="col" aria-label="Actions" />
        </tr>
      </thead>
      <tbody>
        {allocations.length === 0 ? (
          <tr>
            <td colSpan={6}>No allocations for this term yet — add the first one below.</td>
          </tr>
        ) : allocations.map((allocation) => (
          <tr key={allocation.id}>
            <td>{allocation.form_detail?.name || allocation.form}</td>
            <td>{allocation.subject_detail?.name || allocation.subject}</td>
            <td>{allocation.periods_per_week}</td>
            <td>{allocation.allow_double_periods ? 'Yes' : '—'}</td>
            <td>
              {allocation.teacher?.name || (
                <span className="tt-chip tt-chip--WARNING">Unassigned</span>
              )}
            </td>
            <td>
              <div className="tt-row-actions">
                <button
                  type="button"
                  className="tt-icon-btn"
                  aria-label={`Edit ${allocation.subject_detail?.name || 'allocation'}`}
                  onClick={() => onEdit(allocation)}
                >
                  <Save size={14} />
                </button>
                <button
                  type="button"
                  className="tt-icon-btn"
                  aria-label={`Retire ${allocation.subject_detail?.name || 'allocation'}`}
                  onClick={() => onRemove(allocation)}
                  disabled={busy}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Inline create/update form; subjects are filtered to the chosen class. */
function AllocationForm({
  form,
  setForm,
  forms,
  subjects,
  editingId,
  busy,
  onReset,
  onSubmit,
}) {
  return (
    <div className="tt-inline-form">
      <label className="tt-field">
        <span>Class</span>
        <select
          value={form.form}
          onChange={(event) => setForm({ ...form, form: event.target.value, subject: '' })}
        >
          <option value="">Select class</option>
          {forms.map((row) => (
            <option key={row.id} value={row.id}>{row.name}</option>
          ))}
        </select>
      </label>

      <label className="tt-field">
        <span>Subject</span>
        <select
          value={form.subject}
          onChange={(event) => setForm({ ...form, subject: event.target.value })}
        >
          <option value="">Select subject</option>
          {subjectsForForm(subjects, form.form).map((subject) => (
            <option key={subject.id} value={subject.id}>{subject.name}</option>
          ))}
        </select>
      </label>

      <label className="tt-field">
        <span>Periods / week</span>
        <input
          type="number"
          min="1"
          max="20"
          value={form.periods_per_week}
          onChange={(event) => setForm({ ...form, periods_per_week: event.target.value })}
        />
      </label>

      <label className="tt-field">
        <span>Double periods</span>
        <select
          value={form.allow_double_periods ? 'yes' : 'no'}
          onChange={(event) => setForm({
            ...form,
            allow_double_periods: event.target.value === 'yes',
          })}
        >
          <option value="no">Not allowed</option>
          <option value="yes">Allowed when adjacent</option>
        </select>
      </label>

      <div className="tt-inline-actions">
        {editingId ? (
          <PremiumButton variant="glass" size="sm" onClick={onReset}>
            Cancel
          </PremiumButton>
        ) : null}
        <PremiumButton
          variant="primary"
          size="sm"
          onClick={onSubmit}
          loading={busy}
          disabled={busy}
        >
          <Plus size={14} className="u-mr-2" />
          {editingId ? 'Save allocation' : 'Add allocation'}
        </PremiumButton>
      </div>
    </div>
  );
}