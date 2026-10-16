import React, { useState } from 'react';
import { AlertCircle, CalendarCog, DoorOpen, Plus, Save, Trash2, X } from 'lucide-react';
import PremiumButton from '../../../components/Common/PremiumButton';
import {
  createPeriod,
  createRoom,
  deletePeriod,
  deleteRoom,
  updatePeriod,
  updateRoom,
} from '../../../api/admin/academics';

const PERIOD_TYPES = [
  { value: 'LESSON', label: 'Lesson' },
  { value: 'BREAK', label: 'Break' },
  { value: 'ASSEMBLY', label: 'Assembly' },
];

const emptyPeriod = {
  name: '',
  period_type: 'LESSON',
  order: '',
  start_time: '08:00',
  end_time: '08:40',
};

const emptyRoom = { name: '', code: '', capacity: '' };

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

/** Client-side time guard mirroring the API rule (start strictly before end). */
const timeError = (start, end) => (start && end && start >= end ? 'End time must be after start time.' : '');

/**
 * Tabbed drawer for full CRUD over the school's periods and rooms.
 *
 * Both resources are tenant-scoped server-side and deletions are soft deletes, so
 * a period/room still referenced by lessons can always be retired safely.
 */
export default function PeriodRoomConfigDrawer({
  open,
  onClose,
  periods = [],
  rooms = [],
  onChanged,
  notify,
}) {
  const [tab, setTab] = useState('periods');
  const [periodForm, setPeriodForm] = useState(emptyPeriod);
  const [editingPeriodId, setEditingPeriodId] = useState(null);
  const [roomForm, setRoomForm] = useState(emptyRoom);
  const [editingRoomId, setEditingRoomId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const resetPeriodForm = () => {
    setPeriodForm(emptyPeriod);
    setEditingPeriodId(null);
    setError('');
  };

  const resetRoomForm = () => {
    setRoomForm(emptyRoom);
    setEditingRoomId(null);
    setError('');
  };

  const submitPeriod = async () => {
    if (!periodForm.name || !periodForm.order || !periodForm.start_time || !periodForm.end_time) {
      setError('Name, order, start and end time are all required.');
      return;
    }
    const guard = timeError(periodForm.start_time, periodForm.end_time);
    if (guard) {
      setError(guard);
      return;
    }

    const payload = {
      name: periodForm.name,
      period_type: periodForm.period_type,
      order: Number(periodForm.order),
      start_time: periodForm.start_time,
      end_time: periodForm.end_time,
    };

    setBusy(true);
    setError('');
    try {
      if (editingPeriodId) await updatePeriod(editingPeriodId, payload);
      else await createPeriod(payload);
      if (notify) notify(editingPeriodId ? 'Period updated.' : 'Period created.', 'success');
      resetPeriodForm();
      if (onChanged) await onChanged();
    } catch (err) {
      const message = parseApiError(err);
      setError(message);
      if (notify) notify(message, 'error');
      if (onChanged) await onChanged(); // rollback to server truth
    } finally {
      setBusy(false);
    }
  };

  const submitRoom = async () => {
    if (!roomForm.name) {
      setError('Room name is required.');
      return;
    }

    const payload = {
      name: roomForm.name,
      code: roomForm.code || '',
      capacity: roomForm.capacity ? Number(roomForm.capacity) : null,
    };

    setBusy(true);
    setError('');
    try {
      if (editingRoomId) await updateRoom(editingRoomId, payload);
      else await createRoom(payload);
      if (notify) notify(editingRoomId ? 'Room updated.' : 'Room created.', 'success');
      resetRoomForm();
      if (onChanged) await onChanged();
    } catch (err) {
      const message = parseApiError(err);
      setError(message);
      if (notify) notify(message, 'error');
      if (onChanged) await onChanged();
    } finally {
      setBusy(false);
    }
  };

  // --- removal handlers + view ---
  const removePeriod = async (period) => {
    setBusy(true);
    try {
      await deletePeriod(period.id);
      if (notify) notify(`"${period.name}" retired.`, 'success');
      if (onChanged) await onChanged();
    } catch (err) {
      if (notify) notify(parseApiError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const removeRoom = async (room) => {
    setBusy(true);
    try {
      await deleteRoom(room.id);
      if (notify) notify(`"${room.name}" retired.`, 'success');
      if (onChanged) await onChanged();
    } catch (err) {
      if (notify) notify(parseApiError(err), 'error');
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
        aria-label="Period and room configuration"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="tt-panel-head">
          <div className="tt-panel-title">
            <CalendarCog size={17} /> Period &amp; room configuration
          </div>
          <button type="button" className="tt-icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="tt-tabs">
          <button
            type="button"
            className={tab === 'periods' ? 'tt-active' : ''}
            onClick={() => { setTab('periods'); setError(''); }}
          >
            Periods ({periods.length})
          </button>
          <button
            type="button"
            className={tab === 'rooms' ? 'tt-active' : ''}
            onClick={() => { setTab('rooms'); setError(''); }}
          >
            Rooms ({rooms.length})
          </button>
        </div>

        <div className="tt-panel-body">
          {error ? (
            <div className="tt-banner tt-banner--error">
              <AlertCircle size={15} /> <span>{error}</span>
            </div>
          ) : null}

          {tab === 'periods' ? (
            <>
              <table className="tt-table">
                <thead>
                  <tr>
                    <th scope="col">Order</th>
                    <th scope="col">Name</th>
                    <th scope="col">Type</th>
                    <th scope="col">Window</th>
                    <th scope="col" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {periods.length === 0 ? (
                    <tr><td colSpan={5}>No periods yet — add the first one below.</td></tr>
                  ) : periods.map((period) => (
                    <tr key={period.id}>
                      <td>{period.order}</td>
                      <td>{period.name}</td>
                      <td>{period.period_type}</td>
                      <td>{period.start_time} – {period.end_time}</td>
                      <td>
                        <div className="tt-row-actions">
                          <button
                            type="button"
                            className="tt-icon-btn"
                            aria-label={`Edit ${period.name}`}
                            onClick={() => {
                              setEditingPeriodId(period.id);
                              setPeriodForm({
                                name: period.name,
                                period_type: period.period_type,
                                order: period.order,
                                start_time: period.start_time,
                                end_time: period.end_time,
                              });
                              setError('');
                            }}
                          >
                            <Save size={14} />
                          </button>
                          <button
                            type="button"
                            className="tt-icon-btn"
                            aria-label={`Retire ${period.name}`}
                            onClick={() => removePeriod(period)}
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

              {/* period inline form */}
              <div className="tt-inline-form">
                <label className="tt-field">
                  <span>Name</span>
                  <input
                    value={periodForm.name}
                    onChange={(e) => setPeriodForm({ ...periodForm, name: e.target.value })}
                    placeholder="Period 1"
                  />
                </label>
                <label className="tt-field">
                  <span>Type</span>
                  <select
                    value={periodForm.period_type}
                    onChange={(e) => setPeriodForm({ ...periodForm, period_type: e.target.value })}
                  >
                    {PERIOD_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>{type.label}</option>
                    ))}
                  </select>
                </label>
                <label className="tt-field">
                  <span>Order</span>
                  <input
                    type="number"
                    min="1"
                    value={periodForm.order}
                    onChange={(e) => setPeriodForm({ ...periodForm, order: e.target.value })}
                    placeholder="1"
                  />
                </label>
                <label className="tt-field">
                  <span>Start time</span>
                  <input
                    type="time"
                    value={periodForm.start_time}
                    onChange={(e) => setPeriodForm({ ...periodForm, start_time: e.target.value })}
                  />
                </label>
                <label className="tt-field">
                  <span>End time</span>
                  <input
                    type="time"
                    value={periodForm.end_time}
                    onChange={(e) => setPeriodForm({ ...periodForm, end_time: e.target.value })}
                  />
                </label>
                {timeError(periodForm.start_time, periodForm.end_time) ? (
                  <span className="tt-field-error tt-span-2">
                    {timeError(periodForm.start_time, periodForm.end_time)}
                  </span>
                ) : null}
                <div className="tt-inline-actions">
                  {editingPeriodId ? (
                    <PremiumButton variant="glass" size="sm" onClick={resetPeriodForm}>
                      Cancel
                    </PremiumButton>
                  ) : null}
                  <PremiumButton
                    variant="primary"
                    size="sm"
                    onClick={submitPeriod}
                    loading={busy}
                    disabled={busy}
                  >
                    <Plus size={14} className="u-mr-2" />
                    {editingPeriodId ? 'Save period' : 'Add period'}
                  </PremiumButton>
                </div>
              </div>
            </>
          ) : (
            <>
              <table className="tt-table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Code</th>
                    <th scope="col">Capacity</th>
                    <th scope="col" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {rooms.length === 0 ? (
                    <tr><td colSpan={4}>No rooms yet — add the first one below.</td></tr>
                  ) : rooms.map((room) => (
                    <tr key={room.id}>
                      <td>{room.name}</td>
                      <td>{room.code || '—'}</td>
                      <td>{room.capacity ?? '—'}</td>
                      <td>
                        <div className="tt-row-actions">
                          <button
                            type="button"
                            className="tt-icon-btn"
                            aria-label={`Edit ${room.name}`}
                            onClick={() => {
                              setEditingRoomId(room.id);
                              setRoomForm({
                                name: room.name,
                                code: room.code || '',
                                capacity: room.capacity ?? '',
                              });
                              setError('');
                            }}
                          >
                            <Save size={14} />
                          </button>
                          <button
                            type="button"
                            className="tt-icon-btn"
                            aria-label={`Retire ${room.name}`}
                            onClick={() => removeRoom(room)}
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

              {/* room inline form */}
              <div className="tt-inline-form">
                <label className="tt-field">
                  <span>Name</span>
                  <input
                    value={roomForm.name}
                    onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                    placeholder="Science Lab"
                  />
                </label>
                <label className="tt-field">
                  <span>Code</span>
                  <input
                    value={roomForm.code}
                    onChange={(e) => setRoomForm({ ...roomForm, code: e.target.value })}
                    placeholder="LAB1"
                  />
                </label>
                <label className="tt-field">
                  <span>Capacity</span>
                  <input
                    type="number"
                    min="0"
                    value={roomForm.capacity}
                    onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })}
                    placeholder="30"
                  />
                </label>
                <div className="tt-inline-actions">
                  {editingRoomId ? (
                    <PremiumButton variant="glass" size="sm" onClick={resetRoomForm}>
                      Cancel
                    </PremiumButton>
                  ) : null}
                  <PremiumButton
                    variant="primary"
                    size="sm"
                    onClick={submitRoom}
                    loading={busy}
                    disabled={busy}
                  >
                    <DoorOpen size={14} className="u-mr-2" />
                    {editingRoomId ? 'Save room' : 'Add room'}
                  </PremiumButton>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="tt-panel-foot">
          <PremiumButton variant="glass" size="sm" onClick={onClose}>Close</PremiumButton>
        </div>
      </div>
    </div>
  );
}