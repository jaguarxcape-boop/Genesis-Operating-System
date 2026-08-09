import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  teacherGetAttendanceRegister, 
  teacherSubmitAttendanceChunked,
  teacherBulkMarkAttendanceChunked 
} from '../../api/staff/teacher';
import { 
  CheckCircle2, MoreVertical, Menu, 
  ChevronLeft, ChevronRight, Search, 
  Users, Check, X, Minus, Cloud, Sparkles, Printer, ArrowLeft, Loader2, Clock3, AlertCircle
} from 'lucide-react'; 
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import './AttendanceRegister.css';

const ATTENDANCE_STATES = [
  { value: 'PRESENT', code: '/', label: 'Present', tone: 'success' },
  { value: 'ABSENT', code: 'A', label: 'Absent', tone: 'danger' },
  { value: 'LATE', code: 'L', label: 'Late', tone: 'warning' },
  { value: 'EXCUSED', code: 'E', label: 'Excused', tone: 'secondary' },
  { value: '', code: '-', label: 'Not marked', tone: 'light' }
];

export default function AttendanceRegister() {
  const { formId } = useParams();
  const navigate = useNavigate();
  const { notify } = usePremiumNotification();
  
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
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [selectedDays, setSelectedDays] = useState([]);
  
  // Mobile specific state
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
      const draft = localStorage.getItem(`attendance_draft_${formId}`);
      let hasDraft = false;
      if (draft) {
        try {
          const parsedDraft = JSON.parse(draft);
          if (weekPanels[activeIdx] && parsedDraft.days?.[0]?.date === weekPanels[activeIdx].days?.[0]?.date) {
            weekPanels[activeIdx].student_rows = parsedDraft.student_rows;
            hasDraft = true;
          }
        } catch {
          // ignore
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
        localStorage.setItem(`attendance_draft_${formId}`, JSON.stringify(activePanel));
      }
    }
  }, [hasUnsavedChanges, data, safeWeekIndex, formId]);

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
      } else if (['p', 'a', 'l', 'e'].includes(e.key.toLowerCase())) {
        if (!focusedStudentId) return;
        
        // Find the first editable day to mark (for desktop, or if selectedDayId exists for mobile)
        const targetDay = selectedDayId 
          ? activePanel.days.find(d => d.id === selectedDayId) 
          : activePanel.days.find(d => {
              const cell = visibleRows[Math.max(0, currentIndex)].day_cells.find(c => c.calendar_day_id === d.id);
              return cell && cell.is_editable;
            });
            
        if (targetDay) {
           const statusMap = { 'p': 'PRESENT', 'a': 'ABSENT', 'l': 'LATE', 'e': 'EXCUSED' };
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
              localStorage.removeItem(`attendance_draft_${formId}`);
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

  const handleBulkMark = async () => {
    if (selectedStudents.length === 0 || selectedDays.length === 0) {
      notify("Please select at least one student and one day.", 'warning');
      return;
    }
    try {
      setSaving(true);
      setProgress("0%");
      await teacherBulkMarkAttendanceChunked(formId, selectedStudents, selectedDays, (current, total) => {
        setProgress(`${Math.round((current / total) * 100)}%`);
      });
      await fetchData();
      setSelectedStudents([]);
      setSelectedDays([]);
      notify("Bulk attendance updated successfully.", 'success');
    } catch (err) {
      notify("Bulk marking failed: " + err.message, 'error');
    } finally {
      setSaving(false);
      setProgress(null);
    }
  };

  const handleSaveWeek = async () => {
    if (!hasWeekPanels) return;
    try {
      setSaving(true);
      setProgress("0%");
      let totalRecords = 0;
      const daysToSave = [];
      
      for (const day of activePanel.days) {
        if (!activePanel.editable_day_count) continue;
        
        // Skip days that are in the future (backend determines this)
        const firstCell = activePanel.student_rows[0]?.day_cells.find(c => c.calendar_day_id === day.id);
        if (firstCell && firstCell.is_future) continue;

        const dayRecords = activePanel.student_rows.map(row => {
          const cell = row.day_cells.find(c => c.calendar_day_id === day.id);
          return { student_id: row.student_id, status: cell?.status ?? '', remark: cell?.remark ?? '' };
        });
        daysToSave.push({ date: day.date, records: dayRecords });
        totalRecords += dayRecords.length;
      }
      
      let completedRecords = 0;
      for (const day of daysToSave) {
        await teacherSubmitAttendanceChunked(formId, day.date, day.records, (currentChunkEnd) => {
          const overallProgress = Math.round(((completedRecords + currentChunkEnd) / totalRecords) * 100);
          setProgress(`${overallProgress}%`);
        });
        completedRecords += day.records.length;
      }
      
      notify('Attendance saved successfully.', 'success');
      localStorage.removeItem(`attendance_draft_${formId}`);
      setHasUnsavedChanges(false);
      fetchData();
    } catch (err) {
      notify('Save failed: ' + err.message, 'error');
    } finally {
      setSaving(false);
      setProgress(null);
    }
  };

  const handleMagicFill = () => {
    if (data?.term_locked || !hasWeekPanels) return;
    
    // Capture the current selected day id safely
    const currentSelectedDayId = selectedDayId;
    
    setData(prev => {
      const newData = deepCopyData(prev);
      const safeIdx = Math.min(Math.max(0, activeWeekIndex), newData.week_panels?.length - 1 || 0);
      const panel = newData.week_panels?.[safeIdx];
      if (!panel) return prev;
      
      let filledAny = false;
      panel.student_rows.forEach(row => {
        row.day_cells.forEach(cell => {
          // If no specific day selected (desktop), fill all open days.
          // If selectedDayId exists (mobile), fill only that day.
          const isTargetDay = currentSelectedDayId ? Number(cell.calendar_day_id) === Number(currentSelectedDayId) : true;
          
          if (cell.is_editable && cell.is_open && isTargetDay && (!cell.status || cell.status === '')) {
            cell.status = 'PRESENT';
            cell.status_code = '/';
            cell.status_label = 'Present';
            cell.status_tone = 'success';
            filledAny = true;
          }
        });
      });
      
      if (filledAny) {
        setHasUnsavedChanges(true);
      }
      return newData;
    });
  };

  const toggleStudentSelection = (id) => setSelectedStudents(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  const toggleDaySelection = (id) => setSelectedDays(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);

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

  // --- Derived Stats ---
  let markedCount = 0;
  let totalStudents = data.class_enrollment.total || activePanel.student_rows.length;
  let attendanceOpen = activePanel.editable_day_count > 0;
  
  // Calculate stats based on context (Mobile = Selected Day, Desktop = Weekly aggregate if needed, but here we show general stats)
  if (selectedDayId && activePanel.student_rows) {
    activePanel.student_rows.forEach(row => {
      const cell = row.day_cells.find(c => c.calendar_day_id === selectedDayId);
      if (cell && cell.status && cell.status !== '') {
        markedCount++;
      }
    });
  } else {
    // Fallback for desktop summary (aggregate of all days could be complex, let's keep it simple)
    markedCount = activePanel.summary.attended_count || 0; 
  }
  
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
  const formattedDayText = activeDayObj ? `${activeDayObj.label}, ${new Date(activeDayObj.date).getDate()} ${activePanel.label.split(' ')[0]}` : '';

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
              
              {showOverflowMenu && (
                <div className="mobile-dropdown-menu">
                  <button onClick={() => { window.print(); setShowOverflowMenu(false); }}><Printer size={14} className="mr-2 inline" /> Print View</button>
                </div>
              )}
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
                  <span>Attendance</span>
                  <span className="marked-lbl">{markedCount} / {totalStudents} marked</span>
                </div>
                <div className="progress-bar-container">
                  <div className="progress-bar-fill" style={{ width: `${progressPercent}%` }}></div>
                  <span className="progress-pct">{progressPercent}%</span>
                </div>
              </div>

              <div className="search-filter-row">
                <div className="search-box">
                  <Search size={16} className="search-icon" />
                  <input 
                    type="text" 
                    placeholder="Search students..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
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

              <div className="quick-actions-grid">
                <button className="action-btn text-purple" onClick={handleMagicFill} disabled={!attendanceOpen}>
                  <Sparkles size={16} /> Magic Fill Day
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
                           detailLocalState === 'LATE' ? 'Late' :
                           detailLocalState === 'EXCUSED' ? 'Excused' : 'Not marked'}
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

                      <div 
                        className={`mark-option-row excused ${detailLocalState === 'EXCUSED' ? 'selected' : ''}`}
                        onClick={() => setDetailLocalState('EXCUSED')}
                      >
                        <div className="option-left">
                          <AlertCircle size={20} className={detailLocalState === 'EXCUSED' ? 'text-primary' : 'text-gray'} />
                          <div className="option-text">
                            <span className="o-title">Excused</span>
                          </div>
                        </div>
                        <div className={`radio-circle ${detailLocalState === 'EXCUSED' ? 'checked' : ''}`} style={{ backgroundColor: detailLocalState === 'EXCUSED' ? '#38bdf8' : '' }}></div>
                      </div>

                      <div 
                        className={`mark-option-row not-marked ${detailLocalState === '' ? 'selected' : ''}`}
                        onClick={() => setDetailLocalState('')}
                      >
                        <div className="option-left">
                          <Minus size={20} className={detailLocalState === '' ? 'text-gray' : 'text-gray-light'} />
                          <div className="option-text">
                            <span className="o-title">Not marked</span>
                          </div>
                        </div>
                        <div className={`radio-circle ${detailLocalState === '' ? 'checked bg-gray' : ''}`}></div>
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
        
        {/* 1. REGISTER IDENTITY */}
        <div className="register-identity">
          <div className="register-identity-inner">
            <h1 className="register-identity-school">{data.school_name || 'School Institution'}</h1>
            <h2 className="register-identity-title">Register of Attendance</h2>
            
            <div className="register-identity-grid">
              <div className="identity-item">
                <span className="identity-label">Town/City</span>
                <span className="identity-value">{data.town || 'Accra'}</span>
              </div>
              <div className="identity-item">
                <span className="identity-label">Academic Year</span>
                <span className="identity-value">{data.academic_year_label}</span>
              </div>
              <div className="identity-item">
                <span className="identity-label">Class / Form</span>
                <span className="identity-value">{data.form_name}</span>
              </div>
              <div className="identity-item">
                <span className="identity-label">Term</span>
                <span className="identity-value">{data.term_label}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 2. REGISTER HEADER & SUMMARY */}
        <div className="register-controls-area">
          <div className="controls-header">
            <div className="context-title">
              <h2>{data.form_name} Attendance</h2>
              <p>Weekly closings = attended days ÷ active school days</p>
            </div>
            <div className="context-actions">
              <div className="desktop-search-filter mr-4 flex items-center gap-2">
                <div className="search-box">
                  <Search size={16} className="search-icon" />
                  <input 
                    type="text" 
                    placeholder="Search students..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <button 
                  className={`btn-secondary ${showUnmarkedOnly ? 'active text-primary border-primary' : ''}`}
                  onClick={() => setShowUnmarkedOnly(!showUnmarkedOnly)}
                  title="Show Unmarked Only"
                >
                  <Users size={16} /> Unmarked {showUnmarkedOnly && <Check size={14} className="ml-1 text-danger" />}
                </button>
              </div>
              <button className="btn-secondary" onClick={() => window.print()} title="Print Register">
                <Printer size={16} /> Print
              </button>
              <button 
                className="btn-magic" 
                onClick={handleMagicFill}
                disabled={saving || data.term_locked || !activePanel.editable_day_count}
                title="Mark all empty cells as Present for the open week"
              >
                <Sparkles size={16} /> Magic Fill
              </button>
            </div>
          </div>

          <div className="summary-stats">
            <div className="summary-item">
              <span className="s-label">Enrolled</span>
              <span className="s-value">{data.class_enrollment.total}</span>
            </div>
            <div className="summary-item">
              <span className="s-label">Rate</span>
              <span className="s-value success">{activePanel.summary.attendance_rate_label}</span>
            </div>
            <div className="summary-item">
              <span className="s-label">Status</span>
              <span className="s-value">{activePanel.editable_day_count > 0 ? 'OPEN' : 'CLOSED'}</span>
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
            
            {/* Contextual Bulk Action Bar */}
            {selectedStudents.length > 0 && selectedDays.length > 0 && (
              <div className="bulk-action-bar">
                <span className="bulk-info">
                  {selectedStudents.length} students, {selectedDays.length} days selected
                </span>
                <button className="btn-primary" onClick={handleBulkMark} disabled={saving}>
                  {saving ? `Marking... ${progress || ''}` : 'Mark Present'}
                </button>
              </div>
            )}

            {/* 5. REGISTER TABLE */}
            <table className="register-table desktop">
              <thead>
                <tr>
                  <th className="th-sticky th-select"><input type="checkbox" disabled /></th>
                  <th className="th-sticky th-index">#</th>
                  <th className="th-sticky th-student">Student Name</th>
                  <th className="th-adm">Adm No</th>
                  
                  {activePanel.days.map(day => (
                    <th key={day.id} className="th-day">
                      <div className="day-col-header">
                        <input 
                          type="checkbox" 
                          onChange={() => toggleDaySelection(day.id)}
                          checked={selectedDays.includes(day.id)}
                          title="Select day for bulk marking"
                        />
                        <span className="d-code">{day.weekday_code}</span>
                        <span className="d-date">{new Date(day.date).getDate()}</span>
                      </div>
                    </th>
                  ))}
                  
                  <th className="th-closing">Closing</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((row, index) => (
                  <tr key={row.student_id} className={focusedStudentId === row.student_id ? 'row-focused' : ''}>
                    <td className="td-sticky td-select">
                      <input 
                        type="checkbox" 
                        onChange={() => toggleStudentSelection(row.student_id)}
                        checked={selectedStudents.includes(row.student_id)}
                      />
                    </td>
                    <td className="td-sticky td-index">{index + 1}</td>
                    <td className="td-sticky td-student">
                      <span className="student-name-text">{row.student_name}</span>
                    </td>
                    <td className="td-adm">{row.admission_number || '-'}</td>
                    
                    {row.day_cells.map((cell, idx) => (
                      <td key={idx} className={`td-mark ${!cell.is_open ? 'is-closed' : ''}`}>
                        {!cell.is_open ? (
                          <div className="closed-label" title={cell.status_label}>
                            {cell.status_label.substring(0, 3)}
                          </div>
                        ) : (
                          <button 
                            className={`mark-cell-btn state-${cell.status_code === '/' ? 'present' : cell.status_code === '-' ? 'empty' : 'other'} ${!cell.is_editable ? 'readonly' : ''}`}
                            onClick={() => handleCycleState(row.student_id, cell.calendar_day_id, cell.status)}
                            disabled={!cell.is_editable || data.term_locked}
                            title={cell.status_label}
                          >
                            {cell.status_code}
                          </button>
                        )}
                      </td>
                    ))}
                    
                    {/* 7. CLOSING COLUMN */}
                    <td className="td-closing">
                      <span className="closing-badge">{row.closing_value}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 8. SAVE EXPERIENCE */}
        {!data.term_locked && activePanel.editable_day_count > 0 && (
          <div className="save-experience-bar">
            <div className="save-status-indicator">
              {saving ? (
                <><Loader2 size={20} className="animate-spin text-primary" /> <span className="status-text">Saving attendance... {progress}</span></>
              ) : hasUnsavedChanges ? (
                <><div className="dot warning"></div> <span className="status-text warning">Unsaved changes</span></>
              ) : (
                <><div className="dot success"></div> <span className="status-text success">All changes saved</span></>
              )}
            </div>
            
            <button 
              className={`btn-save-primary ${hasUnsavedChanges ? 'pulse' : ''}`} 
              onClick={handleSaveWeek} 
              disabled={saving || !hasUnsavedChanges}
            >
              Save Register
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
