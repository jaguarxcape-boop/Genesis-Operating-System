import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Users, BookOpen, GraduationCap, 
  Plus, Save, List, Filter, 
  Trash2, CheckCircle2, AlertCircle,
  Network, ShieldUser
} from 'lucide-react';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import { getStaff } from '../../api/admin/people';
import { getDepartments, getForms, getSubjects, getTerms } from '../../api/admin/academics';
import { apiPost, apiGet } from '../../api/auth/client';
import './AdminCommon.css';
import './AssignmentManager.css';

const AssignmentManager = () => {
  const [activeTab, setActiveTab] = useState('subjects');
  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [data, setData] = useState({ staff: [], depts: [], forms: [], subjects: [], terms: [] });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Assignment Logic State
  const [currentAssignments, setCurrentAssignments] = useState([]);

  useEffect(() => {
    fetchAll();
  }, []);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [s, d, f, sub, t] = await Promise.all([
        getStaff(), getDepartments(), getForms(), getSubjects(), getTerms()
      ]);
      setData({
        staff: s?.results || [],
        depts: d?.results || [],
        forms: f?.results || [],
        subjects: sub?.results || [],
        terms: t?.results || []
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleApplyAssignments = async () => {
    if (!selectedTeacher || currentAssignments.length === 0) return;
    setSubmitting(true);
    try {
      // Perform bulk creation (sequential api calls for standard DRF)
      const activeTerm = data.terms.find(t => t.is_active);
      if (!activeTerm) {
         setFeedback({ type: 'error', message: "No active term found. Please activate a term first." });
         return;
      }

      const promises = currentAssignments.map(node => {
         return apiPost('/staff/subject-assignments/', {
            teacher: selectedTeacher.id,
            subject: node.subjectId,
            form: node.formId,
            term: activeTerm.id
         });
      });

      await Promise.all(promises);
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

  const addAssignmentRow = () => {
    setCurrentAssignments([...currentAssignments, { id: Date.now(), subjectId: '', formId: '' }]);
  };

  const updateRow = (id, field, value) => {
    setCurrentAssignments(prev => prev.map(row => row.id === id ? { ...row, [field]: value } : row));
  };

  const removeRow = (id) => {
    setCurrentAssignments(prev => prev.filter(row => row.id !== id));
  };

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
                           currentAssignments.map((row, idx) => (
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
