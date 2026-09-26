import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarCog,
  DoorOpen,
  LayoutGrid,
  List,
  PanelRightClose,
  PanelRightOpen,
  RefreshCcw,
  School,
  Sparkles,
  Users,
} from 'lucide-react';
import GlassCard from '../../../components/Common/GlassCard';
import PremiumButton from '../../../components/Common/PremiumButton';
import { usePremiumNotification } from '../../../context/PremiumNotificationProvider';
import {
  getForms,
  getPeriods,
  getRooms,
  getSubjectAllocations,
  getSubjects,
  getTerms,
  getTimetables,
} from '../../../api/admin/academics';
import { getStaff } from '../../../api/admin/people';
import { dayLabel, isLessonPeriod, slotKey } from './timetableSlots';
import TimetableGrid from './TimetableGrid';
import TimetableSetupSteps from './TimetableSetupSteps';
import LessonEditModal from './LessonEditModal';
import PeriodRoomConfigDrawer from './PeriodRoomConfigDrawer';
import AllocationConfigDrawer from './AllocationConfigDrawer';
import GenerateTimetableModal from './GenerateTimetableModal';
import UnallocatedSubjectSidebar from './UnallocatedSubjectSidebar';
import './TimetableAdmin.css';

/** DRF answers lists with {count,next,previous,results}; tolerate both shapes. */
const unwrap = (response) => {
  if (!response) return [];
  if (Array.isArray(response)) return response;
  if (Array.isArray(response.results)) return response.results;
  return [];
};

/**
 * Timetable admin workspace.
 *
 * Information hierarchy, top to bottom:
 *   1. term / class selector (who this timetable belongs to)
 *   2. the weekly grid — the school's configured periods as rows, the school
 *      week as columns, lessons inside the cells
 *   3. timetable actions (Generate, Refresh, Grid/List)
 *   4. secondary information (setup progress, allocation rules, teacher
 *      workload) behind the "Setup & insights" panel and the config drawers
 *
 * Owns the global filters (term / class / scope / view mode), loads the school's
 * periods, rooms and timetable entries, and composes the weekly grid, the lesson
 * modal and the period/room configuration drawer. Cross-tenant safety is
 * enforced by the API (school-scoped querysets), so this component only renders
 * what the server returns for the current tenant.
 */
