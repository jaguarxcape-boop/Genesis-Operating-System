import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  teacherGetAttendanceRegister,
  teacherSubmitAttendanceChunked,
} from '../../api/staff/teacher';
import {
  CheckCircle2, MoreVertical,
  ChevronLeft, ChevronRight,
  Users, Check, X, Cloud, ArrowLeft, Loader2, Clock3, AlertCircle, Minus
} from 'lucide-react';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { useAuthStore } from '../../store/authStore';
import './AttendanceRegister.css';

const ATTENDANCE_STATES = [
  { value: 'PRESENT', code: '/', label: 'Present', tone: 'success' },
  { value: 'ABSENT', code: 'A', label: 'Absent', tone: 'danger' },
  { value: 'LATE', code: 'L', label: 'Late', tone: 'warning' },
];

export default function AttendanceRegister() {
  const { formId } = useParams();
  const navigate = useNavigate();
  const { notify } = usePremiumNotification();
  const { user } = useAuthStore();

  // Data state
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeWeekIndex, setActiveWeekIndex] = useState(0);

  // Save experience state
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Interaction state
  const [selectedDayId, setSelectedDayId] = useState(null);
  const [showOverflowMenu, setShowOverflowMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  // Detail View State (Mobile)
  const [editingStudentId, setEditingStudentId] = useState(null);
  const [detailLocalState, setDetailLocalState] = useState('');
  const [detailNotes, setDetailNotes] = useState('');

  // UX Enhancement State
  const [focusedStudentId, setFocusedStudentId] = useState(null);
  const [showUnmarkedOnly, setShowUnmarkedOnly] = useState(false);

  // Per-student inline save status: { [studentId]: 'saving' | 'saved' | 'error' }
  const [savingStudents, setSavingStudents] = useState({});

  useEffect(() => {
    fetchData();
  }, [formId]);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await teacherGetAttendanceRegister(formId);

      const weekPanels = Array.isArray(res?.week_panels) ? res.week_panels : [];
      let activeIdx = weekPanels.findIndex(p => p.is_selected);
      activeIdx = activeIdx >= 0 ? activeIdx : 0;

      // Soft restore
      const panelDate = weekPanels[activeIdx]?.days?.[0]?.date || 'nodate';
      const draftKey = `attendance_draft_${user?.id || 'unknown'}_${formId}_${panelDate}`;
      const draft = localStorage.getItem(draftKey);
      let hasDraft = false;
      if (draft) {
        try {
          const parsedDraft = JSON.parse(draft);
          if (weekPanels[activeIdx] && parsedDraft.days?.[0]?.date === weekPanels[activeIdx].days?.[0]?.date) {

            // Map parsed draft days to their dates
            const draftDateMap = {};
            if (parsedDraft.days) {
              parsedDraft.days.forEach(d => { draftDateMap[d.id] = d.date; });
            }

            // Selectively merge the draft input data (status, remark) into the fresh structural data
            let restoredAny = false;
            weekPanels[activeIdx].student_rows.forEach(freshRow => {
              const draftRow = parsedDraft.student_rows?.find(r => r.student_id === freshRow.student_id);
              if (draftRow) {
                freshRow.day_cells.forEach(freshCell => {
                  const freshDay = weekPanels[activeIdx].days.find(d => d.id === freshCell.calendar_day_id);
                  if (freshDay) {
                    const draftCell = draftRow.day_cells?.find(dc => draftDateMap[dc.calendar_day_id] === freshDay.date);
                    if (draftCell && draftCell.status !== '') {
                      freshCell.status = draftCell.status;
                      freshCell.status_code = draftCell.status_code;
                      freshCell.status_label = draftCell.status_label;
                      freshCell.status_tone = draftCell.status_tone;
                      freshCell.remark = draftCell.remark || '';
                      restoredAny = true;
                    }
                  }
                });
              }
            });

            if (restoredAny) {
              hasDraft = true;
            }
          }
        } catch {
          // ignore
        }
      }

      // Auto-present logic on load
      if (!hasDraft && weekPanels[activeIdx] && weekPanels[activeIdx].days?.length > 0) {
        const todayString = new Date().toISOString().split('T')[0];
        const todayDay = weekPanels[activeIdx].days.find(d => d.date === todayString) || weekPanels[activeIdx].days[0];
        const targetDayId = todayDay.id;

        let autoFilled = false;
        weekPanels[activeIdx].student_rows.forEach(row => {
          row.day_cells.forEach(cell => {
            if (cell.calendar_day_id === targetDayId && cell.is_editable && cell.is_open && (!cell.status || cell.status === '' || cell.status_code === '-')) {
              cell.status = 'PRESENT';
              cell.status_code = '/';
              cell.status_label = 'Present';
              cell.status_tone = 'success';
              autoFilled = true;
            }
          });
        });
        if (autoFilled) {
          hasDraft = true;
        }
      }

      setData(res);
      setActiveWeekIndex(activeIdx);
      setHasUnsavedChanges(hasDraft);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const weekPanels = Array.isArray(data?.week_panels) ? data.week_panels : [];
  const safeWeekIndex = weekPanels.length
    ? Math.min(activeWeekIndex, weekPanels.length - 1)
    : 0;
  const hasWeekPanels = weekPanels.length > 0;

  const activePanel = weekPanels[safeWeekIndex] ?? {
    label: 'No weeks available',
    range_label: 'Attendance calendar not generated.',
    editable_day_count: 0,
    days: [],
    student_rows: [],
    summary: {
      attendance_rate_label: '0%',
      attended_count: 0,
      total_expected_marks: 0,
    },
  };

  useEffect(() => {
    if (activePanel && activePanel.days && activePanel.days.length > 0) {
      const hasCurrentSelection = activePanel.days.find(d => d.id === selectedDayId);
      if (!hasCurrentSelection) {
        const todayString = new Date().toISOString().split('T')[0];
        const todayDay = activePanel.days.find(d => d.date === todayString);
        setSelectedDayId(todayDay ? todayDay.id : activePanel.days[0].id);
      }
    }
  }, [activePanel, selectedDayId]);

  // Deep copy helper for safe state mutation
  const deepCopyData = (prevData) => {
    return JSON.parse(JSON.stringify(prevData));
  };

  // Soft Offline Cache
  useEffect(() => {
    if (hasUnsavedChanges && data?.week_panels) {
      const activePanel = data.week_panels[safeWeekIndex];
      if (activePanel) {
        const panelDate = activePanel.days?.[0]?.date || 'nodate';
        const draftKey = `attendance_draft_${user?.id || 'unknown'}_${formId}_${panelDate}`;
        localStorage.setItem(draftKey, JSON.stringify(activePanel));
      }
    }
  }, [hasUnsavedChanges, data, safeWeekIndex, formId, user]);

  // Desktop Keyboard Event Listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!data || !hasWeekPanels || activePanel.student_rows.length === 0) return;

      // Don't intercept if typing in an input/textarea
      if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;

      // We only care if we're on the desktop layout, but it's tricky to know perfectly.
      // A simple heuristic: if there's no editingStudentId (mobile detail view open).
      if (editingStudentId) return;

      const visibleRows = activePanel.student_rows.filter(row => {
        if (searchQuery && !row.student_name.toLowerCase().includes(searchQuery.toLowerCase()) && !row.admission_number.toLowerCase().includes(searchQuery.toLowerCase())) return false;
        if (showUnmarkedOnly) {
          const hasMark = row.day_cells.some(c => c.is_editable && c.status !== '');
          if (hasMark) return false;
        }
        return true;
      });

      if (visibleRows.length === 0) return;

      const currentIndex = visibleRows.findIndex(r => r.student_id === focusedStudentId);

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextIndex = currentIndex < visibleRows.length - 1 ? currentIndex + 1 : 0;
        setFocusedStudentId(visibleRows[nextIndex].student_id);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prevIndex = currentIndex > 0 ? currentIndex - 1 : visibleRows.length - 1;
        setFocusedStudentId(visibleRows[prevIndex].student_id);
      } else if (['p', 'a', 'l'].includes(e.key.toLowerCase())) {
        if (!focusedStudentId) return;

        // Find the first editable day to mark (for desktop, or if selectedDayId exists for mobile)
        const targetDay = selectedDayId
          ? activePanel.days.find(d => d.id === selectedDayId)
          : activePanel.days.find(d => {
            const cell = visibleRows[Math.max(0, currentIndex)].day_cells.find(c => c.calendar_day_id === d.id);
            return cell && cell.is_editable;
          });

        if (targetDay) {
          const statusMap = { 'p': 'PRESENT', 'a': 'ABSENT', 'l': 'LATE' };
          handleMobileState(focusedStudentId, targetDay.id, statusMap[e.key.toLowerCase()]);

          // Auto-advance to next student
          const nextIndex = currentIndex < visibleRows.length - 1 ? currentIndex + 1 : 0;
          setFocusedStudentId(visibleRows[nextIndex].student_id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [focusedStudentId, activePanel, searchQuery, showUnmarkedOnly, data, hasWeekPanels, editingStudentId, selectedDayId]);

  const handleCycleState = (studentId, dayId, currentStat) => {
    if (data?.term_locked || !hasWeekPanels) return;

    // Restrict editing to the particular day currently selected
    if (dayId !== selectedDayId) {
      notify("You are only allowed to edit the day you are actively marking.", "warning");
      return;
    }

    setData(prev => {
      const newData = deepCopyData(prev);
      const panel = newData.week_panels?.[safeWeekIndex];
      if (!panel) return prev;

      const row = panel.student_rows.find(r => r.student_id === studentId);
      if (!row) return prev;

      const cell = row.day_cells.find(c => c.calendar_day_id === dayId);
      if (!cell || !cell.is_editable) return prev;

      const currentIndex = ATTENDANCE_STATES.findIndex(s => s.value === currentStat);
      const nextIndex = (currentIndex + 1) % ATTENDANCE_STATES.length;
      const nextState = ATTENDANCE_STATES[nextIndex];

      cell.status = nextState.value;
      cell.status_code = nextState.code;
      cell.status_label = nextState.label;
      cell.status_tone = nextState.tone;

      setHasUnsavedChanges(true);
      return newData;
    });
  };

  const handleMobileState = (studentId, dayId, targetStatus, notes = undefined) => {
    if (data?.term_locked || !hasWeekPanels) return;

    // Restrict editing to the particular day currently selected
    if (dayId !== selectedDayId) {
      notify("You are only allowed to edit the day you are actively marking.", "warning");
      return;
    }

    setData(prev => {
      const newData = deepCopyData(prev);
      const panel = newData.week_panels?.[safeWeekIndex];
      if (!panel) return prev;

      const row = panel.student_rows.find(r => r.student_id === studentId);
      if (!row) return prev;

      const cell = row.day_cells.find(c => c.calendar_day_id === dayId);
      if (!cell || !cell.is_editable) return prev;

      const nextState = ATTENDANCE_STATES.find(s => s.value === targetStatus);

      cell.status = nextState.value;
      cell.status_code = nextState.code;
      cell.status_label = nextState.label;
      cell.status_tone = nextState.tone;

      if (notes !== undefined) {
        cell.remark = notes;
      }

      setHasUnsavedChanges(true);
      return newData;
    });
  };

  const quickSaveSingleRecord = async (studentId, dayId, status, remark) => {
    if (hasWeekPanels) {
      const panel = data.week_panels[safeWeekIndex];
      const day = panel?.days.find(d => d.id === dayId);
      if (day) {
        setSavingStudents(prev => ({ ...prev, [studentId]: 'saving' }));
        try {
          await teacherSubmitAttendanceChunked(formId, day.date, [{
            student_id: studentId,
            status: status,
            remark: remark || ''
          }]);
          setSavingStudents(prev => {
            const next = { ...prev, [studentId]: 'saved' };
            // If no other students are still 'saving', clear the unsaved changes flag
            const anyStillSaving = Object.values(next).some(s => s === 'saving');
            if (!anyStillSaving) {
              setHasUnsavedChanges(false);
              const panelDate = panel.days?.[0]?.date || 'nodate';
              const draftKey = `attendance_draft_${user?.id || 'unknown'}_${formId}_${panelDate}`;
              localStorage.removeItem(draftKey);
            }
            return next;
          });
          // Clear the "saved" indicator after 2 seconds
          setTimeout(() => {
            setSavingStudents(prev => {
              const next = { ...prev };
              if (next[studentId] === 'saved') delete next[studentId];
              return next;
            });
          }, 2000);
        } catch (err) {
          setSavingStudents(prev => ({ ...prev, [studentId]: 'error' }));
          notify("Failed to save: " + err.message, "error");
          // On error, keep hasUnsavedChanges true so the user knows to retry
          // Clear the error indicator after 3 seconds
          setTimeout(() => {
            setSavingStudents(prev => {
              const next = { ...prev };
              if (next[studentId] === 'error') delete next[studentId];
              return next;
            });
          }, 3000);
        }
      }
    }
  };

  const handleSaveDetailAndClose = async () => {
    if (editingStudentId && selectedDayId) {
      handleMobileState(editingStudentId, selectedDayId, detailLocalState, detailNotes);
      await quickSaveSingleRecord(editingStudentId, selectedDayId, detailLocalState, detailNotes);
      notify("Attendance saved.", "success");
    }
    setEditingStudentId(null);
  };

  const openDetailView = (studentId, currentStatus, currentNotes) => {
    setEditingStudentId(studentId);
    setDetailLocalState(currentStatus || '');
    setDetailNotes(currentNotes || '');
  };

  const handleSaveWeek = async () => {
    if (!hasWeekPanels) return;
    try {
      setSaving(true);
      setProgress("0%");
      let totalRecords = 0;
      const daysToSave = [];

      const activeDayObj = activePanel.days.find(d => d.id === selectedDayId);
      if (activeDayObj) {
        const firstCell = activePanel.student_rows[0]?.day_cells.find(c => c.calendar_day_id === activeDayObj.id);
        if (!firstCell || !firstCell.is_future) {
          const dayRecords = activePanel.student_rows.map(row => {
            const cell = row.day_cells.find(c => c.calendar_day_id === activeDayObj.id);
            return { student_id: row.student_id, status: cell?.status ?? '', remark: cell?.remark ?? '' };
          });
          daysToSave.push({ date: activeDayObj.date, records: dayRecords });
          totalRecords += dayRecords.length;
        }
      }

      let completedRecords = 0;
      for (const day of daysToSave) {
        await teacherSubmitAttendanceChunked(formId, day.date, day.records, (currentChunkEnd) => {
          const overallProgress = Math.round(((completedRecords + currentChunkEnd) / totalRecords) * 100);
          setProgress(`${overallProgress}%`);
        });
        completedRecords += day.records.length;
      }

      // Compute counts for confirmation
      const savedRecords = daysToSave.flatMap(d => d.records);
      const presentCount = savedRecords.filter(r => r.status === 'PRESENT').length;
      const absentCount = savedRecords.filter(r => r.status === 'ABSENT').length;
      const lateCount = savedRecords.filter(r => r.status === 'LATE').length;

      notify(`Attendance submitted — Present: ${presentCount} · Absent: ${absentCount} · Late: ${lateCount}`, 'success');
      const panelDate = activePanel.days?.[0]?.date || 'nodate';
      const draftKey = `attendance_draft_${user?.id || 'unknown'}_${formId}_${panelDate}`;
      localStorage.removeItem(draftKey);
      setHasUnsavedChanges(false);
      fetchData();
    } catch (err) {
      notify('Save failed: ' + err.message, 'error');
    } finally {
      setSaving(false);
      setProgress(null);
    }
  };

  // Magic Fill removed — default-to-present on load replaces it (Phase 2)

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin mb-4 text-blue-500" />
        <p>Loading Register...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 text-center text-red-600 bg-red-50 rounded-lg m-6 border border-red-200">
        <h3 className="font-bold text-lg mb-2">Failed to load register</h3>
        <p>{error}</p>
        <button className="mt-4 px-4 py-2 bg-red-600 text-white rounded shadow" onClick={fetchData}>Retry</button>
      </div>
    );
  }

  // --- Derived Stats (Today-focused) ---
  const totalStudents = data.class_enrollment.total || activePanel.student_rows.length;
  const attendanceOpen = activePanel.editable_day_count > 0;

  // Calculate live counts for the selected day
  let presentCount = 0;
  let absentCount = 0;
  let lateCount = 0;
  if (selectedDayId && activePanel.student_rows) {
    activePanel.student_rows.forEach(row => {
      const cell = row.day_cells.find(c => c.calendar_day_id === selectedDayId);
      if (cell) {
        if (cell.status === 'PRESENT') presentCount++;
        else if (cell.status === 'ABSENT') absentCount++;
        else if (cell.status === 'LATE') lateCount++;
      }
    });
  }
  const markedCount = presentCount + absentCount + lateCount;
  const progressPercent = totalStudents > 0 ? Math.round((markedCount / totalStudents) * 100) : 0;

  const filteredStudents = activePanel.student_rows.filter(row => {
    const matchesSearch = row.student_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (row.admission_number || '').toLowerCase().includes(searchQuery.toLowerCase());

    if (showUnmarkedOnly) {
      let hasUnmarked = false;
      const isDesktop = window.innerWidth >= 1024;

      if (!isDesktop && selectedDayId) {
        // Mobile view: only check the currently selected day
        const cell = row.day_cells.find(c => c.calendar_day_id === selectedDayId);
        hasUnmarked = cell ? (cell.is_editable && (!cell.status || cell.status === '')) : false;
      } else {
        // Desktop view: check the entire week
        hasUnmarked = row.day_cells.some(c => c.is_editable && (!c.status || c.status === ''));
        hasUnmarked = row.day_cells.some(c => c.is_editable && (!c.status || c.status === ''));
      }
      return matchesSearch && hasUnmarked;
    }
    return matchesSearch;
  });

  const activeDayObj = activePanel.days.find(d => d.id === selectedDayId);
  const formattedDayText = activeDayObj
    ? new Date(activeDayObj.date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    : '';

  return (
    <div className="attendance-register-container">

      {/* ================================================================= */}
      {/* MOBILE EXPERIENCE (Native App Feel)                               */}
      {/* ================================================================= */}
      <div className="mobile-layout">

        {/* MASTER LIST */}
        {!editingStudentId && (
          <>
            <header className="mobile-app-header">
              <button className="icon-btn" onClick={() => navigate(-1)} aria-label="Back"><ArrowLeft size={20} /></button>
              <div className="header-titles">
                <h1>Attendance</h1>
                <span>{data.form_name}</span>
              </div>
              <button className="icon-btn" onClick={() => setShowOverflowMenu(!showOverflowMenu)} aria-label="Menu"><MoreVertical size={20} /></button>

            </header>

            <div className="mobile-content-padded">

              <div className="nav-strip">
                <button disabled={!hasWeekPanels || safeWeekIndex === 0} onClick={() => setActiveWeekIndex(prev => prev - 1)}>
                  <ChevronLeft size={20} />
                </button>
                <div className="nav-strip-info">
                  <div className="w-title">{activePanel.label.toUpperCase()}</div>
                  <div className="w-dates">{activePanel.range_label}</div>
                </div>
                <button disabled={!hasWeekPanels || safeWeekIndex === weekPanels.length - 1} onClick={() => setActiveWeekIndex(prev => prev + 1)}>
                  <ChevronRight size={20} />
                </button>
              </div>

              {hasWeekPanels && (
                <div className="day-strip">
                  {activePanel.days.map(day => {
                    const isSelected = day.id === selectedDayId;
                    return (
                      <button
                        key={day.id}
                        className={`day-cell ${isSelected ? 'selected' : ''}`}
                        onClick={() => setSelectedDayId(day.id)}
                      >
                        <span className="d-name">{day.weekday_code}</span>
                        <span className="d-num">{new Date(day.date).getDate()}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="progress-section">
                <div className="progress-labels">
                  <span>Today's Attendance</span>
                  <span className="marked-lbl">
                    <span style={{ color: 'var(--state-present)' }}>✓ {presentCount}</span>
                    {' · '}
                    <span style={{ color: 'var(--state-absent)' }}>A {absentCount}</span>
                    {' · '}
                    <span style={{ color: 'var(--state-late)' }}>L {lateCount}</span>
                  </span>
                </div>
                <div className="progress-bar-container">
                  <div className="progress-bar-fill" style={{ width: `${progressPercent}%` }}></div>
                  <span className="progress-pct">{markedCount}/{totalStudents}</span>
                </div>
              </div>

              <div className="search-filter-row">

                <button
                  className={`filter-toggle-btn ${showUnmarkedOnly ? 'active' : ''}`}
                  onClick={() => setShowUnmarkedOnly(!showUnmarkedOnly)}
                  title="Show Unmarked Only"
                >
                  <div style={{ position: 'relative' }}>
                    <Users size={20} className={showUnmarkedOnly ? 'text-primary' : 'text-gray'} />
                    {showUnmarkedOnly && (
                      <div
                        style={{
                          position: 'absolute',
                          top: -6,
                          right: -8,
                          background: 'var(--state-danger, #ef4444)',
                          color: 'white',
                          borderRadius: '50%',
                          width: 14,
                          height: 14,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: '2px solid var(--neu-surface, #0f172a)'
                        }}
                      >
                        <Check size={8} strokeWidth={4} />
                      </div>
                    )}
                  </div>
                </button>
              </div>



              <div className="students-list-section">
                <div className="students-grid">
                  {filteredStudents.map(row => {
                    const cell = row.day_cells.find(c => c.calendar_day_id === selectedDayId);
                    if (!cell) return null;

                    const isPresent = cell.status === 'PRESENT';
                    const isAbsent = cell.status === 'ABSENT';
                    const isNotMarked = cell.status === '';

                    return (
                      <div key={row.student_id} className="swipeable-student-card-wrapper" style={{ position: 'relative', overflow: 'hidden', borderBottom: '1px solid var(--border-color, #334155)' }}>
                        <div className="swipe-bg swipe-bg-left" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: '50%', background: 'var(--state-present)', display: 'flex', alignItems: 'center', paddingLeft: 16, zIndex: 1 }}>
                          <Check color="white" />
                        </div>
                        <div className="swipe-bg swipe-bg-right" style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: '50%', background: 'var(--state-absent)', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 16, zIndex: 1 }}>
                          <X color="white" />
                        </div>
                        <motion.div
                          className="student-card"
                          style={{ position: 'relative', zIndex: 2, background: 'var(--color-surface, #1e293b)', borderBottom: 'none' }}
                          drag="x"
                          dragConstraints={{ left: 0, right: 0 }}
                          dragElastic={0.5}
                          onDragEnd={(e, { offset }) => {
                            if (offset.x > 80) {
                              handleMobileState(row.student_id, selectedDayId, 'PRESENT');
                              quickSaveSingleRecord(row.student_id, selectedDayId, 'PRESENT', cell.remark);
                            } else if (offset.x < -80) {
                              handleMobileState(row.student_id, selectedDayId, 'ABSENT');
                              quickSaveSingleRecord(row.student_id, selectedDayId, 'ABSENT', cell.remark);
                            }
                          }}
                          onClick={(e) => {
                            // Only open detail view if it was a click, not a drag
                            if (e.defaultPrevented) return;
                            openDetailView(row.student_id, cell.status, cell.remark);
                          }}
                        >
                          <div className="student-card-left">
                            <div className="stu-avatar">{row.student_initials}</div>
                            <div className="stu-info">
                              <span className="stu-name">{row.student_name}</span>
                              <span className="stu-id">{row.admission_number || `STU-${row.student_id.toString().padStart(3, '0')}`}</span>
                            </div>
                          </div>
                          <div className="student-card-right">
                            {(() => {
                              const saveState = savingStudents[row.student_id];
                              if (saveState === 'saving') {
                                return (
                                  <div className="inline-save-indicator saving">
                                    <Loader2 size={16} className="animate-spin" />
                                  </div>
                                );
                              }
                              if (saveState === 'saved') {
                                return (
                                  <div className="inline-save-indicator saved">
                                    <CheckCircle2 size={18} />
                                  </div>
                                );
                              }
                              if (saveState === 'error') {
                                return (
                                  <div className="inline-save-indicator error">
                                    <AlertCircle size={18} />
                                  </div>
                                );
                              }
                              // Default: show status badges
                              if (isNotMarked) {
                                return (
                                  <div className="btn-not-marked-badge">
                                    <Minus size={14} /> Not marked
                                  </div>
                                );
                              }
                              return (
                                <div className="btn-group-inline">
                                  <div className={`btn-inline-present ${isPresent ? 'active' : ''}`}>
                                    <Check size={14} /> {isPresent ? 'P' : ''}
                                  </div>
                                  <div className={`btn-inline-absent ${isAbsent ? 'active' : ''}`}>
                                    <X size={14} /> {isAbsent ? 'A' : ''}
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        </motion.div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="master-save-footer">
                <div className="save-status">
                  {(() => {
                    const savingCount = Object.values(savingStudents).filter(s => s === 'saving').length;
                    const savedCount = Object.values(savingStudents).filter(s => s === 'saved').length;
                    const errorCount = Object.values(savingStudents).filter(s => s === 'error').length;

                    if (saving) {
                      return <><Loader2 size={16} className="animate-spin text-blue" /> Saving attendance...</>;
                    }
                    if (savingCount > 0) {
                      return <><Loader2 size={16} className="animate-spin text-blue" /> Saving {savingCount === 1 ? '1 record' : `${savingCount} records`}...</>;
                    }
                    if (hasUnsavedChanges) {
                      return <><Cloud size={16} className="text-warning" /> Unsaved {errorCount > 0 ? (errorCount === 1 ? 'change' : 'changes') : 'changes'}</>;
                    }
                    if (savedCount > 0) {
                      return <><CheckCircle2 size={16} className="text-green" /> {savedCount === 1 ? 'Saved' : 'All saved'}</>;
                    }
                    return <><CheckCircle2 size={16} className="text-green" /> Up to date</>;
                  })()}
                </div>
                <button className={`master-save-btn ${hasUnsavedChanges ? 'active' : ''}`} onClick={handleSaveWeek} disabled={saving || !attendanceOpen}>
                  Save All
                </button>
              </div>
            </div>
          </>
        )}

        {/* DETAIL / ACTION VIEW */}
        {editingStudentId && (
          <div className="mobile-detail-view">
            <header className="mobile-app-header">
              <button className="icon-btn borderless" onClick={() => setEditingStudentId(null)}>
                <ChevronLeft size={24} /> Back
              </button>
            </header>

            <div className="mobile-content-padded">
              {(() => {
                const row = activePanel.student_rows.find(r => r.student_id === editingStudentId);
                if (!row) return null;

                return (
                  <>
                    <div className="detail-student-card">
                      <div className="stu-avatar lrg">{row.student_initials}</div>
                      <div className="stu-info">
                        <span className="stu-name lrg">{row.student_name}</span>
                        <span className="stu-id">{row.admission_number || `STU-${row.student_id}`}</span>
                      </div>
                    </div>

                    <div className="current-status-card">
                      <div className="status-info">
                        <span className="status-date">{formattedDayText}</span>
                        <span className="status-name">
                          {detailLocalState === 'PRESENT' ? 'Present' :
                            detailLocalState === 'ABSENT' ? 'Absent' :
                              detailLocalState === 'LATE' ? 'Late' : 'Present'}
                        </span>
                      </div>
                    </div>

                    <div className="mark-options-stack mt-4">
                      <div
                        className={`mark-option-row present ${detailLocalState === 'PRESENT' ? 'selected' : ''}`}
                        onClick={() => setDetailLocalState('PRESENT')}
                      >
                        <div className="option-left">
                          <Check size={20} className={detailLocalState === 'PRESENT' ? 'text-green' : 'text-gray'} />
                          <div className="option-text">
                            <span className="o-title">Present</span>
                          </div>
                        </div>
                        <div className={`radio-circle ${detailLocalState === 'PRESENT' ? 'checked bg-green' : ''}`}></div>
                      </div>

                      <div
                        className={`mark-option-row absent ${detailLocalState === 'ABSENT' ? 'selected' : ''}`}
                        onClick={() => setDetailLocalState('ABSENT')}
                      >
                        <div className="option-left">
                          <X size={20} className={detailLocalState === 'ABSENT' ? 'text-red' : 'text-gray'} />
                          <div className="option-text">
                            <span className="o-title">Absent</span>
                          </div>
                        </div>
                        <div className={`radio-circle ${detailLocalState === 'ABSENT' ? 'checked bg-red' : ''}`}></div>
                      </div>

                      <div
                        className={`mark-option-row late ${detailLocalState === 'LATE' ? 'selected' : ''}`}
                        onClick={() => setDetailLocalState('LATE')}
                      >
                        <div className="option-left">
                          <Clock3 size={20} className={detailLocalState === 'LATE' ? 'text-warning' : 'text-gray'} />
                          <div className="option-text">
                            <span className="o-title">Late</span>
                          </div>
                        </div>
                        <div className={`radio-circle ${detailLocalState === 'LATE' ? 'checked bg-warning' : ''}`} style={{ backgroundColor: detailLocalState === 'LATE' ? '#f59e0b' : '' }}></div>
                      </div>


                    </div>

                    <div className="notes-textarea-wrap mt-4">
                      <textarea
                        placeholder="Optional note..."
                        value={detailNotes}
                        onChange={(e) => setDetailNotes(e.target.value)}
                        maxLength={200}
                      ></textarea>
                      <span className="char-count">{detailNotes.length}/200</span>
                    </div>

                    <div className="detail-bottom-actions">
                      <button className="btn-primary-large" onClick={handleSaveDetailAndClose}>
                        Save Attendance
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* DESKTOP EXPERIENCE (Digital School Register)                      */}
      {/* ================================================================= */}
      <div className="desktop-layout">

        {/* 1. REGISTER HEADER & SUMMARY */}
        <div className="register-controls-area mt-4">
          <div className="controls-header items-start" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div className="context-title">
              <h2 className="text-2xl font-bold text-slate-800 m-0">{data.form_name} Attendance</h2>
              <div className="text-sm font-medium text-slate-500 mt-1 tracking-wide flex items-center gap-2">
                <span>{data.term_label}</span>
                <span>•</span>
                <span>{data.academic_year_label}</span>
              </div>
            </div>
            <div className="date-display text-right flex flex-col items-end gap-2">
              <span className="text-lg font-bold text-slate-700">{formattedDayText}</span>
            </div>
          </div>

          <div className="today-summary-card" style={{ border: '1px solid var(--neu-surface-inset)', borderRadius: '12px', padding: '20px', marginTop: '24px', backgroundColor: 'var(--neu-surface)', boxShadow: 'var(--neu-shadow-sm)' }}>
            <h3 style={{ margin: 0, fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: '16px' }}>Today's Attendance</h3>
            <div style={{ display: 'flex', gap: '32px', fontSize: '1.1rem', fontWeight: 600 }}>
              <span style={{ color: 'var(--state-present, #10b981)' }}>✓ <span style={{ margin: '0 4px' }}>{presentCount}</span> Present</span>
              <span style={{ color: 'var(--state-absent, #ef4444)' }}>A <span style={{ margin: '0 4px' }}>{absentCount}</span> Absent</span>
              <span style={{ color: 'var(--state-late, #f59e0b)' }}>L <span style={{ margin: '0 4px' }}>{lateCount}</span> Late</span>
            </div>
            <div style={{ marginTop: '16px', borderTop: '1px solid var(--neu-surface-inset)', paddingTop: '12px', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              {totalStudents} Students Enrolled
            </div>
          </div>

          {/* 4. WEEK NAVIGATION */}
          <div className="week-nav-bar">
            <button
              className="week-nav-btn"
              disabled={!hasWeekPanels || safeWeekIndex === 0}
              onClick={() => setActiveWeekIndex(prev => prev - 1)}
            >
              <ChevronLeft size={20} />
            </button>
            <div className="week-nav-info">
              <span className="week-title">{activePanel.label.toUpperCase()}</span>
              <span className="week-dates">{activePanel.range_label}</span>
            </div>
            <button
              className="week-nav-btn"
              disabled={!hasWeekPanels || safeWeekIndex === weekPanels.length - 1}
              onClick={() => setActiveWeekIndex(prev => prev + 1)}
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>

        {!hasWeekPanels ? (
          <div className="empty-state-message">
            No attendance weeks generated for this class yet.
          </div>
        ) : (
          <div className="register-table-wrapper">

            {/* 5. REGISTER TABLE */}
            <table className="register-table desktop">
              <thead>
                <tr>
                  <th className="th-sticky th-index">#</th>
                  <th className="th-sticky th-student">Student Name</th>
                  <th className="th-adm" style={{ opacity: 0.7, fontWeight: 500 }}>Adm No</th>

                  {activePanel.days.map(day => (
                    <th key={day.id} className={`th-day ${day.id === selectedDayId ? 'active-day-col' : 'inactive-day-col'}`}>
                      <div className="day-col-header" onClick={() => setSelectedDayId(day.id)} style={{ cursor: 'pointer', position: 'relative' }}>
                        {day.id === selectedDayId && <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-indigo-500 rounded-full"></div>}
                        <span className="d-code">{day.weekday_code}</span>
                        <span className="d-date">{new Date(day.date).getDate()}</span>
                      </div>
                    </th>
                  ))}

                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((row, index) => (
                  <tr key={row.student_id} className={focusedStudentId === row.student_id ? 'row-focused' : ''}>
                    <td className="td-sticky td-index">{index + 1}</td>
                    <td className="td-sticky td-student">
                      <span className="student-name-text">{row.student_name}</span>
                    </td>
                    <td className="td-adm" style={{ opacity: 0.7 }}>{row.admission_number || '-'}</td>

                    {row.day_cells.map((cell, idx) => (
                      <td key={idx} className={`td-mark ${!cell.is_open ? 'is-closed' : ''} ${cell.calendar_day_id === selectedDayId ? 'active-day-td' : 'inactive-day-td'}`}>
                        {!cell.is_open ? (
                          <div className="closed-label" title={cell.status_label}>
                            {cell.status_label.substring(0, 3)}
                          </div>
                        ) : (
                          <button
                            className={`mark-cell-btn state-${cell.status_code === '/' ? 'present' : cell.status_code === '-' ? 'empty' : 'other'} ${(!cell.is_editable || cell.calendar_day_id !== selectedDayId) ? 'readonly' : ''}`}
                            onClick={() => handleCycleState(row.student_id, cell.calendar_day_id, cell.status)}
                            disabled={!cell.is_editable || data.term_locked || cell.calendar_day_id !== selectedDayId}
                            title={cell.status_label}
                          >
                            <div className="inner-mark">{cell.status_code === '/' ? '✓' : cell.status_code === '-' ? '' : cell.status_code}</div>
                          </button>
                        )}
                      </td>
                    ))}

                  </tr>
                ))}
              </tbody>
            </table>

            {/* STICKY BOTTOM ACTION BAR */}
            <div className="sticky-action-bar">
              <div className="action-bar-content">
                <div className="action-summary" style={{ display: 'flex', gap: '24px', fontSize: '1.05rem', fontWeight: 600 }}>
                  <span style={{ color: 'var(--state-present, #10b981)' }}>✓ <span style={{ margin: '0 4px' }}>{presentCount}</span> Present</span>
                  <span style={{ color: 'var(--state-absent, #ef4444)' }}>A <span style={{ margin: '0 4px' }}>{absentCount}</span> Absent</span>
                  <span style={{ color: 'var(--state-late, #f59e0b)' }}>L <span style={{ margin: '0 4px' }}>{lateCount}</span> Late</span>
                </div>
                <button className={`btn-primary-large ${hasUnsavedChanges ? 'active pulse' : ''}`} onClick={handleSaveWeek} disabled={saving || !hasUnsavedChanges}>
                  {saving ? <Loader2 className="animate-spin" size={20} /> : 'Submit Attendance'}
                </button>
              </div>
            </div>
          </div>
        )}

      </div>

    </div>
  );
}
