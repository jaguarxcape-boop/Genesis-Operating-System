import React from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import { dayLabel } from './timetableSlots';

/**
 * One (day × period) slot of the weekly matrix.
 *
 * Kept deliberately quiet so the grid reads like a printed timetable:
 *  - occupied -> subject line, then teacher and room in muted type
 *  - vacant   -> a faint "Add lesson" affordance, not a call to action
 *  - warning  -> clash banner returned by POST /timetables/check-clash/
 *
 * Break/assembly periods are not rendered here: the grid draws them as a single
 * row spanning the whole week, because no lesson can ever be scheduled into them.
 *
 * `showForm` is only set when a cell can hold lessons of more than one class
 * (teacher/room scope, or "All classes"), because repeating the class name in
 * every cell of a class timetable is noise. A (day, period) cell can hold
 * several lessons in those scopes, so the first one renders plus a "+N more"
 * badge instead of later entries silently overwriting earlier ones.
 */
export default function TimetableGridCell({ period, day, views, warning, onOpen, showForm = false }) {
  const cellViews = views || [];

  if (cellViews.length === 0) {
    return (
      <td className="tt-slot">
        <button
          type="button"
          className={`tt-cell tt-cell--vacant${warning ? ' tt-cell--clash' : ''}`}
          onClick={() => onOpen(null, { day, period })}
          title={`Add a lesson to ${dayLabel(day)} · ${period.name}`}
        >
          <Plus size={13} aria-hidden="true" />
          <span>Add lesson</span>
        </button>
        {warning ? (
          <span className="tt-cell-warning">
            <AlertTriangle size={12} aria-hidden="true" /> {warning}
          </span>
        ) : null}
      </td>
    );
  }

  const [primary, ...overflow] = cellViews;
  const { entry, subjectName, teacherName, roomName, formName } = primary;

  return (
    <td className="tt-slot">
      <button
        type="button"
        className={`tt-cell tt-cell--occupied${warning ? ' tt-cell--clash' : ''}`}
        onClick={() => onOpen(entry, { day, period })}
        title={[
          `${dayLabel(day)} · ${period.name}`,
          subjectName,
          teacherName,
          roomName,
          showForm ? formName : null,
          entry.status || null,
        ].filter(Boolean).join(' · ')}
      >
        <span className="tt-cell-subject">{subjectName}</span>
        <span className="tt-cell-meta">{teacherName}</span>
        <span className="tt-cell-meta tt-cell-meta--room">{roomName}</span>
        {showForm ? <span className="tt-cell-class">{formName}</span> : null}
        {overflow.length > 0 ? (
          <span
            className="tt-cell-more"
            title={overflow.map((item) => `${item.subjectName} (${item.formName})`).join(', ')}
          >
            +{overflow.length} more
          </span>
        ) : null}
        {/* DRAFT is the status the generator writes, so only the states a
            headmaster has to act on get a visible chip. */}
        {entry.status && entry.status !== 'DRAFT' ? (
          <span className={`tt-chip tt-chip--${entry.status}`}>{entry.status}</span>
        ) : null}
        {warning ? (
          <span className="tt-cell-warning">
            <AlertTriangle size={12} aria-hidden="true" /> {warning}
          </span>
        ) : null}
      </button>
    </td>
  );
}
