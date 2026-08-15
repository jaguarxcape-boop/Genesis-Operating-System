import React, { useState, useEffect } from 'react';
import {
  getYears,
  getTerms,
  getForms,
  getSubjects,
  getGrades,
  updateGrade,
  getRemarks,
  updateRemark,
  getPromotionsList,
  updatePromotionDecision,
  bulkRecalculateGrades,
  bulkFinalizeGrades
} from '../../api/admin/academics';
import {
  FileText,
  BookOpen,
  Users,
  Save,
  Edit2,
  AlertCircle,
  Calendar,
  Loader2,
  X,
  TrendingUp,
  CheckCircle,
  BarChart3,
  Award,
  Activity
} from 'lucide-react';
import './AcademicCrudHub.css';
import IncompleteGradesMonitor from './components/IncompleteGradesMonitor';
import MobileIncompleteGradesMonitor from '../Mobile/Admin/Academics/MobileIncompleteGradesMonitor';
import { useMediaQuery } from '../../hooks/useMediaQuery';

export default function AcademicCrudHub() {
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(false);
  const isMobile = useMediaQuery('(max-width: 768px)');
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [recalculating, setRecalculating] = useState(false);
  const [verifying, setVerifying] = useState(false);

  // Dropdown lists
  const [years, setYears] = useState([]);
  const [terms, setTerms] = useState([]);
  const [forms, setForms] = useState([]);
  const [subjects, setSubjects] = useState([]);

  // Active filters
  const [selectedYear, setSelectedYear] = useState('');
  const [selectedTerm, setSelectedTerm] = useState('');
  const [selectedForm, setSelectedForm] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');

  // Table Data
  const [records, setRecords] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editFields, setEditFields] = useState({});

  // Fetch initial filters
  useEffect(() => {
    const loadFilters = async () => {
      try {
        const [yearsData, termsData, formsData] = await Promise.all([
          getYears({ include_all: 'true' }),
          getTerms({ include_all: 'true' }),
          getForms()
        ]);

        const yList = yearsData?.results || (Array.isArray(yearsData) ? yearsData : []);
        const tList = termsData?.results || (Array.isArray(termsData) ? termsData : []);
        const fList = formsData?.results || (Array.isArray(formsData) ? formsData : []);
        setYears(yList);
        setTerms(tList);
        setForms(fList);

        // Pre-select active or first year/term
        const activeYr = yList.find(y => y.is_active) || yList[0];
        if (activeYr) {
          setSelectedYear(activeYr.id);
          const activeT = tList.find(t => t.year === activeYr.id && t.is_active) || tList.find(t => t.year === activeYr.id);
          if (activeT) setSelectedTerm(activeT.id);
        }
        if (fList && fList.length > 0) setSelectedForm(fList[0].id);
      } catch (err) {
        setError(err.data || err.message || 'Failed to load filter metadata.');
      }
    };
    loadFilters();
  }, []);

  // Update subjects list when selectedForm changes
  useEffect(() => {
    if (!selectedForm) {
      setSubjects([]);
      setSelectedSubject('');
      return;
    }
    const loadSubjectsForForm = async () => {
      try {
        const subjectsData = await getSubjects({ form: selectedForm });
        const sList = subjectsData?.results || (Array.isArray(subjectsData) ? subjectsData : []);
        setSubjects(sList);
        // Pre-select first subject if list changes
        if (sList && sList.length > 0) {
          setSelectedSubject(sList[0].id);
        } else {
          setSelectedSubject('');
        }
      } catch (err) {
        console.error('Failed to load subjects for form:', err);
      }
    };
    loadSubjectsForForm();
  }, [selectedForm]);



  // Auto-fetch data on filter change
  useEffect(() => {
    if (!selectedYear || !selectedForm) return;
    if (activeTab === 'grades' && !selectedSubject) return;
    if ((activeTab === 'grades' || activeTab === 'remarks') && !selectedTerm) return;

    const fetchData = async () => {
      setLoading(true);
      setError('');
      setEditingId(null);
      try {
        let res = [];
        if (activeTab === 'grades') {
          res = await getGrades({
            term: selectedTerm,
            subject: selectedSubject,
            form: selectedForm
          });
        } else if (activeTab === 'remarks') {
          res = await getRemarks({
            term: selectedTerm,
            form: selectedForm
          });
        } else if (activeTab === 'promotions') {
          res = await getPromotionsList({
            year: selectedYear,
            form: selectedForm
          });
        }
        setRecords(Array.isArray(res) ? res : res.results || []);
      } catch (err) {
        setError(err.data || err.message || 'Failed to fetch records.');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [activeTab, selectedYear, selectedTerm, selectedForm, selectedSubject]);

  // Handle Edit Action
  const handleEditClick = (record) => {
    setEditingId(record.id);
    setEditFields({ ...record });
  };

  // Handle Save Action
  const handleSaveClick = async (id) => {
    setSavingId(id);
    setError('');
    setSuccess('');
    try {
      if (activeTab === 'grades') {
        const payload = {
          test_1: editFields.test_1 || 0.0,
          test_2: editFields.test_2 || 0.0,
          group_work: editFields.group_work || 0.0,
          project_work: editFields.project_work || 0.0,
          exam_score: editFields.exam_score || 0.0,
          entry_status: editFields.entry_status || 'COMPLETE'
        };
        const updated = await updateGrade(id, payload);
        setRecords(prev => prev.map(r => r.id === id ? updated : r));
        setSuccess('Grade results updated.');
      } else if (activeTab === 'remarks') {
        const payload = {
          attendance_present: editFields.attendance_present || 0,
          attendance_total: editFields.attendance_total || 0,
          conduct: editFields.conduct || '',
          interest: editFields.interest || '',
          conduct_remark: editFields.conduct_remark || '',
          status: editFields.status || 'COMPLETE'
        };
        const updated = await updateRemark(id, payload);
        setRecords(prev => prev.map(r => r.id === id ? updated : r));
        setSuccess('Teacher character remarks saved.');
      } else if (activeTab === 'promotions') {
        const payload = {
          decision: editFields.decision,
          to_form: editFields.to_form || null,
          remarks: editFields.remarks || ''
        };
        const updated = await updatePromotionDecision(id, payload);
        // Refresh local list
        setRecords(prev => prev.map(r => r.id === id ? {
          ...r,
          decision: updated.decision,
          to_form: updated.to_form,
          to_form_name: updated.to_form_name,
          remarks: updated.remarks
        } : r));
        setSuccess('Promotion decision override saved.');
      }
      setEditingId(null);
    } catch (err) {
      setError(err.data || err.message || 'Failed to save update.');
    } finally {
      setSavingId(null);
    }
  };

  const handleFieldChange = (field, value) => {
    setEditFields(prev => ({ ...prev, [field]: value }));
  };

  const handleBulkRecalculate = async () => {
    if (!selectedTerm || !selectedSubject || !selectedForm) return;
    setRecalculating(true);
    setError('');
    setSuccess('');
    try {
      const res = await bulkRecalculateGrades({
        term: selectedTerm,
        subject: selectedSubject,
        form: selectedForm
      });
      setRecords(res.results || []);
      setSuccess(res.detail || 'Grades recalculated successfully.');
    } catch (err) {
      setError(err.data || err.message || 'Failed to recalculate grades.');
    } finally {
      setRecalculating(false);
    }
  };

  const handleBulkVerify = async () => {
    if (!selectedTerm || !selectedSubject || !selectedForm) return;
    setVerifying(true);
    setError('');
    setSuccess('');
    try {
      const res = await bulkFinalizeGrades({
        term: selectedTerm,
        subject: selectedSubject,
        form: selectedForm
      });
      
      // Update local records to show COMPLETE -> FINALIZED
      setRecords(prev => prev.map(r => 
        r.entry_status === 'COMPLETE' ? { ...r, entry_status: 'FINALIZED' } : r
      ));
      
      setSuccess(res.message || 'Grades marked as verified successfully.');
    } catch (err) {
      setError(err.data?.error || err.message || 'Failed to verify grades.');
    } finally {
      setVerifying(false);
    }
  };

  const getMetrics = () => {
    if (!records || records.length === 0) return null;

    if (activeTab === 'grades') {
      const validGrades = records.filter(r => r.total_score !== undefined && r.total_score !== null);
      const totalCount = validGrades.length;
      if (totalCount === 0) return null;

      const sum = validGrades.reduce((acc, r) => acc + parseFloat(r.total_score || 0), 0);
      const avg = (sum / totalCount).toFixed(1);

      const passes = validGrades.filter(r => r.grade_letter && !r.grade_letter.startsWith('F')).length;
      const passRate = ((passes / totalCount) * 100).toFixed(0);

      const completed = records.filter(r => r.entry_status === 'COMPLETE').length;
      const completionRate = ((completed / records.length) * 100).toFixed(0);

      return {
        avgScore: `${avg}%`,
        passRate: `${passRate}%`,
        completion: `${completionRate}%`,
        count: records.length
      };
    } else if (activeTab === 'remarks') {
      const completed = records.filter(r => r.status === 'COMPLETE').length;
      const completionRate = ((completed / records.length) * 100).toFixed(0);

      const validAttendance = records.filter(r => r.attendance_total > 0);
      const avgAttendance = validAttendance.length > 0
        ? ((validAttendance.reduce((acc, r) => acc + (r.attendance_present / r.attendance_total), 0) / validAttendance.length) * 100).toFixed(0)
        : null;

      return {
        completion: `${completionRate}%`,
        avgAttendance: avgAttendance ? `${avgAttendance}%` : 'N/A',
        count: records.length
      };
    } else if (activeTab === 'promotions') {
      const completed = records.filter(r => r.is_applied).length;
      const completionRate = ((completed / records.length) * 100).toFixed(0);

      const promoted = records.filter(r => r.decision === 'PROMOTE').length;
      const promotionRate = ((promoted / records.length) * 100).toFixed(0);

      return {
        completion: `${completionRate}%`,
        promotedRate: `${promotionRate}%`,
        count: records.length
      };
    }
    return null;
  };

  const contextLine = {
    year: years.find(y => y.id === selectedYear)?.year || '',
    term: terms.find(t => t.id === selectedTerm)?.term?.replace('_', ' ') || '',
    form: forms.find(f => f.id === selectedForm)?.name || '',
    subject: subjects.find(s => s.id === selectedSubject)?.name || ''
  };

  const metrics = getMetrics();

  const getNeedsAttention = () => {
    if (!records || records.length === 0) return null;
    let issues = 0;
    
    if (activeTab === 'grades') {
      issues = records.filter(r => 
        r.entry_status !== 'COMPLETE' || 
        r.exam_score === null || 
        r.exam_score === undefined
      ).length;
    } else if (activeTab === 'remarks') {
      issues = records.filter(r => 
        r.status !== 'COMPLETE' || 
        !r.attendance_total
      ).length;
    } else if (activeTab === 'promotions') {
      issues = records.filter(r => !r.is_applied).length;
    }

    return issues;
  };

  const handleConfirmRecalculate = () => {
    if (window.confirm("Recalculate Results?\n\nThis will recalculate totals and grades for the selected class and subject using the current grading rules.")) {
      handleBulkRecalculate();
    }
  };

  const handleConfirmVerify = () => {
    if (window.confirm("Verify Results?\n\nThis will mark all graded records for this class and subject as FINALIZED. This action signifies headmaster approval.")) {
      handleBulkVerify();
    }
  };

  const issuesCount = getNeedsAttention();

  return (
    <div className="academic-crud-container">
      {/* 1. COMPACT CONTEXT HEADER */}
      <div className="headmaster-context-header">
        <div className="hm-title-section">
          <h2>Academic Records</h2>
          <p className="hm-subtitle">Review, correct, and finalize student academic results.</p>
        </div>
        
        {activeTab !== 'overview' && (
          <div className="hm-filters-bar">
          <div className="hm-filter-item">
            <span className="hm-filter-label">Year</span>
            <span className="hm-filter-val">{contextLine.year || '—'}</span>
          </div>
          <div className="hm-filter-item">
            <span className="hm-filter-label">Term</span>
            <span className="hm-filter-val">{contextLine.term || '—'}</span>
          </div>
          <div className="hm-filter-group">
            <select
              className="hm-select"
              value={selectedForm}
              onChange={(e) => setSelectedForm(e.target.value)}
            >
              <option value="">Select Class...</option>
              {forms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
          {activeTab === 'grades' && (
            <div className="hm-filter-group">
              <select
                className="hm-select"
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
              >
                <option value="">Select Subject...</option>
                {subjects.map(s => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
              </select>
            </div>
          )}
        </div>
        )}
      </div>

      {activeTab === 'overview' && (
        <div className="hm-content-area" style={{ padding: isMobile ? '0' : '0 2rem 2rem 2rem' }}>
          {isMobile ? <MobileIncompleteGradesMonitor /> : <IncompleteGradesMonitor />}
        </div>
      )}

      {/* 2. TABS & METRICS */}
      <div className="hm-workflow-bar">
        <div className="academic-crud-tabs">
          <button className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`} onClick={() => setActiveTab('overview')}>
            <Activity size={16} /> Overview
          </button>
          <button className={`tab-btn ${activeTab === 'grades' ? 'active' : ''}`} onClick={() => setActiveTab('grades')}>
            <BookOpen size={16} /> Grades
          </button>
          <button className={`tab-btn ${activeTab === 'remarks' ? 'active' : ''}`} onClick={() => setActiveTab('remarks')}>
            <Users size={16} /> Teacher Remarks
          </button>
          <button className={`tab-btn ${activeTab === 'promotions' ? 'active' : ''}`} onClick={() => setActiveTab('promotions')}>
            <TrendingUp size={16} /> Promotions
          </button>
        </div>

        {metrics && !loading && (
          <div className="hm-metrics-compact">
            {activeTab === 'grades' && (
              <>
                <div className="hm-metric"><span>Avg:</span> <strong>{metrics.avgScore}</strong></div>
                <div className="hm-metric"><span>Pass:</span> <strong>{metrics.passRate}</strong></div>
                <div className="hm-metric"><span>Complete:</span> <strong>{metrics.completion}</strong></div>
                <div className="hm-metric"><span>Students:</span> <strong>{metrics.count}</strong></div>
              </>
            )}
            {activeTab === 'grades' && selectedYear && selectedTerm && selectedForm && selectedSubject && (
              <div className="hm-actions-wrapper">
                <button className="hm-action-btn primary-outline" onClick={handleConfirmRecalculate} disabled={loading || recalculating || verifying}>
                  {recalculating ? <Loader2 className="u-animate-spin" size={14} /> : <TrendingUp size={14} />}
                  <span>Recalculate Results</span>
                </button>
                <button className="hm-action-btn primary-solid" onClick={handleConfirmVerify} disabled={loading || recalculating || verifying || issuesCount > 0}>
                  {verifying ? <Loader2 className="u-animate-spin" size={14} /> : <CheckCircle size={14} />}
                  <span>Mark Results Verified</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. NEEDS ATTENTION BANNER */}
      {!loading && records.length > 0 && (
        <div className={`hm-attention-banner ${issuesCount > 0 ? 'has-issues' : 'all-good'}`}>
          {issuesCount > 0 ? (
            <>
              <AlertCircle size={18} />
              <span><strong>{issuesCount} {activeTab === 'grades' ? 'student grade' : activeTab === 'remarks' ? 'teacher remark' : activeTab === 'promotions' ? 'promotion decision' : 'record'}{issuesCount !== 1 ? 's' : ''} {selectedForm ? `in ${forms.find(f => String(f.id) === String(selectedForm))?.name || 'this class'}` : ''}{selectedSubject ? ` for ${subjects.find(s => String(s.id) === String(selectedSubject))?.name || 'this subject'} ` : ' '}need{issuesCount === 1 ? 's' : ''} attention.</strong> Please review missing or incomplete entries.</span>
            </>
          ) : (
            <>
              <CheckCircle size={18} />
              <span>All student records are complete and verified.</span>
            </>
          )}
        </div>
      )}

      {/* Alerts */}
      <div className="academic-alert-container">
        {error && (
          <div className="error-alert">
            <AlertCircle size={16} />
            <span>{typeof error === 'string' ? error : error.message || 'Error saving changes.'}</span>
            <button onClick={() => setError('')} className="close-alert"><X size={14} /></button>
          </div>
        )}
        {success && (
          <div className="success-alert">
            <CheckCircle size={16} />
            <span>{success}</span>
            <button onClick={() => setSuccess('')} className="close-alert"><X size={14} /></button>
          </div>
        )}
      </div>

      {/* 4. MAIN DATA TABLE */}
      {activeTab !== 'overview' && (
      <div className="academic-records-card">
        {loading ? (
          <div className="loading-state">
            <Loader2 className="u-animate-spin" size={32} />
            <p>Fetching institutional academic records...</p>
          </div>
        ) : records.length === 0 ? (
          <div className="empty-state">
            <AlertCircle size={32} />
            <p>No records found matching the active filter selections.</p>
          </div>
        ) : (
          <div className="table-responsive-wrapper hm-table-wrapper">
            {activeTab === 'grades' && (
              <table className="crud-table hm-table">
                <thead>
                  <tr>
                    <th>Student Name</th>
                    <th>Test 1</th>
                    <th>Test 2</th>
                    <th>Group Work</th>
                    <th>Project Work</th>
                    <th>Exam Score</th>
                    <th>Total</th>
                    <th>Grade</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map(r => {
                    const isEditing = editingId === r.id;
                    const needsAttention = r.entry_status !== 'COMPLETE' || r.exam_score === null;
                    return (
                      <tr key={r.id} className={needsAttention && !isEditing ? 'row-attention' : ''}>
                        <td className="u-font-bold">{r.student_name}</td>
                        <td>{isEditing ? <input type="number" step="0.1" className="hm-input" value={editFields.test_1 || 0} onChange={(e) => handleFieldChange('test_1', parseFloat(e.target.value))} /> : r.test_1}</td>
                        <td>{isEditing ? <input type="number" step="0.1" className="hm-input" value={editFields.test_2 || 0} onChange={(e) => handleFieldChange('test_2', parseFloat(e.target.value))} /> : r.test_2}</td>
                        <td>{isEditing ? <input type="number" step="0.1" className="hm-input" value={editFields.group_work || 0} onChange={(e) => handleFieldChange('group_work', parseFloat(e.target.value))} /> : r.group_work}</td>
                        <td>{isEditing ? <input type="number" step="0.1" className="hm-input" value={editFields.project_work || 0} onChange={(e) => handleFieldChange('project_work', parseFloat(e.target.value))} /> : r.project_work}</td>
                        <td>{isEditing ? <input type="number" step="0.1" className="hm-input" value={editFields.exam_score || 0} onChange={(e) => handleFieldChange('exam_score', parseFloat(e.target.value))} /> : r.exam_score}</td>
                        <td className="u-font-bold">{r.total_score}</td>
                        <td><span className={`grade-badge ${r.grade_letter?.startsWith('F') ? 'fail' : 'pass'}`}>{r.grade_letter || '—'}</span></td>
                        <td>
                          {isEditing ? (
                            <select className="hm-input" value={editFields.entry_status} onChange={(e) => handleFieldChange('entry_status', e.target.value)}>
                              <option value="DRAFT">DRAFT</option>
                              <option value="COMPLETE">COMPLETE</option>
                            </select>
                          ) : (
                            <span className={`status-badge-inline ${r.entry_status?.toLowerCase()}`}>{r.entry_status}</span>
                          )}
                        </td>
                        <td className="hm-actions-col">
                          {isEditing ? (
                            <div className="hm-action-group">
                              <button className="hm-btn-icon save" disabled={savingId === r.id} onClick={() => handleSaveClick(r.id)}>
                                {savingId === r.id ? <Loader2 className="u-animate-spin" size={14} /> : <Save size={14} />}
                              </button>
                              <button className="hm-btn-icon cancel" onClick={() => setEditingId(null)}><X size={14} /></button>
                            </div>
                          ) : (
                            <button className="hm-btn-link" onClick={() => handleEditClick(r)}>Edit Record</button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {activeTab === 'remarks' && (
              <table className="crud-table hm-table">
                <thead>
                  <tr>
                    <th>Student Name</th>
                    <th>Attendance</th>
                    <th>Conduct</th>
                    <th>Interest</th>
                    <th>Teacher Remarks</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map(r => {
                    const isEditing = editingId === r.id;
                    const needsAttention = r.status !== 'COMPLETE' || !r.attendance_total;
                    return (
                      <tr key={r.id} className={needsAttention && !isEditing ? 'row-attention' : ''}>
                        <td className="u-font-bold">{r.student_name}</td>
                        <td>
                          {isEditing ? (
                            <div className="attendance-edit-box">
                              <input type="number" className="hm-input tiny" value={editFields.attendance_present || 0} onChange={(e) => handleFieldChange('attendance_present', parseInt(e.target.value))} />
                              <span>/</span>
                              <input type="number" className="hm-input tiny" value={editFields.attendance_total || 0} onChange={(e) => handleFieldChange('attendance_total', parseInt(e.target.value))} />
                            </div>
                          ) : (`${r.attendance_present} / ${r.attendance_total}`)}
                        </td>
                        <td>{isEditing ? <input type="text" className="hm-input" value={editFields.conduct || ''} onChange={(e) => handleFieldChange('conduct', e.target.value)} /> : r.conduct || '—'}</td>
                        <td>{isEditing ? <input type="text" className="hm-input" value={editFields.interest || ''} onChange={(e) => handleFieldChange('interest', e.target.value)} /> : r.interest || '—'}</td>
                        <td className="remarks-column">
                          {isEditing ? (
                            <textarea className="hm-input hm-textarea" value={editFields.conduct_remark || ''} onChange={(e) => handleFieldChange('conduct_remark', e.target.value)} />
                          ) : (<span className="remark-preview">{r.conduct_remark || 'No remark logged.'}</span>)}
                        </td>
                        <td>
                          {isEditing ? (
                            <select className="hm-input" value={editFields.status} onChange={(e) => handleFieldChange('status', e.target.value)}>
                              <option value="DRAFT">DRAFT</option>
                              <option value="COMPLETE">COMPLETE</option>
                            </select>
                          ) : (<span className={`status-badge-inline ${r.status?.toLowerCase()}`}>{r.status}</span>)}
                        </td>
                        <td className="hm-actions-col">
                          {isEditing ? (
                            <div className="hm-action-group">
                              <button className="hm-btn-icon save" disabled={savingId === r.id} onClick={() => handleSaveClick(r.id)}>
                                {savingId === r.id ? <Loader2 className="u-animate-spin" size={14} /> : <Save size={14} />}
                              </button>
                              <button className="hm-btn-icon cancel" onClick={() => setEditingId(null)}><X size={14} /></button>
                            </div>
                          ) : (
                            <button className="hm-btn-link" onClick={() => handleEditClick(r)}>Edit Record</button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {activeTab === 'promotions' && (
              <table className="crud-table hm-table">
                <thead>
                  <tr>
                    <th>Student Name</th>
                    <th>Adm. No</th>
                    <th>Current Form</th>
                    <th>Outcome Decision</th>
                    <th>Target Form</th>
                    <th>Override Remarks</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map(r => {
                    const isEditing = editingId === r.id;
                    const needsAttention = !r.is_applied;
                    return (
                      <tr key={r.id} className={needsAttention && !isEditing ? 'row-attention' : ''}>
                        <td className="u-font-bold">{r.student_name}</td>
                        <td><code>{r.admission_number || r.student}</code></td>
                        <td>{r.from_form_name || r.from_form}</td>
                        <td>
                          {isEditing ? (
                            <select className="hm-input" value={editFields.decision} onChange={(e) => handleFieldChange('decision', e.target.value)}>
                              <option value="PROMOTE">Promote</option>
                              <option value="REPEAT">Repeat</option>
                              <option value="COMPLETE">Complete</option>
                              <option value="WITHDRAW">Withdraw</option>
                              <option value="TRANSFER_OUT">Transfer Out</option>
                              <option value="HELD_FOR_CONDUCT">Held for Conduct</option>
                            </select>
                          ) : (<span className={`decision-badge ${r.decision?.toLowerCase().replace(/_/g, '-')}`}>{r.decision}</span>)}
                        </td>
                        <td>
                          {isEditing ? (
                            <select className="hm-input" value={editFields.to_form || ''} onChange={(e) => handleFieldChange('to_form', e.target.value ? parseInt(e.target.value) : null)}>
                              <option value="">Graduating / None</option>
                              {forms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                            </select>
                          ) : (r.to_form_name || 'Graduating / Out')}
                        </td>
                        <td>
                          {isEditing ? (
                            <input type="text" className="hm-input" value={editFields.remarks || ''} onChange={(e) => handleFieldChange('remarks', e.target.value)} />
                          ) : (r.remarks || '—')}
                        </td>
                        <td>
                          <span className={`status-badge-inline ${r.is_applied ? 'complete' : 'draft'}`}>
                            {r.is_applied ? 'APPLIED' : 'PENDING'}
                          </span>
                        </td>
                        <td className="hm-actions-col">
                          {isEditing ? (
                            <div className="hm-action-group">
                              <button className="hm-btn-icon save" disabled={savingId === r.id} onClick={() => handleSaveClick(r.id)}>
                                {savingId === r.id ? <Loader2 className="u-animate-spin" size={14} /> : <Save size={14} />}
                              </button>
                              <button className="hm-btn-icon cancel" onClick={() => setEditingId(null)}><X size={14} /></button>
                            </div>
                          ) : (
                            <button className="hm-btn-link" onClick={() => handleEditClick(r)}>Edit Record</button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
      )}
    </div>
  );
}
