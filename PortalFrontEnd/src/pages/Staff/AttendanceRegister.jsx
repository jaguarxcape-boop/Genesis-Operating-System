import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  teacherGetAttendanceRegister,
  teacherSubmitAttendanceChunked,
} from '../../api/staff/teacher';
import {
  CheckCircle2,
  ChevronLeft, ChevronRight,
  Users, Check, X, Cloud, ArrowLeft, Loader2, Clock3, AlertCircle, Minus, Search
} from 'lucide-react';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { useAuthStore } from '../../store/authStore';
import { useSound } from '../../hooks/useSound';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  Skeleton,
  Textarea,
} from '../../components/ui';
import { pageTransition } from '../../motion/presets';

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
  const { play } = useSound();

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
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 sm:px-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <EmptyState
          icon={AlertCircle}
          title="Failed to load register"
          description={error}
          action={
            <Button onClick={fetchData} variant="primary">
              Retry
            </Button>
          }
        />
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
    <motion.div
      {...pageTransition}
      className="mx-auto w-full max-w-7xl pb-24 lg:px-6 lg:py-6"
    >
      {/* ================================================================= */}
      {/* MOBILE EXPERIENCE (Native App Feel)                               */}
      {/* ================================================================= */}
      <div className="lg:hidden">
        {!editingStudentId && (
          <>
            <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 px-4 py-3 backdrop-blur">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigate(-1)}
                aria-label="Back"
              >
                <ArrowLeft size={20} />
              </Button>
              <div className="flex flex-col items-center text-center">
                <h1 className="text-base font-semibold text-[var(--color-text)]">Attendance</h1>
                <span className="text-xs text-[var(--color-text-muted)]">{data.form_name}</span>
              </div>
              <div className="w-10" aria-hidden="true" />
            </header>

            <div className="flex flex-col gap-4 px-4 py-4">
              {/* Week Navigation Strip */}
              <Card>
                <CardContent className="flex items-center justify-between p-3">
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={!hasWeekPanels || safeWeekIndex === 0}
                    onClick={() => {
                      play('tap');
                      setActiveWeekIndex(prev => prev - 1);
                    }}
                    aria-label="Previous week"
                  >
                    <ChevronLeft size={20} />
                  </Button>
                  <div className="text-center">
                    <div className="text-xs font-bold tracking-wider text-[var(--color-text)]">
                      {activePanel.label.toUpperCase()}
                    </div>
                    <div className="text-xs text-[var(--color-text-muted)]">
                      {activePanel.range_label}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={!hasWeekPanels || safeWeekIndex === weekPanels.length - 1}
                    onClick={() => {
                      play('tap');
                      setActiveWeekIndex(prev => prev + 1);
                    }}
                    aria-label="Next week"
                  >
                    <ChevronRight size={20} />
                  </Button>
                </CardContent>
              </Card>

              {/* Day Strip */}
              {hasWeekPanels && (
                <div className="grid grid-cols-5 gap-2">
                  {activePanel.days.map(day => {
                    const isSelected = day.id === selectedDayId;
                    return (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => {
                          play('tap');
                          setSelectedDayId(day.id);
                        }}
                        className={`flex min-h-[56px] flex-col items-center justify-center rounded-xl border text-center transition-colors ${
                          isSelected
                            ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white shadow-sm'
                            : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-surface-subtle)]'
                        }`}
                      >
                        <span className={`text-[11px] font-medium ${isSelected ? 'text-white/80' : 'text-[var(--color-text-muted)]'}`}>
                          {day.weekday_code}
                        </span>
                        <span className="text-sm font-bold">{new Date(day.date).getDate()}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Progress Section */}
              <Card>
                <CardContent className="flex flex-col gap-2.5 p-4">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-[var(--color-text-muted)]">Today&apos;s Attendance</span>
                    <span className="flex items-center gap-2 font-semibold">
                      <span className="text-emerald-600 dark:text-emerald-400">✓ {presentCount}</span>
                      <span className="text-[var(--color-text-muted)]">·</span>
                      <span className="text-rose-600 dark:text-rose-400">A {absentCount}</span>
                      <span className="text-[var(--color-text-muted)]">·</span>
                      <span className="text-amber-600 dark:text-amber-400">L {lateCount}</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--color-surface-subtle)]">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold text-[var(--color-text-muted)]">
                      {markedCount}/{totalStudents}
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Search + Unmarked Filter */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                  />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search student or admission no..."
                    className="pl-9"
                  />
                </div>
                <Button
                  variant={showUnmarkedOnly ? 'primary' : 'outline'}
                  size="icon"
                  onClick={() => {
                    play('tap');
                    setShowUnmarkedOnly(!showUnmarkedOnly);
                  }}
                  title="Show Unmarked Only"
                  aria-label="Show Unmarked Only"
                  className="relative shrink-0"
                >
                  <Users size={18} />
                  {showUnmarkedOnly && (
                    <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-white">
                      <Check size={10} strokeWidth={3} />
                    </span>
                  )}
                </Button>
              </div>

              {/* Swipeable Student List */}
              <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                {filteredStudents.length === 0 ? (
                  <div className="p-6 text-center text-sm text-[var(--color-text-muted)]">
                    No matching students found.
                  </div>
                ) : (
                  filteredStudents.map(row => {
                    const cell = row.day_cells.find(c => c.calendar_day_id === selectedDayId);
                    if (!cell) return null;

                    const isPresent = cell.status === 'PRESENT';
                    const isAbsent = cell.status === 'ABSENT';
                    const isLate = cell.status === 'LATE';
                    const isNotMarked = cell.status === '';

                    return (
                      <div
                        key={row.student_id}
                        className="relative overflow-hidden border-b border-[var(--color-border)] last:border-b-0"
                      >
                        <div className="absolute inset-y-0 left-0 z-0 flex w-1/2 items-center bg-emerald-500 pl-4 text-white">
                          <Check size={18} />
                        </div>
                        <div className="absolute inset-y-0 right-0 z-0 flex w-1/2 items-center justify-end bg-rose-500 pr-4 text-white">
                          <X size={18} />
                        </div>
                        <motion.div
                          className="relative z-10 flex cursor-pointer items-center justify-between gap-3 bg-[var(--color-surface)] px-4 py-3"
                          drag="x"
                          dragConstraints={{ left: 0, right: 0 }}
                          dragElastic={0.5}
                          onDragEnd={(e, { offset }) => {
                            if (offset.x > 80) {
                              play('success');
                              handleMobileState(row.student_id, selectedDayId, 'PRESENT');
                              quickSaveSingleRecord(row.student_id, selectedDayId, 'PRESENT', cell.remark);
                            } else if (offset.x < -80) {
                              play('tap');
                              handleMobileState(row.student_id, selectedDayId, 'ABSENT');
                              quickSaveSingleRecord(row.student_id, selectedDayId, 'ABSENT', cell.remark);
                            }
                          }}
                          onClick={(e) => {
                            if (e.defaultPrevented) return;
                            openDetailView(row.student_id, cell.status, cell.remark);
                          }}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-xs font-bold text-[var(--color-primary)]">
                              {row.student_initials}
                            </div>
                            <div className="flex min-w-0 flex-col">
                              <span className="truncate text-sm font-semibold text-[var(--color-text)]">
                                {row.student_name}
                              </span>
                              <span className="truncate text-xs text-[var(--color-text-muted)]">
                                {row.admission_number || `STU-${row.student_id.toString().padStart(3, '0')}`}
                              </span>
                            </div>
                          </div>

                          <div className="shrink-0">
                            {(() => {
                              const saveState = savingStudents[row.student_id];
                              if (saveState === 'saving') {
                                return <Loader2 size={18} className="animate-spin text-[var(--color-primary)]" />;
                              }
                              if (saveState === 'saved') {
                                return <CheckCircle2 size={18} className="text-emerald-500" />;
                              }
                              if (saveState === 'error') {
                                return <AlertCircle size={18} className="text-rose-500" />;
                              }
                              if (isNotMarked) {
                                return (
                                  <Badge variant="neutral" className="gap-1">
                                    <Minus size={12} /> Not marked
                                  </Badge>
                                );
                              }
                              if (isLate) {
                                return <Badge variant="warning">L · Late</Badge>;
                              }
                              return (
                                <div className="flex items-center gap-1">
                                  <span
                                    className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-md px-1.5 text-xs font-semibold ${
                                      isPresent
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-[var(--color-surface-subtle)] text-[var(--color-text-muted)]'
                                    }`}
                                  >
                                    <Check size={13} />
                                    {isPresent ? <span className="ml-0.5">P</span> : null}
                                  </span>
                                  <span
                                    className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-md px-1.5 text-xs font-semibold ${
                                      isAbsent
                                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                        : 'bg-[var(--color-surface-subtle)] text-[var(--color-text-muted)]'
                                    }`}
                                  >
                                    <X size={13} />
                                    {isAbsent ? <span className="ml-0.5">A</span> : null}
                                  </span>
                                </div>
                              );
                            })()}
                          </div>
                        </motion.div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Sticky Save Footer */}
              <div className="sticky bottom-3 z-20 flex items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/95 px-4 py-3 shadow-lg backdrop-blur">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--color-text-muted)]">
                  {(() => {
                    const savingCount = Object.values(savingStudents).filter(s => s === 'saving').length;
                    const savedCount = Object.values(savingStudents).filter(s => s === 'saved').length;
                    const errorCount = Object.values(savingStudents).filter(s => s === 'error').length;

                    if (saving) {
                      return (
                        <>
                          <Loader2 size={16} className="animate-spin text-[var(--color-primary)]" />
                          <span>Saving attendance... {progress || ''}</span>
                        </>
                      );
                    }
                    if (savingCount > 0) {
                      return (
                        <>
                          <Loader2 size={16} className="animate-spin text-[var(--color-primary)]" />
                          <span>Saving {savingCount === 1 ? '1 record' : `${savingCount} records`}...</span>
                        </>
                      );
                    }
                    if (hasUnsavedChanges) {
                      return (
                        <>
                          <Cloud size={16} className="text-amber-500" />
                          <span>Unsaved {errorCount > 0 ? (errorCount === 1 ? 'change' : 'changes') : 'changes'}</span>
                        </>
                      );
                    }
                    if (savedCount > 0) {
                      return (
                        <>
                          <CheckCircle2 size={16} className="text-emerald-500" />
                          <span>{savedCount === 1 ? 'Saved' : 'All saved'}</span>
                        </>
                      );
                    }
                    return (
                      <>
                        <CheckCircle2 size={16} className="text-emerald-500" />
                        <span>Up to date</span>
                      </>
                    );
                  })()}
                </div>
                <Button
                  variant={hasUnsavedChanges ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={handleSaveWeek}
                  disabled={saving || !attendanceOpen}
                >
                  {saving ? 'Saving...' : 'Save All'}
                </Button>
              </div>
            </div>
          </>
        )}

        {/* MOBILE DETAIL / ACTION VIEW */}
        {editingStudentId && (
          <div className="min-h-screen bg-[var(--color-bg)]">
            <header className="sticky top-0 z-20 flex items-center border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 px-4 py-3 backdrop-blur">
              <Button variant="ghost" size="sm" onClick={() => setEditingStudentId(null)} className="gap-1">
                <ChevronLeft size={18} />
                <span>Back</span>
              </Button>
            </header>

            <div className="flex flex-col gap-4 px-4 py-5">
              {(() => {
                const row = activePanel.student_rows.find(r => r.student_id === editingStudentId);
                if (!row) return null;

                return (
                  <>
                    <Card>
                      <CardContent className="flex items-center gap-4 p-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-base font-bold text-[var(--color-primary)]">
                          {row.student_initials}
                        </div>
                        <div className="flex flex-col">
                          <span className="text-base font-semibold text-[var(--color-text)]">{row.student_name}</span>
                          <span className="text-xs text-[var(--color-text-muted)]">
                            {row.admission_number || `STU-${row.student_id}`}
                          </span>
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardContent className="flex items-center justify-between p-4">
                        <span className="text-xs font-medium text-[var(--color-text-muted)]">{formattedDayText}</span>
                        <Badge
                          variant={
                            detailLocalState === 'ABSENT'
                              ? 'danger'
                              : detailLocalState === 'LATE'
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {detailLocalState === 'PRESENT'
                            ? 'Present'
                            : detailLocalState === 'ABSENT'
                              ? 'Absent'
                              : detailLocalState === 'LATE'
                                ? 'Late'
                                : 'Present'}
                        </Badge>
                      </CardContent>
                    </Card>

                    <div className="flex flex-col gap-2">
                      {[
                        { value: 'PRESENT', label: 'Present', icon: Check, activeClass: 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', dotClass: 'bg-emerald-500' },
                        { value: 'ABSENT', label: 'Absent', icon: X, activeClass: 'border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400', dotClass: 'bg-rose-500' },
                        { value: 'LATE', label: 'Late', icon: Clock3, activeClass: 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400', dotClass: 'bg-amber-500' },
                      ].map(opt => {
                        const Icon = opt.icon;
                        const selected = detailLocalState === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              play('tap');
                              setDetailLocalState(opt.value);
                            }}
                            className={`flex min-h-[52px] items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors ${
                              selected
                                ? opt.activeClass
                                : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <Icon size={18} />
                              <span className="text-sm font-semibold">{opt.label}</span>
                            </div>
                            <span
                              className={`h-4 w-4 rounded-full border-2 ${
                                selected
                                  ? `${opt.dotClass} border-transparent`
                                  : 'border-[var(--color-border)]'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Textarea
                        placeholder="Optional note..."
                        value={detailNotes}
                        onChange={(e) => setDetailNotes(e.target.value)}
                        maxLength={200}
                        rows={3}
                      />
                      <span className="text-right text-xs text-[var(--color-text-muted)]">
                        {detailNotes.length}/200
                      </span>
                    </div>

                    <Button variant="primary" size="lg" onClick={handleSaveDetailAndClose} className="w-full">
                      Save Attendance
                    </Button>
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
      <div className="hidden lg:flex lg:flex-col lg:gap-6">
        {/* Header & Context */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text)]">
              {data.form_name} Attendance
            </h1>
            <div className="mt-1 flex items-center gap-2 text-sm font-medium text-[var(--color-text-muted)]">
              <span>{data.term_label}</span>
              <span>•</span>
              <span>{data.academic_year_label}</span>
            </div>
          </div>
          <div className="text-right">
            <span className="text-base font-semibold text-[var(--color-text)]">{formattedDayText}</span>
          </div>
        </div>

        {/* Today Summary Card */}
        <Card>
          <CardContent className="flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Today&apos;s Attendance
                </h2>
                <div className="mt-3 flex flex-wrap items-center gap-8 text-base font-semibold">
                  <span className="text-emerald-600 dark:text-emerald-400">✓ {presentCount} Present</span>
                  <span className="text-rose-600 dark:text-rose-400">A {absentCount} Absent</span>
                  <span className="text-amber-600 dark:text-amber-400">L {lateCount} Late</span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="relative w-64">
                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                  />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter students..."
                    className="pl-9"
                  />
                </div>
                <Button
                  variant={showUnmarkedOnly ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => {
                    play('tap');
                    setShowUnmarkedOnly(!showUnmarkedOnly);
                  }}
                >
                  <Users size={15} />
                  <span>Unmarked Only</span>
                </Button>
              </div>
            </div>
            <div className="border-t border-[var(--color-border)] pt-3 text-sm text-[var(--color-text-muted)]">
              {totalStudents} Students Enrolled · Click a day header to switch active marking day · Keyboard shortcuts: ↑/↓ + P/A/L
            </div>
          </CardContent>
        </Card>

        {/* Week Navigation */}
        <Card>
          <CardContent className="flex items-center justify-between p-3">
            <Button
              variant="outline"
              size="icon"
              disabled={!hasWeekPanels || safeWeekIndex === 0}
              onClick={() => {
                play('tap');
                setActiveWeekIndex(prev => prev - 1);
              }}
              aria-label="Previous week"
            >
              <ChevronLeft size={18} />
            </Button>
            <div className="flex flex-col items-center text-center">
              <span className="text-xs font-bold tracking-wider text-[var(--color-text)]">
                {activePanel.label.toUpperCase()}
              </span>
              <span className="text-xs text-[var(--color-text-muted)]">{activePanel.range_label}</span>
            </div>
            <Button
              variant="outline"
              size="icon"
              disabled={!hasWeekPanels || safeWeekIndex === weekPanels.length - 1}
              onClick={() => {
                play('tap');
                setActiveWeekIndex(prev => prev + 1);
              }}
              aria-label="Next week"
            >
              <ChevronRight size={18} />
            </Button>
          </CardContent>
        </Card>

        {!hasWeekPanels ? (
          <EmptyState
            icon={Users}
            title="No attendance weeks available"
            description="No attendance weeks generated for this class yet."
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-left text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    <th className="w-12 px-4 py-3">#</th>
                    <th className="min-w-[220px] px-4 py-3">Student Name</th>
                    <th className="min-w-[120px] px-4 py-3">Adm No</th>
                    {activePanel.days.map(day => {
                      const isActiveDay = day.id === selectedDayId;
                      return (
                        <th key={day.id} className="px-3 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              play('tap');
                              setSelectedDayId(day.id);
                            }}
                            className={`relative mx-auto flex min-w-[52px] flex-col items-center rounded-lg px-2 py-1.5 transition-colors ${
                              isActiveDay
                                ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)] ring-1 ring-[var(--color-primary)]/40'
                                : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface)]'
                            }`}
                          >
                            {isActiveDay && (
                              <span className="mb-0.5 h-1.5 w-1.5 rounded-full bg-[var(--color-primary)]" />
                            )}
                            <span className="text-[11px] font-semibold">{day.weekday_code}</span>
                            <span className="text-sm font-bold">{new Date(day.date).getDate()}</span>
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {filteredStudents.map((row, index) => (
                    <tr
                      key={row.student_id}
                      onClick={() => setFocusedStudentId(row.student_id)}
                      className={`transition-colors ${
                        focusedStudentId === row.student_id
                          ? 'bg-[var(--color-primary-soft)]/40'
                          : 'hover:bg-[var(--color-surface-subtle)]/60'
                      }`}
                    >
                      <td className="px-4 py-3 text-xs text-[var(--color-text-muted)]">{index + 1}</td>
                      <td className="px-4 py-3 font-medium text-[var(--color-text)]">{row.student_name}</td>
                      <td className="px-4 py-3 text-xs text-[var(--color-text-muted)]">
                        {row.admission_number || '-'}
                      </td>

                      {row.day_cells.map((cell, idx) => {
                        const isActiveDay = cell.calendar_day_id === selectedDayId;
                        const isReadonly = !cell.is_editable || data.term_locked || !isActiveDay;
                        const isPresent = cell.status_code === '/';
                        const isEmpty = cell.status_code === '-' || !cell.status_code;
                        const isAbsent = cell.status === 'ABSENT';
                        const isLate = cell.status === 'LATE';

                        return (
                          <td
                            key={idx}
                            className={`px-3 py-2 text-center ${
                              isActiveDay ? 'bg-[var(--color-primary-soft)]/15' : ''
                            }`}
                          >
                            {!cell.is_open ? (
                              <span
                                className="inline-block rounded bg-[var(--color-surface-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--color-text-muted)]"
                                title={cell.status_label}
                              >
                                {cell.status_label.substring(0, 3)}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  play('tap');
                                  handleCycleState(row.student_id, cell.calendar_day_id, cell.status);
                                }}
                                disabled={isReadonly}
                                title={cell.status_label}
                                className={`inline-flex h-9 w-10 items-center justify-center rounded-lg border text-sm font-bold transition-all ${
                                  isPresent
                                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : isAbsent
                                      ? 'border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                      : isLate
                                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                        : isEmpty
                                          ? 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)]'
                                          : 'border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-text)]'
                                } ${
                                  isReadonly
                                    ? 'cursor-not-allowed opacity-60'
                                    : 'cursor-pointer hover:scale-105'
                                }`}
                              >
                                {isPresent ? '✓' : isEmpty ? '' : cell.status_code}
                              </button>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Sticky Bottom Action Bar */}
            <div className="sticky bottom-0 flex items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-surface)]/95 px-6 py-4 backdrop-blur">
              <div className="flex items-center gap-6 text-sm font-semibold">
                <span className="text-emerald-600 dark:text-emerald-400">✓ {presentCount} Present</span>
                <span className="text-rose-600 dark:text-rose-400">A {absentCount} Absent</span>
                <span className="text-amber-600 dark:text-amber-400">L {lateCount} Late</span>
              </div>
              <Button
                variant="primary"
                size="lg"
                onClick={handleSaveWeek}
                disabled={saving || !hasUnsavedChanges}
              >
                {saving ? (
                  <>
                    <Loader2 className="animate-spin" size={18} />
                    <span>Submitting {progress || ''}</span>
                  </>
                ) : (
                  'Submit Attendance'
                )}
              </Button>
            </div>
          </Card>
        )}
      </div>
    </motion.div>
  );
}
