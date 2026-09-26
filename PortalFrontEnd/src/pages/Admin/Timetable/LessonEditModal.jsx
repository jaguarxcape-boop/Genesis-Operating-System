import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, CalendarClock, Loader2, Save, Trash2, X } from 'lucide-react';
import PremiumButton from '../../../components/Common/PremiumButton';
import {
  checkTimetableClash,
  createTimetable,
  deleteTimetable,
  updateTimetable,
} from '../../../api/admin/academics';
import { WEEK_DAYS, dayLabel, periodWindow } from './timetableSlots';

const CLASH_LABELS = {
  teacher: 'Teacher already booked',
  form: 'Class already has a lesson',
  room: 'Room already in use',
};

/** Normalise whatever the API client throws into field errors + a message. */
const parseApiError = (err) => {
  const data = err?.data ?? err?.body ?? null;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const fieldErrors = {};
    let message = '';
    Object.entries(data).forEach(([key, value]) => {
      const text = Array.isArray(value) ? value.join(' ') : String(value);
      if (key === 'detail' || key === 'non_field_errors') message = text;
      else fieldErrors[key] = text;
    });
    return { fieldErrors, message: message || 'The server rejected this lesson.' };
  }
  return { fieldErrors: {}, message: err?.message || 'The server rejected this lesson.' };
};

/**
 * Create/edit a single timetable lesson.
 *
 * A selected period is authoritative for the time window (the API mirrors
 * start_time/end_time from it), so this form collects no raw times. Every input
 * change fires a debounced (300ms) dry run against POST /timetables/check-clash/,
 * passing `exclude_id` while editing so a lesson never clashes with itself.
 * Clash feedback is a non-blocking banner — the API remains the authority.
 *
 * The header states the slot being edited ("Monday · Period 1") so the modal is
 * anchored to the cell the user clicked, and an existing lesson can be removed
 * with a two-step confirmation (DELETE /timetables/<id>/, a soft delete).
 */
