import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Plus, Save, 
  Trash2, CheckCircle2, AlertCircle,
  Network, ShieldUser, CalendarClock
} from 'lucide-react';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import { getStaff, getSubjectAssignments, assignSubjectToTeacher, deleteSubjectAssignment } from '../../api/admin/people';
import { getDepartments, getForms, getSubjects, getTerms, getTimetables, createTimetable, deleteTimetable } from '../../api/admin/academics';
import './AdminCommon.css';
import './AssignmentManager.css';

const AssignmentManager = () => {
  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [data, setData] = useState({ staff: [], depts: [], forms: [], subjects: [], terms: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Assignment Logic State
  const [currentAssignments, setCurrentAssignments] = useState([]);
  const [savedAssignments, setSavedAssignments] = useState([]);
  const [timetableRows, setTimetableRows] = useState([]);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleSubmitting, setScheduleSubmitting] = useState(false);

  const days = [
    { value: 1, label: 'Monday' },
    { value: 2, label: 'Tuesday' },
    { value: 3, label: 'Wednesday' },
    { value: 4, label: 'Thursday' },
    { value: 5, label: 'Friday' },
  ];

  useEffect(() => {
    fetchAll();
  }, []);

  const fetchAll = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [s, d, f, sub, t, assignments] = await Promise.all([
        getStaff(), getDepartments(), getForms(), getSubjects(), getTerms(), getSubjectAssignments()
      ]);
      setData({
        staff: s?.results || [],
        depts: d?.results || [],
        forms: f?.results || [],
        subjects: sub?.results || [],
        terms: t?.results || [],
        assignments: assignments?.results || []
      });
      setSavedAssignments(assignments?.results || []);
    } catch (err) {
      console.error(err);
      setLoadError(err.message || 'Could not load timetable workspace data.');
    } finally {
      setLoading(false);
    }
  };

  const activeTerm = data.terms.find(t => t.is_active);

  useEffect(() => {
    if (!selectedTeacher || !activeTerm) {
      setTimetableRows([]);
      return;
    }
    const loadTimetable = async () => {
      setScheduleLoading(true);
      try {
        const response = await getTimetables({ term: activeTerm.id, teacher: selectedTeacher.id });
        setTimetableRows(response?.results || (Array.isArray(response) ? response : []));
      } catch (err) {
        setFeedback({ type: 'error', message: err.message || 'Could not load this teacher timetable.' });
      } finally {
        setScheduleLoading(false);
      }
    };
    loadTimetable();
  }, [selectedTeacher, activeTerm]);

  const handleApplyAssignments = async () => {
    if (!selectedTeacher || currentAssignments.length === 0) return;
    setSubmitting(true);
    try {
      // Perform bulk creation (sequential api calls for standard DRF)
      if (!activeTerm) {
         setFeedback({ type: 'error', message: "No active term found. Please activate a term first." });
         return;
      }

      const promises = currentAssignments.map(node => {
         return assignSubjectToTeacher({
            teacher: selectedTeacher.id,
            subject: node.subjectId,
            form: node.formId,
            term: activeTerm.id
         });
      });

      await Promise.all(promises);
      const assignments = await getSubjectAssignments();
      setSavedAssignments(assignments?.results || []);
      setFeedback({ type: 'success', message: `Successfully mapped ${currentAssignments.length} assignments to ${selectedTeacher.user_first_name}.` });
      setCurrentAssignments([]);
    } catch (err) {
      setFeedback({ type: 'error', message: "Mapping failed. Ensure subjects belong to the correct classes/departments." });
      console.error(err);
    } finally {
      setSubmitting(false);
      setTimeout(() => setFeedback(null), 5000);
    }
  };

  const removeAssignment = async (assignment) => {
    try {
      await deleteSubjectAssignment(assignment.id);
      setSavedAssignments(prev => prev.filter(item => item.id !== assignment.id));
      setFeedback({ type: 'success', message: 'Teacher assignment removed.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Could not remove teacher assignment.' });
    }
  };

  const addTimetableRow = () => {
    setTimetableRows(prev => [...prev, {
      localId: Date.now(),
      subject: '',
      form: '',
      day_of_week: 1,
      start_time: '08:00',
      end_time: '08:40',
      isNew: true,
    }]);
  };

  const updateTimetableRow = (id, field, value) => {
    setTimetableRows(prev => prev.map(row => (row.id === id || row.localId === id) ? { ...row, [field]: value } : row));
  };

  const removeTimetableRow = async (row) => {
    if (row.isNew) {
      setTimetableRows(prev => prev.filter(item => item.localId !== row.localId));
      return;
    }
    try {
      await deleteTimetable(row.id);
      setTimetableRows(prev => prev.filter(item => item.id !== row.id));
      setFeedback({ type: 'success', message: 'Timetable slot removed.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Could not remove timetable slot.' });
    }
  };

  const saveTimetable = async () => {
    if (!selectedTeacher || !activeTerm) return;
    const pendingRows = timetableRows.filter(row => row.isNew);
    if (pendingRows.some(row => !row.subject || !row.form || !row.start_time || !row.end_time)) {
      setFeedback({ type: 'error', message: 'Complete the subject, class, day, and time for every new slot.' });
      return;
    }
    setScheduleSubmitting(true);
    try {
      const created = await Promise.all(pendingRows.map(row => createTimetable({
        term: activeTerm.id,
        teacher: selectedTeacher.id,
        subject: Number(row.subject),
        form: Number(row.form),
        day_of_week: Number(row.day_of_week),
        start_time: row.start_time,
        end_time: row.end_time,
      })));
      setTimetableRows(prev => [...prev.filter(row => !row.isNew), ...created]);
      setFeedback({ type: 'success', message: `${created.length} timetable slot(s) saved.` });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Timetable save failed. Check for teacher or class conflicts.' });
    } finally {
      setScheduleSubmitting(false);
    }
  };

  const addAssignmentRow = () => {
    setCurrentAssignments([...currentAssignments, { id: Date.now(), subjectId: '', formId: '' }]);
  };

  const updateRow = (id, field, value) => {
    setCurrentAssignments(prev => prev.map(row => row.id === id ? { ...row, [field]: value } : row));
  };

  const removeRow = (id) => {
    setCurrentAssignments(prev => prev.filter(row => row.id !== id));
  };

  const teacherAssignments = savedAssignments.filter(assignment => (
    String(assignment.teacher) === String(selectedTeacher?.id)
    && String(assignment.term) === String(activeTerm?.id)
  ));

  const subjectName = (id) => data.subjects.find(subject => String(subject.id) === String(id))?.name || 'Select subject';
  const formName = (id) => data.forms.find(form => String(form.id) === String(id))?.name || 'Select class';
  const dayName = (value) => days.find(day => String(day.value) === String(value))?.label || value;

  if (loading) {
    return <div className="admin-container admin-section"><div className="empty-assignments-box">Loading timetable workspace...</div></div>;
  }

  if (loadError) {
    return (
      <div className="admin-container admin-section">
        <div className="empty-state-container">
          <AlertCircle className="u-w-8 u-h-8 u-text-red-400 u-mb-4" />
          <h2 className="u-text-xl u-font-bold u-text-white">Unable to load timetable workspace</h2>
          <p className="u-text-text-muted">{loadError}</p>
          <PremiumButton variant="primary" size="sm" onClick={fetchAll}>Retry</PremiumButton>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-container admin-section">
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Teacher <span className="u-text-gradient-imperial">Assignments</span></h1>
          <p className="admin-subtitle">Assign teachers to subjects and classes for the active term.</p>
        </div>
        <div className="admin-header-actions">
           {selectedTeacher && (
              <PremiumButton 
                variant="primary" 
                size="md" 
                onClick={handleApplyAssignments} 
                loading={submitting}
                disabled={currentAssignments.length === 0}
              >
                <Save className="u-w-4 u-h-4 u-mr-2" /> Save Assignments
              </PremiumButton>
           )}
        </div>
      </div>

      <div className="assignment-control-grid">
        {/* Left: Teacher Selection */}
        <div className="staff-selector-panel">
          <GlassCard className="u-p-0 u-overflow-hidden" hover={false}>
            <div className="panel-inner-header">
              <h3 className="section-title">
                <ShieldUser className="u-w-4 u-h-4 u-text-primary-accent" /> Select Teacher
              </h3>
            </div>
            <div className="staff-list-scrollable">
              {data.staff.map(t => (
                <div 
                  key={t.id} 
                  className={`staff-entry-item ${selectedTeacher?.id === t.id ? 'active' : ''}`}
                  onClick={() => setSelectedTeacher(t)}
                >
                  <div className="staff-avatar">{t.user_first_name?.[0]}</div>
                  <div className="staff-info">
                    <p className="staff-name">{t.user_first_name} {t.user_last_name}</p>
                    <p className="staff-meta">
                      {data.depts.find(d => d.id === t.department)?.name} • {t.specialization}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>

        {/* Right: Assignment Workspace */}
        <div className="assignment-workspace-panel">
          {selectedTeacher ? (
            <AnimatePresence mode="wait">
              <motion.div 
                key={selectedTeacher.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
              >
                <GlassCard className="u-p-8" hover={false}>
                  <div className="workspace-header">
                    <div className="workspace-header-info">
                       <div className="teacher-badge-large">{selectedTeacher.user_first_name?.[0]}</div>
                       <div>
                          <h2 className="u-text-xl u-font-bold u-text-white">Assignments for {selectedTeacher.user_first_name} {selectedTeacher.user_last_name}</h2>
                          <p className="u-text-sm u-text-text-muted">Set this teacher's subject and class assignments for the active term.</p>
                       </div>
                    </div>
                  </div>

                  <div className="bulk-assignment-table">
                     <div className="table-header-row">
                        <span>Subject</span>
                        <span>Form / Class</span>
                        <span className="u-text-right">Actions</span>
                     </div>
                     <div className="table-body">
                        {currentAssignments.length === 0 ? (
                           <div className="empty-assignments-box">
                              <Network className="u-w-8 u-h-8 u-text-white-10 u-mb-2" />
                              <p>No assignments added yet.</p>
                              <PremiumButton variant="glass" size="sm" onClick={addAssignmentRow} className="u-mt-4">
                                <Plus className="u-w-4 u-h-4 u-mr-2" /> Add Assignment
                              </PremiumButton>
                           </div>
                        ) : (
                           currentAssignments.map((row) => (
                             <div key={row.id} className="assignment-row-item">
                                <select 
                                  className="academics-input-premium u-m-0"
                                  value={row.subjectId}
                                  onChange={(e) => updateRow(row.id, 'subjectId', e.target.value)}
                                >
                                  <option value="">Select Subject</option>
                                  {data.subjects
                                    .filter(s => s.department === selectedTeacher.department)
                                    .map(s => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
                                </select>

                                <select 
                                  className="academics-input-premium u-m-0"
                                  value={row.formId}
                                  onChange={(e) => updateRow(row.id, 'formId', e.target.value)}
                                >
                                  <option value="">Select Class</option>
                                  {data.forms
                                    .filter(f => f.department === selectedTeacher.department)
                                    .map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                                </select>

                                <button 
                                  className="row-delete-btn"
                                  onClick={() => removeRow(row.id)}
                                >
                                  <Trash2 className="u-w-4 u-h-4" />
                                </button>
                             </div>
                           ))
                        )}
                        {currentAssignments.length > 0 && (
                           <button onClick={addAssignmentRow} className="add-row-trigger">
                             <Plus className="u-w-4 u-h-4 u-mr-2" /> Add Another Assignment
                           </button>
                        )}
                     </div>
                  </div>

                  {teacherAssignments.length > 0 && (
                    <div className="saved-assignment-list">
                      <h3>Current subject assignments</h3>
                      {teacherAssignments.map(assignment => (
                        <div key={assignment.id} className="saved-assignment-row">
                          <span>{assignment.subject_name} · {assignment.form_name}</span>
                          <button className="row-delete-btn" type="button" onClick={() => removeAssignment(assignment)} aria-label="Unassign subject"><Trash2 className="u-w-4 u-h-4" /></button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="timetable-editor">
                    <div className="timetable-editor-header">
                      <div>
                        <h3><CalendarClock className="u-w-4 u-h-4 u-text-primary-accent" /> Weekly timetable</h3>
                        <p>Add the days and times for this teacher's active-term assignments.</p>
                      </div>
                      <div className="timetable-editor-actions">
                        <PremiumButton variant="glass" size="sm" onClick={addTimetableRow}>
                          <Plus className="u-w-4 u-h-4 u-mr-2" /> Add time slot
                        </PremiumButton>
                        <PremiumButton variant="primary" size="sm" onClick={saveTimetable} loading={scheduleSubmitting} disabled={!timetableRows.some(row => row.isNew)}>
                          <Save className="u-w-4 u-h-4 u-mr-2" /> Save timetable
                        </PremiumButton>
                      </div>
                    </div>

                    {scheduleLoading ? (
                      <div className="empty-assignments-box">Loading timetable...</div>
                    ) : (
                      <div className="timetable-slot-list">
                        {timetableRows.length === 0 && (
                          <div className="empty-assignments-box">
                            <CalendarClock className="u-w-8 u-h-8 u-text-white-10 u-mb-2" />
                            <p>No time slots have been scheduled for this teacher.</p>
                          </div>
                        )}
                        {timetableRows.map(row => (
                          <div key={row.id || row.localId} className="timetable-slot-row">
                            <select className="academics-input-premium u-m-0" value={row.subject || ''} onChange={e => updateTimetableRow(row.id || row.localId, 'subject', e.target.value)} disabled={!row.isNew}>
                              <option value="">Subject</option>
                              {data.subjects.filter(subject => subject.department === selectedTeacher.department).map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
                            </select>
                            <select className="academics-input-premium u-m-0" value={row.form || ''} onChange={e => updateTimetableRow(row.id || row.localId, 'form', e.target.value)} disabled={!row.isNew}>
                              <option value="">Class</option>
                              {data.forms.filter(form => form.department === selectedTeacher.department).map(form => <option key={form.id} value={form.id}>{form.name}</option>)}
                            </select>
                            <select className="academics-input-premium u-m-0" value={row.day_of_week || 1} onChange={e => updateTimetableRow(row.id || row.localId, 'day_of_week', e.target.value)} disabled={!row.isNew}>
                              {days.map(day => <option key={day.value} value={day.value}>{day.label}</option>)}
                            </select>
                            <input className="academics-input-premium u-m-0" type="time" value={row.start_time || ''} onChange={e => updateTimetableRow(row.id || row.localId, 'start_time', e.target.value)} disabled={!row.isNew} />
                            <input className="academics-input-premium u-m-0" type="time" value={row.end_time || ''} onChange={e => updateTimetableRow(row.id || row.localId, 'end_time', e.target.value)} disabled={!row.isNew} />
                            <div className="timetable-slot-summary">{row.isNew ? 'New slot' : `${dayName(row.day_of_week)} · ${subjectName(row.subject)} · ${formName(row.form)}`}</div>
                            <button className="row-delete-btn" type="button" onClick={() => removeTimetableRow(row)} aria-label="Remove timetable slot"><Trash2 className="u-w-4 u-h-4" /></button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {feedback && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`feedback-alert u-mt-6 ${feedback.type}`}
                    >
                      {feedback.type === 'success' ? <CheckCircle2 className="u-w-5 u-h-5" /> : <AlertCircle className="u-w-5 u-h-5" />}
                      <p>{feedback.message}</p>
                    </motion.div>
                  )}
                </GlassCard>
              </motion.div>
            </AnimatePresence>
          ) : (
            <GlassCard className="empty-state-container" hover={false}>
               <div className="empty-state-icon-box">
                  <Plus className="u-w-8 u-h-8 u-text-white-20" />
               </div>
               <h3 className="u-text-xl u-font-bold u-text-white u-mb-2">Start Teacher Assignment</h3>
               <p className="u-text-text-muted u-max-w-sm">Select a teacher from the list on the left to begin assigning subjects and classes.</p>
            </GlassCard>
          )}
        </div>
      </div>
    </div>
  );
};

export default AssignmentManager;

