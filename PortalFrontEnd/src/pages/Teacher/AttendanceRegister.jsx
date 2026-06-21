import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  teacherGetAttendanceRegister, 
  teacherSubmitAttendanceChunked,
  teacherBulkMarkAttendanceChunked 
} from '../../api/teacher/teacher';
import { CheckCircle2 } from 'lucide-react';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import './AttendanceRegister.css';

const ATTENDANCE_STATES = [
  { value: 'PRESENT', code: '/', label: 'Present', tone: 'success' },
  { value: 'ABSENT', code: 'A', label: 'Absent', tone: 'danger' },
  { value: 'LATE', code: 'L', label: 'Late', tone: 'warning' },
  { value: 'EXCUSED', code: 'E', label: 'Excused', tone: 'secondary' },
  { value: '', code: '-', label: 'Not Marked', tone: 'light' }
];

export default function AttendanceRegister() {
  const { formId } = useParams();
  const navigate = useNavigate();
  const { notify } = usePremiumNotification();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeWeekIndex, setActiveWeekIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(null);
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [selectedDays, setSelectedDays] = useState([]);

  useEffect(() => {
    fetchData();
  }, [formId]);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await teacherGetAttendanceRegister(formId);
      setData(res);
      
      // Find the currently active week (is_selected: true)
      const weekPanels = Array.isArray(res?.week_panels) ? res.week_panels : [];
      const activeIdx = weekPanels.findIndex(p => p.is_selected);
      setActiveWeekIndex(activeIdx >= 0 ? activeIdx : 0);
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
    label: 'No register weeks yet',
    range_label: 'Attendance calendar is not available yet.',
    editable_day_count: 0,
    days: [],
    student_rows: [],
    summary: {
      attendance_rate_label: '0%',
      attended_count: 0,
      total_expected_marks: 0,
    },
  };

  const handleCycleState = (studentId, dayId, currentStat) => {
    if (data?.term_locked || !hasWeekPanels) return;

    setData(prev => {
      const newData = { ...prev };
      const panel = newData.week_panels?.[safeWeekIndex];
      if (!panel) return prev;

      const row = panel.student_rows.find(r => r.student_id === studentId);
      if (!row) return prev;

      const cell = row.day_cells.find(c => c.calendar_day_id === dayId);
      if (!cell) return prev;
      
      if (!cell.is_editable) return prev;

      const currentIndex = ATTENDANCE_STATES.findIndex(s => s.value === currentStat);
      const nextIndex = (currentIndex + 1) % ATTENDANCE_STATES.length;
      const nextState = ATTENDANCE_STATES[nextIndex];

      cell.status = nextState.value;
      cell.status_code = nextState.code;
      cell.status_label = nextState.label;
      cell.status_tone = nextState.tone;

      return newData;
    });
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
      await fetchData(); // Refresh data
      setSelectedStudents([]);
      setSelectedDays([]);
      notify("Bulk attendance updated!", 'success');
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
        
        const dayRecords = activePanel.student_rows.map(row => {
          const cell = row.day_cells.find(c => c.calendar_day_id === day.id);
          return {
            student_id: row.student_id,
            status: cell?.status ?? ''
          };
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

      notify('Attendance for the week saved successfully!', 'success');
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

    setData(prev => {
      const newData = { ...prev };
      const panel = newData.week_panels?.[safeWeekIndex];
      if (!panel) return prev;

      panel.student_rows.forEach(row => {
        row.day_cells.forEach(cell => {
          if (cell.is_editable && cell.is_open) {
            cell.status = 'PRESENT';
            cell.status_code = '/';
            cell.status_label = 'Present';
            cell.status_tone = 'success';
          }
        });
      });

      return newData;
    });
  };

  const toggleStudentSelection = (id) => {
    setSelectedStudents(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  };

  const toggleDaySelection = (id) => {
    setSelectedDays(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  };

  if (loading) return <div className="register-loading">Loading Register...</div>;
  if (error) return <div className="register-error">Error: {error}</div>;

  return (
    <div className="attendance-register-container">
      <div className="register-identity">
        <div className="register-identity__year-tag">{data.academic_year_label}</div>
        <div className="register-identity__school">{data.school_name || 'Your Institution'}</div>
        <div className="register-identity__title">REGISTER OF ATTENDANCE AND FEES</div>
        
        <div className="register-identity__grid">
          <div className="register-identity__item">
            <span className="register-identity__label">Town/City</span>
            <span className="register-identity__value">{data.town || 'JASIKAN'}</span>
          </div>
          <div className="register-identity__item">
            <span className="register-identity__label">Class / Form</span>
            <span className="register-identity__value">{data.form_name}</span>
          </div>
          <div className="register-identity__item">
            <span className="register-identity__label">Term</span>
            <span className="register-identity__value">{data.term_label}</span>
          </div>
        </div>
      </div>

      <div className="register-controls">
        <header className="register-header">
          <div className="header-info">
            <span className="kicker">{data.form_name} Attendance Register</span>
            <h1>Attendance Register</h1>
            <p className="subtitle">Weekly closings = attended days ÷ active school days</p>
          </div>
          <div className="header-actions">
             <button 
               className="btn-magic-fill" 
               onClick={handleMagicFill}
               disabled={saving || data.term_locked || !activePanel.editable_day_count}
               title="Mark everyone present for the week"
             >
               <CheckCircle2 size={18} />
               <span>Magic Fill</span>
             </button>
             <button className="btn-premium-secondary" onClick={() => navigate(-1)} style={{ padding: '8px 16px', borderRadius: '10px' }}>Back</button>
             <button className="btn-premium-secondary" onClick={() => window.print()} style={{ padding: '8px 16px', borderRadius: '10px' }}>Print View</button>
             {selectedStudents.length > 0 && selectedDays.length > 0 && (
               <button className="btn-bulk" onClick={handleBulkMark} disabled={saving}>
                 {saving ? `Marking... ${progress || ''}` : `Mark ${selectedStudents.length} Students Present`}
               </button>
             )}
          </div>
        </header>

        <div className="overview-stats-pills">
          <div className="stat-pill">
            <span className="label">Enrolled:</span>
            <span className="value">{data.class_enrollment.total}</span>
            <span className="hint">({data.class_enrollment.boys}B, {data.class_enrollment.girls}G)</span>
          </div>
          <div className="stat-pill">
            <span className="label">Rate:</span>
            <span className="value success">{activePanel.summary.attendance_rate_label}</span>
          </div>
          <div className="stat-pill">
            <span className="label">Status:</span>
            <span className="value">{activePanel.editable_day_count > 0 ? 'Open' : 'Closed'}</span>
          </div>
        </div>

        <div className="week-switcher">
          <button 
            disabled={!hasWeekPanels || safeWeekIndex === 0} 
            onClick={() => setActiveWeekIndex(prev => prev - 1)}
          >
            &lsaquo;
          </button>
          <div className="week-info">
            <span className="week-label">{activePanel.label}</span>
            <span className="week-range">{activePanel.range_label}</span>
          </div>
          <button 
            disabled={!hasWeekPanels || safeWeekIndex === weekPanels.length - 1} 
            onClick={() => setActiveWeekIndex(prev => prev + 1)}
          >
            &rsaquo;
          </button>
        </div>
      </div>

      {!hasWeekPanels && (
        <div className="register-error">
          No attendance weeks are available for this class yet. Generate or open the attendance calendar for the term, then reload this page.
        </div>
      )}

      <div className="register-table-wrap">
        <table className="register-table">
          <thead>
            <tr>
              <th className="sticky-col select-col"></th>
              <th className="sticky-col student-col">Student Name</th>
              <th className="adm-col">Adm. No</th>
              {activePanel.days.map(day => (
                <th key={day.id} className="day-col">
                  <div className="day-header">
                    <input 
                      type="checkbox" 
                      onChange={() => toggleDaySelection(day.id)}
                      checked={selectedDays.includes(day.id)}
                    />
                    <span className="day-code">{day.weekday_code}</span>
                    <span className="day-date">{new Date(day.date).getDate()}</span>
                  </div>
                </th>
              ))}
              <th className="closing-col">Closing</th>
            </tr>
          </thead>
          <tbody>
            {activePanel.student_rows.map(row => (
              <tr key={row.student_id}>
                <td className="sticky-col select-col">
                  <input 
                    type="checkbox" 
                    onChange={() => toggleStudentSelection(row.student_id)}
                    checked={selectedStudents.includes(row.student_id)}
                  />
                </td>
                <td className="sticky-col student-col">
                  <div className="student-info">
                    <span className="avatar">{row.student_initials}</span>
                    <span className="name">{row.student_name}</span>
                  </div>
                </td>
                <td className="adm-col">{row.admission_number || '-'}</td>
                {row.day_cells.map((cell, idx) => (
                  <td key={idx} className={`mark-col ${!cell.is_open ? 'exception' : ''}`}>
                    {!cell.is_open ? (
                      <div className="exception-label">
                        {cell.status_label}
                      </div>
                    ) : (
                      <button 
                        className={`mark-btn tone-${cell.status_tone} ${!cell.is_editable ? 'readonly' : ''}`}
                        onClick={() => handleCycleState(row.student_id, cell.calendar_day_id, cell.status)}
                        disabled={!cell.is_editable || data.term_locked}
                      >
                        {cell.status_code}
                      </button>
                    )}
                  </td>
                ))}
                <td className="closing-col">
                  <span className={`closing-pill ${row.closing_value !== '-' ? 'active' : ''}`}>
                    {row.closing_value}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!data.term_locked && activePanel.editable_day_count > 0 && (
        <div className="register-footer">
          <p className="save-hint">Click on marks to cycle through states: Present (/) → Absent (A) → Late (L) → Excused (E)</p>
          <button className="btn-save" onClick={handleSaveWeek} disabled={saving}>
            {saving ? `Saving... ${progress || ''}` : 'Save Weekly Attendance'}
          </button>
        </div>
      )}
    </div>
  );
}