export default function LessonEditModal({
  open,
  entry = null,
  defaults = null,
  options = {},
  onClose,
  onSaved,
  onRemoved,
  onSaveFailed,
  onClash,
  notify,
}) {
  const entryId = entry?.id ?? null;
  const defaultDay = defaults?.day ?? null;
  const defaultPeriodId = defaults?.period?.id ?? null;

  const [draft, setDraft] = useState({});
  const [clash, setClash] = useState(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formMessage, setFormMessage] = useState('');

  /* Reset the form whenever the modal opens for a different slot. */
  useEffect(() => {
    if (!open) return;
    setDraft({
      term: entry?.term ?? defaults?.term ?? '',
      form: entry?.form ?? '',
      subject: entry?.subject ?? '',
      teacher: entry?.teacher ?? '',
      room: entry?.room ?? '',
      period: entry?.period ?? defaultPeriodId ?? '',
      day_of_week: entry?.day_of_week ?? defaultDay ?? 1,
    });
    setClash(null);
    setFieldErrors({});
    setFormMessage('');
    setConfirmRemove(false);
    // Keyed on primitives only: entry/defaults are fresh objects each render and
    // depending on them would re-run (and re-reset) this effect forever.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, entryId, defaultDay, defaultPeriodId]);

  /* Debounced clash pre-check (300ms) on every input change. */
  useEffect(() => {
    if (!open) return undefined;
    const { term, form, subject, teacher, period, day_of_week: day, room } = draft;
    if (!term || !form || !subject || !teacher || !period || !day) {
      setClash(null);
      return undefined;
    }

    setChecking(true);
    const handle = setTimeout(async () => {
      try {
        const payload = {
          term: Number(term),
          form: Number(form),
          period: Number(period),
          teacher: Number(teacher),
          day_of_week: Number(day),
        };
        if (room) payload.room = Number(room);
        if (entryId) payload.exclude_id = entryId;
        const result = await checkTimetableClash(payload);
        const hasClash = Boolean(result?.has_clash);
        setClash(hasClash ? result : null);
        if (hasClash && onClash) {
          onClash({
            day: Number(day),
            period: Number(period),
            message: result.message,
            clash_type: result.clash_type,
          });
        }
      } catch {
        // Incomplete or foreign payloads answer 400 {detail}; keep the banner quiet.
        setClash(null);
      } finally {
        setChecking(false);
      }
    }, 300);

    return () => {
      clearTimeout(handle);
      setChecking(false);
    };
  }, [open, draft, entryId, onClash]);

  const update = useCallback((field, value) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  const handleSave = async () => {
    const required = ['term', 'form', 'subject', 'teacher', 'period', 'day_of_week'];
    const missing = required.filter((field) => !draft[field]);
    if (missing.length) {
      setFormMessage(`Please complete: ${missing.join(', ')}.`);
      return;
    }

    const payload = {
      term: Number(draft.term),
      form: Number(draft.form),
      subject: Number(draft.subject),
      teacher: Number(draft.teacher),
      period: Number(draft.period),
      day_of_week: Number(draft.day_of_week),
      room: draft.room ? Number(draft.room) : null,
    };

    setSaving(true);
    setFormMessage('');
    try {
      const saved = entryId
        ? await updateTimetable(entryId, payload)
        : await createTimetable(payload);
      if (notify) notify(entryId ? 'Lesson updated.' : 'Lesson scheduled.', 'success');
      onSaved(saved, { mode: entryId ? 'update' : 'create' });
    } catch (err) {
      const { fieldErrors: apiFieldErrors, message } = parseApiError(err);
      setFieldErrors(apiFieldErrors);
      setFormMessage(message);
      if (notify) notify(message, 'error');
      // Rollback: ask the container to refetch so the grid mirrors server truth
      // (covers server-side validation and DB integrity-constraint failures).
      if (onSaveFailed) onSaveFailed();
    } finally {
      setSaving(false);
    }
  };

  /**
   * Remove the lesson being edited. Deleting is a soft delete server-side, so a
   * single mis-click would be recoverable, but the timetable is a published
   * artefact — the first click only arms the confirmation.
   */
  const handleRemove = async () => {
    if (!entryId || removing) return;
    if (!confirmRemove) {
      setConfirmRemove(true);
      setFormMessage('');
      return;
    }
    setRemoving(true);
    try {
      await deleteTimetable(entryId);
      if (notify) notify('Lesson removed from the timetable.', 'success');
      if (onRemoved) onRemoved(entry);
      else onClose();
    } catch (err) {
      const { message } = parseApiError(err);
      setFormMessage(message);
      if (notify) notify(message, 'error');
      if (onSaveFailed) onSaveFailed();
    } finally {
      setRemoving(false);
      setConfirmRemove(false);
    }
  };

  if (!open) return null;

  const { terms = [], forms = [], subjects = [], teachers = [], rooms = [], periods = [] } = options;
  const lessonPeriods = periods.filter(
    (period) => period.period_type === 'LESSON' || String(period.id) === String(draft.period)
  );
  const selectedPeriod = periods.find((period) => String(period.id) === String(draft.period));

  /* Anchor the modal to the cell the user clicked: "Monday · Period 1". */
  const slotDay = entry?.day_of_week ?? defaultDay ?? 1;
  const slotPeriod = periods.find(
    (period) => String(period.id) === String(entry?.period ?? defaultPeriodId)
  );
  const slotLabel = `${dayLabel(slotDay)} · ${slotPeriod?.name || 'No period'}`;

  const errorFor = (field) => (fieldErrors[field] ? (
    <span className="tt-field-error">{fieldErrors[field]}</span>
  ) : null);

  return (
    <div className="tt-overlay tt-overlay--center" role="presentation" onClick={onClose}>
      <div
        className="tt-panel tt-modal"
        role="dialog"
        aria-modal="true"
        aria-label={entryId ? `Edit lesson — ${slotLabel}` : `Add lesson — ${slotLabel}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="tt-panel-head">
          <div className="tt-panel-title-wrap">
            <div className="tt-panel-title">
              <CalendarClock size={17} />
              {slotLabel}
            </div>
            <p className="tt-panel-subtitle">
              {entryId
                ? 'Lesson details. Change the fields below, or remove the lesson.'
                : 'Nothing is scheduled in this slot yet.'}
              {slotPeriod ? ` ${periodWindow(slotPeriod)}.` : ''}
            </p>
          </div>
          <button type="button" className="tt-icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="tt-panel-body">
          {clash ? (
            <div className="tt-banner tt-banner--warning">
              <AlertTriangle size={15} />
              <span>
                <strong>{CLASH_LABELS[clash.clash_type] || 'Clash detected'}:</strong> {clash.message}
                {' '}Review the slot, then save again to let the server re-validate.
              </span>
            </div>
          ) : null}

          {formMessage ? (
            <div className="tt-banner tt-banner--error">
              <AlertCircle size={15} />
              <span>{formMessage}</span>
            </div>
          ) : null}

          <div className="tt-form-grid">
            <label className="tt-field">
              <span>Term</span>
              <select value={draft.term ?? ''} onChange={(e) => update('term', e.target.value)}>
                <option value="">Select term</option>
                {terms.map((term) => (
                  <option key={term.id} value={term.id}>
                    {term.name || term.term_display || term.term}
                    {term.year_detail?.year ? ` · ${term.year_detail.year}` : ''}
                  </option>
                ))}
              </select>
              {errorFor('term')}
            </label>

            <label className="tt-field">
              <span>Day</span>
              <select
                value={draft.day_of_week ?? 1}
                onChange={(e) => update('day_of_week', e.target.value)}
              >
                {WEEK_DAYS.map((day) => (
                  <option key={day.value} value={day.value}>{day.label}</option>
                ))}
              </select>
              {errorFor('day_of_week')}
            </label>

            <label className="tt-field">
              <span>Class / Form</span>
              <select value={draft.form ?? ''} onChange={(e) => update('form', e.target.value)}>
                <option value="">Select class</option>
                {forms.map((form) => (
                  <option key={form.id} value={form.id}>{form.name}</option>
                ))}
              </select>
              {errorFor('form')}
            </label>

            <label className="tt-field">
              <span>Subject</span>
              <select value={draft.subject ?? ''} onChange={(e) => update('subject', e.target.value)}>
                <option value="">Select subject</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>{subject.name}</option>
                ))}
              </select>
              {errorFor('subject')}
            </label>

            <label className="tt-field">
              <span>Teacher</span>
              <select value={draft.teacher ?? ''} onChange={(e) => update('teacher', e.target.value)}>
                <option value="">Select teacher</option>
                {teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {`${teacher.user_first_name || ''} ${teacher.user_last_name || ''}`.trim()
                      || `Staff #${teacher.id}`}
                  </option>
                ))}
              </select>
              {errorFor('teacher')}
            </label>

            <label className="tt-field">
              <span>Period</span>
              <select value={draft.period ?? ''} onChange={(e) => update('period', e.target.value)}>
                <option value="">Select period</option>
                {lessonPeriods.map((period) => (
                  <option key={period.id} value={period.id}>
                    {period.name} ({period.start_time}–{period.end_time})
                  </option>
                ))}
              </select>
              {errorFor('period')}
              {selectedPeriod ? (
                <span className="tt-hint">
                  Lesson times follow the selected period (the server mirrors start/end).
                </span>
              ) : null}
            </label>

            <label className="tt-field tt-span-2">
              <span>Room (optional)</span>
              <select value={draft.room ?? ''} onChange={(e) => update('room', e.target.value)}>
                <option value="">No room allocated</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name}{room.code ? ` (${room.code})` : ''}
                  </option>
                ))}
              </select>
              {errorFor('room')}
            </label>
          </div>

          {checking ? (
            <span className="tt-hint">
              <Loader2 size={12} /> Checking for clashes…
            </span>
          ) : null}
        </div>

        <div className="tt-panel-foot">
          {entryId ? (
            <button
              type="button"
              className={`tt-danger-btn${confirmRemove ? ' tt-danger-btn--armed' : ''}`}
              onClick={handleRemove}
              disabled={removing || saving}
            >
              <Trash2 size={14} className="u-mr-2" />
              {removing ? 'Removing…' : confirmRemove ? 'Confirm remove' : 'Remove lesson'}
            </button>
          ) : null}
          <div className="tt-panel-foot-actions">
            <PremiumButton variant="glass" size="sm" onClick={onClose}>Cancel</PremiumButton>
            <PremiumButton
              variant="primary"
              size="sm"
              onClick={handleSave}
              loading={saving}
              disabled={saving || removing}
            >
              <Save size={14} className="u-mr-2" />
              {entryId ? 'Save changes' : 'Add lesson'}
            </PremiumButton>
          </div>
        </div>
      </div>
    </div>
  );
}