export default function TimetableAdminContainer() {
  const { notify } = usePremiumNotification();

  const [termId, setTermId] = useState('');
  const [formId, setFormId] = useState('');
  const [viewMode, setViewMode] = useState('grid');
  const [scope, setScope] = useState('class'); // 'class' | 'teacher' | 'room'
  const [teacherId, setTeacherId] = useState('');
  const [roomId, setRoomId] = useState('');

  const [terms, setTerms] = useState([]);
  const [forms, setForms] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [entries, setEntries] = useState([]);
  const [allocations, setAllocations] = useState([]);

  const [loading, setLoading] = useState(true);
  const [gridLoading, setGridLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [showConfig, setShowConfig] = useState(false);
  const [showAllocations, setShowAllocations] = useState(false);
  const [showGenerate, setShowGenerate] = useState(false);
  const [editing, setEditing] = useState(null); // { entry, defaults }
  const [clashWarnings, setClashWarnings] = useState({});
  // Secondary panel (setup links, allocation progress, teacher workload) starts
  // closed so the weekly grid owns the screen.
  const [showPanel, setShowPanel] = useState(false);

  /* Weekly allocation rules — the generator's input, also driving the sidebar. */
  const loadAllocations = useCallback(async () => {
    try {
      setAllocations(unwrap(await getSubjectAllocations()));
    } catch (err) {
      setAllocations([]);
      if (notify) notify(err?.message || 'Could not load subject allocations.', 'error');
    }
  }, [notify]);

  /* Reference data: terms, classes, subjects, staff, periods, rooms. */
  const loadReferenceData = useCallback(async () => {
    const [termsRes, formsRes, subjectsRes, staffRes, periodsRes, roomsRes] = await Promise.all([
      getTerms(),
      getForms(),
      getSubjects(),
      getStaff(),
      getPeriods(),
      getRooms(),
    ]);

    const termRows = unwrap(termsRes);
    const formRows = unwrap(formsRes);

    setTerms(termRows);
    setForms(formRows);
    setSubjects(unwrap(subjectsRes));
    setTeachers(unwrap(staffRes));
    // Periods arrive ordered by (order, start_time) from the API — keep that order.
    setPeriods(unwrap(periodsRes));
    setRooms(unwrap(roomsRes));

    setTermId((current) => {
      if (current) return current;
      const active = termRows.find((term) => term.is_active);
      return String(active?.id ?? termRows[0]?.id ?? '');
    });
    setFormId((current) => current || String(formRows[0]?.id ?? ''));
  }, []);

  /* Timetable entries for the selected term / class. */
  const loadEntries = useCallback(async () => {
    if (!termId) {
      setEntries([]);
      return;
    }
    setGridLoading(true);
    try {
      // Load the whole term once: the class/teacher/room scopes and the sidebar's
      // workload meters are all derived from this single result set, so switching
      // scope or class never needs another round trip.
      setEntries(unwrap(await getTimetables({ term: termId })));
    } catch (err) {
      setEntries([]);
      if (notify) notify(err?.message || 'Could not load timetable entries.', 'error');
    } finally {
      setGridLoading(false);
    }
  }, [termId, notify]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      await Promise.all([loadReferenceData(), loadAllocations()]);
    } catch (err) {
      setLoadError(err?.message || 'Could not load the timetable configuration.');
    } finally {
      setLoading(false);
    }
  }, [loadReferenceData, loadAllocations]);

  useEffect(() => { loadAll(); }, [loadAll]);
  useEffect(() => { loadEntries(); }, [loadEntries]);

  /* --- derived views + actions --- */
  const lookups = useMemo(() => ({
    subjects: new Map(subjects.map((s) => [String(s.id), s])),
    teachers: new Map(teachers.map((t) => [String(t.id), t])),
    rooms: new Map(rooms.map((r) => [String(r.id), r])),
    forms: new Map(forms.map((f) => [String(f.id), f])),
  }), [subjects, teachers, rooms, forms]);

  /** Display name for a lesson's teacher, falling back to the staff roster. */
  const teacherName = useCallback((entry) => {
    const teacher = lookups.teachers.get(String(entry.teacher));
    return entry.class_teacher_name
      || `${teacher?.user_first_name || ''} ${teacher?.user_last_name || ''}`.trim()
      || 'Unassigned';
  }, [lookups]);

  /** Lessons visible in the current scope: class (form), teacher or room. */
  const scopedEntries = useMemo(() => {
    if (scope === 'teacher') {
      if (!teacherId) return [];
      return entries.filter((entry) => String(entry.teacher) === String(teacherId));
    }
    if (scope === 'room') {
      if (!roomId) return [];
      return entries.filter((entry) => entry.room && String(entry.room) === String(roomId));
    }
    // Class scope: a specific form, or every form when "All classes" is chosen.
    if (!formId) return entries;
    return entries.filter((entry) => String(entry.form) === String(formId));
  }, [entries, scope, teacherId, roomId, formId]);

  const { cellViews, unscheduledCount } = useMemo(() => {
    const views = new Map();
    let unscheduled = 0;
    scopedEntries.forEach((entry) => {
      if (!entry.period) {
        unscheduled += 1;
        return;
      }
      const room = entry.room ? lookups.rooms.get(String(entry.room)) : null;
      const form = lookups.forms.get(String(entry.form));
      const view = {
        entry,
        subjectName: entry.subject_detail?.name
          || lookups.subjects.get(String(entry.subject))?.name || 'Subject',
        teacherName: teacherName(entry),
        roomName: room ? `${room.name}${room.code ? ` (${room.code})` : ''}` : 'No room',
        formName: entry.form_detail?.name || form?.name || 'Class',
      };
      // One array per slot: "All classes" can legitimately stack several lessons in
      // the same cell, and the cell renders them instead of dropping the extras.
      const key = slotKey(entry.day_of_week, entry.period);
      const bucket = views.get(key);
      if (bucket) bucket.push(view); else views.set(key, [view]);
    });
    return { cellViews: views, unscheduledCount: unscheduled };
  }, [scopedEntries, lookups, teacherName]);

  /* Sidebar meters: per-subject placement progress and term-wide teacher load. */
  const sidebarData = useMemo(() => {
    const termAllocations = allocations.filter((row) => String(row.term) === String(termId));
    const activeAllocations = formId
      ? termAllocations.filter((row) => String(row.form) === String(formId))
      : termAllocations;

    const placed = new Map();
    entries.forEach((entry) => {
      const key = `${entry.form}-${entry.subject}`;
      placed.set(key, (placed.get(key) || 0) + 1);
    });

    const subjectRows = activeAllocations.map((row) => ({
      id: row.id,
      subjectName: row.subject_detail?.name
        || lookups.subjects.get(String(row.subject))?.name || 'Subject',
      formName: row.form_detail?.name || lookups.forms.get(String(row.form))?.name || 'Class',
      placed: placed.get(`${row.form}-${row.subject}`) || 0,
      requested: row.periods_per_week,
      teacherName: row.teacher?.name || '',
    }));

    const workload = new Map();
    termAllocations.forEach((row) => {
      if (!row.teacher?.id) return;
      const key = String(row.teacher.id);
      const meter = workload.get(key) || {
        id: row.teacher.id, name: row.teacher.name, allocated: 0, scheduled: 0, forms: new Set(),
      };
      meter.allocated += row.periods_per_week;
      meter.forms.add(row.form);
      workload.set(key, meter);
    });
    entries.forEach((entry) => {
      const meter = workload.get(String(entry.teacher));
      if (meter) meter.scheduled += 1;
    });

    return {
      subjectRows,
      workload: [...workload.values()].map((meter) => ({ ...meter, forms: meter.forms.size })),
    };
  }, [allocations, entries, formId, termId, lookups]);

  /* Clash warnings surfaced on the grid, populated by the lesson modal. */
  const handleClash = useCallback(({ day, period, message }) => {
    setClashWarnings((prev) => {
      const key = slotKey(day, period);
      if (prev[key] === message) return prev;
      return { ...prev, [key]: message || 'Clash detected' };
    });
  }, []);

  const refreshEntries = useCallback(async () => {
    await loadEntries();
    setClashWarnings({});
  }, [loadEntries]);

  const handleOpenCell = useCallback((entry, defaults) => {
    setEditing({ entry, defaults: { ...defaults, term: termId, form: formId } });
  }, [termId, formId]);

  const handleSaved = useCallback(() => {
    setEditing(null);
    refreshEntries();
  }, [refreshEntries]);

  /** A removed lesson disappears from the grid the same way an edit reappears. */
  const handleRemoved = useCallback(() => {
    setEditing(null);
    refreshEntries();
  }, [refreshEntries]);

  const handleSaveFailed = useCallback(() => {
    // Rollback: re-read server truth after a rejected write.
    loadEntries();
  }, [loadEntries]);

  /** After a generation run, refresh lessons (and progress meters) from the server. */
  const handleGenerated = useCallback(async () => {
    await Promise.all([refreshEntries(), loadAllocations()]);
  }, [refreshEntries, loadAllocations]);

  /** Allocation edits change both the meters and the rules the generator will read. */
  const handleAllocationsChanged = useCallback(async () => {
    await Promise.all([loadAllocations(), loadEntries()]);
  }, [loadAllocations, loadEntries]);

  const activeTerm = useMemo(
    () => terms.find((term) => String(term.id) === String(termId)) || null,
    [terms, termId],
  );
  const termLabel = activeTerm
    ? `${activeTerm.name || activeTerm.term_display || activeTerm.term}${
        activeTerm.year_detail?.year ? ` · ${activeTerm.year_detail.year}` : ''
      }`
    : '';

  /* --- who the grid belongs to (header + grid card identity) --- */
  const selectedForm = useMemo(
    () => forms.find((form) => String(form.id) === String(formId)) || null,
    [forms, formId],
  );
  const selectedTeacher = useMemo(
    () => teachers.find((teacher) => String(teacher.id) === String(teacherId)) || null,
    [teachers, teacherId],
  );
  const selectedRoom = useMemo(
    () => rooms.find((room) => String(room.id) === String(roomId)) || null,
    [rooms, roomId],
  );

  const teacherLabelFor = useCallback((teacher) => (
    `${teacher?.user_first_name || ''} ${teacher?.user_last_name || ''}`.trim()
    || (teacher ? `Staff #${teacher.id}` : '')
  ), []);

  const scopeLabel = scope === 'teacher'
    ? (teacherLabelFor(selectedTeacher) || 'Select a teacher')
    : scope === 'room'
      ? (selectedRoom
        ? `${selectedRoom.name}${selectedRoom.code ? ` (${selectedRoom.code})` : ''}`
        : 'Select a room')
      : (selectedForm?.name || 'All classes');

  const gridTitle = `${scopeLabel} timetable`;
  const gridSubtitle = [termLabel, 'Weekly timetable'].filter(Boolean).join(' · ');
  // The class name is only repeated inside cells when a cell can hold more than
  // one class (teacher/room scopes, or "All classes").
  const showFormInCells = scope !== 'class' || !formId;

  /* --- setup progress and generation inputs, all derived from loaded data --- */
  const lessonPeriodCount = periods.filter(isLessonPeriod).length;
  const breakCount = periods.length - lessonPeriodCount;
  const termAllocations = useMemo(
    () => allocations.filter((row) => String(row.term) === String(termId)),
    [allocations, termId],
  );
  const allocationsWithTeacher = termAllocations.filter((row) => row.teacher?.id).length;
  const allocationClassCount = new Set(termAllocations.map((row) => String(row.form))).size;

  const setupSteps = useMemo(() => ([
    {
      id: 'periods',
      label: 'Set periods & breaks',
      hint: periods.length
        ? `${lessonPeriodCount} lesson${lessonPeriodCount === 1 ? '' : 's'} · ${breakCount} break${breakCount === 1 ? '' : 's'}`
        : 'No periods configured yet',
      done: periods.length > 0,
      onAction: () => setShowConfig(true),
    },
    {
      id: 'allocations',
      label: 'Allocate subjects',
      hint: termAllocations.length
        ? `${termAllocations.length} rule${termAllocations.length === 1 ? '' : 's'} for this term`
        : 'No rules for this term yet',
      done: termAllocations.length > 0,
      onAction: () => setShowAllocations(true),
    },
    {
      id: 'generate',
      label: 'Generate timetable',
      hint: entries.length
        ? `${entries.length} lesson${entries.length === 1 ? '' : 's'} saved`
        : 'Nothing generated yet',
      done: entries.length > 0,
      onAction: () => setShowGenerate(true),
    },
    {
      id: 'review',
      label: 'Review & adjust',
      hint: 'Click any lesson to edit or remove it',
      done: entries.length > 0,
      onAction: null,
    },
  ]), [periods, lessonPeriodCount, breakCount, termAllocations, entries]);

  /**
   * What the generator will actually read, stated plainly in the modal. The
   * counts come from the same arrays the workspace already loaded, so the modal
   * can never promise an input the backend would not use.
   */
  const generateContext = useMemo(() => ({
    className: scope === 'class' ? scopeLabel : `${scopeLabel} (${scope} view)`,
    termLabel,
    facts: [
      {
        id: 'periods',
        label: 'School periods',
        value: `${lessonPeriodCount} lesson period${lessonPeriodCount === 1 ? '' : 's'} · ${breakCount} break${breakCount === 1 ? '' : 's'}`,
        state: lessonPeriodCount ? 'ok' : 'warn',
      },
      {
        id: 'allocations',
        label: 'Subject allocations',
        value: `${termAllocations.length} rule${termAllocations.length === 1 ? '' : 's'} this term`,
        state: termAllocations.length ? 'ok' : 'warn',
      },
      {
        id: 'teachers',
        label: 'Teacher assignments',
        value: `${allocationsWithTeacher}/${termAllocations.length} rules have a teacher`,
        state: termAllocations.length && allocationsWithTeacher === termAllocations.length ? 'ok' : 'warn',
      },
      {
        id: 'rooms',
        label: 'Rooms',
        value: `${rooms.length} on file — assigned while reviewing`,
        state: 'ok',
      },
    ],
    note: allocationClassCount
      ? `Covers every class with allocations this term (${allocationClassCount}). Generated lessons are saved as drafts, so attach rooms while reviewing.`
      : 'Add at least one subject allocation first — the generator only schedules what the curriculum asks for.',
  }), [
    scope, scopeLabel, termLabel, lessonPeriodCount, breakCount,
    termAllocations, allocationsWithTeacher, rooms.length, allocationClassCount,
  ]);

  if (loadError) {
    return (
      <div className="admin-container admin-section">
        <div className="tt-empty">
          <h3>Unable to load the timetable workspace</h3>
          <p>{loadError}</p>
          <PremiumButton variant="primary" size="sm" onClick={loadAll}>Retry</PremiumButton>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-container admin-section tt-page-wrap">
      <div className="admin-header">
        <div>
          <h1 className="admin-title">
            Timetable <span className="u-text-gradient-imperial">{scopeLabel}</span>
          </h1>
          <p className="admin-subtitle">
            {termLabel ? `${termLabel} · ` : ''}
            Weekly schedule built from your school&apos;s own periods and subject allocations.
          </p>
        </div>
        <div className="admin-header-actions">
          <PremiumButton
            variant="primary"
            size="sm"
            onClick={() => setShowGenerate(true)}
            disabled={!termId}
          >
            <Sparkles className="u-w-4 u-h-4 u-mr-2" /> Generate Timetable
          </PremiumButton>
          <PremiumButton variant="glass" size="sm" onClick={refreshEntries} loading={gridLoading}>
            <RefreshCcw className="u-w-4 u-h-4 u-mr-2" /> Refresh
          </PremiumButton>
        </div>
      </div>

      {/* Selector bar — term and class first, everything else after them. */}
      <GlassCard className="tt-toolbar" hover={false}>
        <label className="tt-filter">
          <span>Term</span>
          <select
            value={termId}
            onChange={(event) => setTermId(event.target.value)}
            disabled={!terms.length}
          >
            {terms.length === 0 ? <option value="">No terms</option> : null}
            {terms.map((term) => (
              <option key={term.id} value={term.id}>
                {term.name || term.term_display || term.term}
                {term.year_detail?.year ? ` · ${term.year_detail.year}` : ''}
                {term.is_active ? ' (active)' : ''}
              </option>
            ))}
          </select>
        </label>

        {scope === 'class' ? (
          <label className="tt-filter tt-filter--primary">
            <span>Class / Form</span>
            <select
              value={formId}
              onChange={(event) => setFormId(event.target.value)}
              disabled={!forms.length}
            >
              <option value="">All classes</option>
              {forms.map((form) => (
                <option key={form.id} value={form.id}>{form.name}</option>
              ))}
            </select>
          </label>
        ) : null}

        {scope === 'teacher' ? (
          <label className="tt-filter tt-filter--primary">
            <span>Teacher</span>
            <select
              value={teacherId}
              onChange={(event) => setTeacherId(event.target.value)}
              disabled={!teachers.length}
            >
              <option value="">Select teacher</option>
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacherLabelFor(teacher) || `Staff #${teacher.id}`}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {scope === 'room' ? (
          <label className="tt-filter tt-filter--primary">
            <span>Room</span>
            <select
              value={roomId}
              onChange={(event) => setRoomId(event.target.value)}
              disabled={!rooms.length}
            >
              <option value="">Select room</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}{room.code ? ` (${room.code})` : ''}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <div className="tt-filter">
          <span>Schedule view</span>
          <div className="tt-mode-toggle" role="group" aria-label="Schedule scope">
            <button
              type="button"
              className={scope === 'class' ? 'tt-active' : ''}
              onClick={() => setScope('class')}
            >
              <School size={13} /> Class
            </button>
            <button
              type="button"
              className={scope === 'teacher' ? 'tt-active' : ''}
              onClick={() => setScope('teacher')}
            >
              <Users size={13} /> Teacher
            </button>
            <button
              type="button"
              className={scope === 'room' ? 'tt-active' : ''}
              onClick={() => setScope('room')}
            >
              <DoorOpen size={13} /> Room
            </button>
          </div>
        </div>

        <div className="tt-toolbar-spacer" />

        <div className="tt-toolbar-actions">
          <div className="tt-mode-toggle" role="group" aria-label="Layout">
            <button
              type="button"
              className={viewMode === 'grid' ? 'tt-active' : ''}
              onClick={() => setViewMode('grid')}
            >
              <LayoutGrid size={13} /> Grid
            </button>
            <button
              type="button"
              className={viewMode === 'list' ? 'tt-active' : ''}
              onClick={() => setViewMode('list')}
            >
              <List size={13} /> List
            </button>
          </div>

          <PremiumButton variant="glass" size="sm" onClick={() => setShowPanel((prev) => !prev)}>
            {showPanel
              ? <PanelRightClose className="u-w-4 u-h-4 u-mr-2" />
              : <PanelRightOpen className="u-w-4 u-h-4 u-mr-2" />}
            {showPanel ? 'Hide setup panel' : 'Setup & insights'}
          </PremiumButton>
        </div>
      </GlassCard>

      <TimetableSetupSteps steps={setupSteps} />

      {/* the weekly grid (hero) + the optional setup panel */}
      <div className={`tt-workspace${showPanel ? ' tt-workspace--panel' : ''}`}>
        <div className="tt-workspace-main">
          {loading ? (
            <div className="tt-empty">
              <CalendarCog size={24} className="tt-spin" />
              <p>Loading timetable workspace…</p>
            </div>
          ) : scope === 'teacher' && !teacherId ? (
            <div className="tt-empty">
              <Users size={24} />
              <p>Choose a teacher to see their weekly timetable.</p>
            </div>
          ) : scope === 'room' && !roomId ? (
            <div className="tt-empty">
              <DoorOpen size={24} />
              <p>Choose a room to see its weekly timetable.</p>
            </div>
          ) : viewMode === 'grid' ? (
            <TimetableGrid
              title={gridTitle}
              subtitle={gridSubtitle}
              lessonsThisWeek={scopedEntries.length}
              periods={periods}
              cellViews={cellViews}
              clashWarnings={clashWarnings}
              loading={gridLoading}
              unscheduledCount={unscheduledCount}
              showFormInCells={showFormInCells}
              onOpenCell={handleOpenCell}
              onOpenConfig={() => setShowConfig(true)}
            />
          ) : (
            <GlassCard hover={false}>
              {scopedEntries.length === 0 ? (
            <p className="tt-hint">No lessons saved for this selection yet.</p>
          ) : (
            <table className="tt-table">
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">Period</th>
                  <th scope="col">Subject</th>
                  <th scope="col">Teacher</th>
                  <th scope="col">Room</th>
                  <th scope="col">Class</th>
                </tr>
              </thead>
              <tbody>
                {scopedEntries.map((entry) => {
                  const period = periods.find((p) => String(p.id) === String(entry.period));
                  const slotViews = cellViews.get(slotKey(entry.day_of_week, entry.period)) || [];
                  const view = slotViews.find((item) => item.entry.id === entry.id) || slotViews[0];
                  return (
                    <tr
                      key={entry.id}
                      onClick={() => handleOpenCell(entry, { day: entry.day_of_week, period })}
                      style={{ cursor: 'pointer' }}
                    >
                      <td>{dayLabel(entry.day_of_week)}</td>
                      <td>{period ? period.name : 'Not linked to a period'}</td>
                      <td>{view ? view.subjectName : '—'}</td>
                      <td>{view ? view.teacherName : '—'}</td>
                      <td>{view ? view.roomName : '—'}</td>
                      <td>{view ? view.formName : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
              )}
            </GlassCard>
          )}
        </div>

        {showPanel ? (
          <UnallocatedSubjectSidebar
            subjectRows={sidebarData.subjectRows}
            workload={sidebarData.workload}
            loading={loading}
            onManageAllocations={() => setShowAllocations(true)}
            onOpenPeriods={() => setShowConfig(true)}
            onGenerate={() => setShowGenerate(true)}
            onClose={() => setShowPanel(false)}
          />
        ) : null}
      </div>

      <LessonEditModal
        open={Boolean(editing)}
        entry={editing?.entry || null}
        defaults={editing?.defaults || null}
        options={{ terms, forms, subjects, teachers, rooms, periods }}
        notify={notify}
        onClose={() => setEditing(null)}
        onSaved={handleSaved}
        onRemoved={handleRemoved}
        onSaveFailed={handleSaveFailed}
        onClash={handleClash}
      />

      <PeriodRoomConfigDrawer
        open={showConfig}
        onClose={() => setShowConfig(false)}
        periods={periods}
        rooms={rooms}
        notify={notify}
        onChanged={async () => {
          await loadReferenceData();
          await loadEntries();
        }}
      />

      <AllocationConfigDrawer
        open={showAllocations}
        onClose={() => setShowAllocations(false)}
        termId={termId}
        allocations={allocations}
        forms={forms}
        subjects={subjects}
        notify={notify}
        onChanged={handleAllocationsChanged}
      />

      <GenerateTimetableModal
        open={showGenerate}
        onClose={() => setShowGenerate(false)}
        termId={termId}
        termLabel={termLabel}
        context={generateContext}
        notify={notify}
        onGenerated={handleGenerated}
      />
    </div>
  );
}