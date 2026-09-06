import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Calendar, 
  Plus, 
  Upload, 
  FileSpreadsheet, 
  Trash2, 
  Edit2, 
  CheckCircle2, 
  AlertCircle,
  AlertTriangle,
  Loader2,
  Users,
  Clock,
  Book,
  Download,
  Eye,
  Settings2,
  RefreshCcw,
  Search,
  Check,
  X,
  FileText,
  ArrowLeft,
  Award,
  Layers,
  Filter,
  BookOpen
} from 'lucide-react';
import examApi from '../../api/admin/exams';
import { getSubjects, getForms } from '../../api/admin/academics';
import PremiumButton from '../../components/Common/PremiumButton';
import PremiumModal from '../../components/Common/PremiumModal';
import { useAuthStore } from '../../store/authStore';

export default function MockSessions({ readOnly = false }) {
  const [sessions, setSessions] = useState([]);
  const [systems, setSystems] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const { temporalDetails, hasSubscriptionFeature } = useAuthStore();
  
  const [premiumUpsellModalOpen, setPremiumUpsellModalOpen] = useState(false);
  const [upsellFeature, setUpsellFeature] = useState('mock_exam_excel');

  const [formData, setFormData] = useState({
    id: null,
    name: '',
    grading_system: '',
    target_form_ids: [],
    date_conducted: new Date().toISOString().split('T')[0],
    description: ''
  });

  const [importSession, setImportSession] = useState(null);
  const [selectedSubject, setSelectedSubject] = useState('all');
  const [selectedForm, setSelectedForm] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [importResults, setImportResults] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewErrors, setPreviewErrors] = useState([]);
  const [previewTab, setPreviewTab] = useState('ready'); // 'all', 'ready', 'errors'
  const [previewSearch, setPreviewSearch] = useState('');
  const [selectedRowIndices, setSelectedRowIndices] = useState(() => new Set());
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [classFilter, setClassFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [sessRes, sysRes, subRes, formRes] = await Promise.all([
        examApi.getMockExams(),
        examApi.getGradingSystems(),
        getSubjects(),
        getForms()
      ]);
      setSessions(Array.isArray(sessRes) ? sessRes : (sessRes.results || []));
      setSystems(Array.isArray(sysRes) ? sysRes : (sysRes.results || []));
      setSubjects(Array.isArray(subRes) ? subRes : (subRes.results || []));
      setForms(Array.isArray(formRes) ? formRes : (formRes.results || []));
    } catch (err) {
      setError('Failed to load mock data.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...formData,
        academic_year: temporalDetails?.year_id
      };
      
      if (formData.id) {
        // Prepare target_form for single update
        payload.target_form = formData.target_form_ids[0];
        await examApi.updateMockExam(formData.id, payload);
        setSuccess('Session updated successfully!');
      } else {
        await examApi.createMockExam(payload);
        setSuccess('New mock session(s) created!');
      }
      
      setFormData({ id: null, name: '', grading_system: '', target_form_ids: [], date_conducted: new Date().toISOString().split('T')[0], description: '' });
      setIsCreateModalOpen(false);
      loadData();
    } catch (err) {
      setError(err.data?.errors?.join(', ') || 'Failed to save session. Ensure all fields are valid.');
    } finally {
      setSaving(false);
    }
  };

  const [activeSubTab, setActiveSubTab] = useState(readOnly ? 'manage' : 'upload'); // 'upload' or 'manage'
  const [importedSubjects, setImportedSubjects] = useState([]);

  useEffect(() => {
    if (importSession) {
      loadImportedSubjects();
    }
  }, [importSession]);

  const loadImportedSubjects = async () => {
    if (!importSession) return;
    try {
      const res = await examApi.getImportedSubjects(importSession.id);
      setImportedSubjects(res);
    } catch (err) {
      console.error("Failed to load imported subjects");
    }
  };

  const handleImport = async (e) => {
    e.preventDefault();
    if (!selectedFile || !importSession) return;

    setUploading(true);
    setError(null);
    setImportResults(null);
    try {
      const res = await examApi.importMockResults(
        importSession.id, 
        selectedFile, 
        selectedSubject === 'all' ? null : selectedSubject
      );
      setImportResults(res);
      setPreviewData(null); // Clear preview after successful save
      setSuccess(`Import Complete: ${res.created} results created.`);
      setSelectedFile(null);
      loadImportedSubjects();
    } catch (err) {
      setError(err.message || 'Excel import failed. Check file format.');
    } finally {
      setUploading(false);
    }
  };

  const runPreviewVerification = async (fileToVerify) => {
    const targetFile = fileToVerify || selectedFile;
    if (!targetFile || !importSession) return;
    setPreviewing(true);
    setError(null);
    setPreviewErrors([]);
    try {
      const res = await examApi.importMockResults(
        importSession.id, 
        targetFile, 
        selectedSubject === 'all' ? null : selectedSubject,
        true // dryRun
      );
      const readyList = res.preview || [];
      const errorList = res.errors || [];
      setPreviewData(readyList);
      setPreviewErrors(errorList);
      setSelectedRowIndices(new Set(readyList.map((_, i) => i)));
      setPreviewTab(readyList.length > 0 ? 'ready' : 'errors');
    } catch (err) {
      setError(err.data?.detail || err.message || 'Verification failed. Ensure the file contains valid columns.');
    } finally {
      setPreviewing(false);
    }
  };

  const handlePreview = () => runPreviewVerification(selectedFile);
  const formatDate = (dateStr) => {
    if (!dateStr) return 'No date set';
    try {
      const parts = dateStr.split('T')[0].split('-');
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };


  const handleDeleteSubjectResults = async (subjectId) => {
    if (!window.confirm("Wipe all results for this subject? This cannot be undone.")) return;
    try {
      await examApi.deleteMockResultsPerSubject(importSession.id, subjectId);
      setSuccess("Subject data cleared successfully.");
      loadImportedSubjects();
    } catch (err) {
      setError("Failed to delete results.");
    }
  };

  const [isEditingName, setIsEditingName] = useState(false);
  const [newName, setNewName] = useState('');

  const handleRenameSession = async () => {
    if (!newName.trim() || newName === importSession.name) {
      setIsEditingName(false);
      return;
    }
    try {
      const updated = await examApi.updateMockExam(importSession.id, { 
        ...importSession, 
        name: newName 
      });
      setImportSession(updated);
      setSuccess("Session renamed successfully.");
      loadData(); // Refresh the list in the background
    } catch (err) {
      setError("Failed to rename session.");
    } finally {
      setIsEditingName(false);
    }
  };

  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

  const handleDownloadTemplate = async () => {
    try {
      setDownloadingTemplate(true);
      await examApi.downloadTemplate(selectedForm, selectedSubject, temporalDetails?.year_id, importSession?.id);
      setSuccess('Template generated successfully!');
    } catch (err) {
      setError('Failed to generate template.');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const [recalculating, setRecalculating] = useState(false);

  const handleRecalculateGrades = async () => {
    if (!importSession) return;
    if (!window.confirm("This will force-refresh the grades of all imported results for this session. Proceed?")) return;
    
    try {
      setRecalculating(true);
      const res = await examApi.recalculateGrades(importSession.id);
      setSuccess(`Success: Grades recalculated for ${res.count} results!`);
      loadImportedSubjects();
    } catch (err) {
      setError(err.data?.detail || "Failed to recalculate grades. Ensure a grading system is linked.");
    } finally {
      setRecalculating(false);
    }
  };

  if (loading) {
    return <div className="admin-loading"><Loader2 className="spinner" size={40} /><p>Loading mock sessions...</p></div>;
  }

  const groupedForms = forms.reduce((acc, f) => {
    const dept = f.department_detail?.name || 'Uncategorized';
    if (!acc[dept]) acc[dept] = [];
    acc[dept].push(f);
    return acc;
  }, {});

    const previewModal = previewData && (
    <div className="preview-modal-overlay">
      <div className="preview-modal-content premium-glass mock-preview-studio">
        {/* Modal Header */}
        <div className="modal-header">
          <div className="header-titles">
            <div className="studio-badge">
              <FileSpreadsheet size={18} />
              <span>VERIFY UPLOADED SCORES</span>
            </div>
            <h3>{importSession.name} — Uploaded Scores Review</h3>
            <p className="source-label">Source File: <strong>{selectedFile?.name}</strong> ({(selectedFile?.size / 1024).toFixed(1)} KB)</p>
          </div>
          <button className="btn-close-modal" onClick={() => setPreviewData(null)}>&times;</button>
        </div>
        
        <div className="modal-body studio-body">
          {/* Top KPI Metrics Strip */}
          <div className="modal-summary-bar">
            <div className="summary-stat-pill">
              <span className="s-label">Total Records Found</span>
              <span className="s-value">{previewData.length + previewErrors.length}</span>
            </div>
            <div className="summary-stat-pill success-pill">
              <span className="s-label">Ready to Import</span>
              <span className="s-value">{previewData.length}</span>
            </div>
            <div className="summary-stat-pill info-pill">
              <span className="s-label">New Entries</span>
              <span className="s-value">{previewData.filter(r => r.action === 'Create').length}</span>
            </div>
            <div className="summary-stat-pill warning-pill">
              <span className="s-label">Overwrites / Updates</span>
              <span className="s-value">{previewData.filter(r => r.action === 'Update').length}</span>
            </div>
            {previewErrors.length > 0 && (
              <div className="summary-stat-pill error-pill">
                <span className="s-label">Flagged Issues</span>
                <span className="s-value">{previewErrors.length}</span>
              </div>
            )}
          </div>

          {/* Search and Triage Tabs Bar */}
          <div className="studio-filter-toolbar">
            <div className="triage-tabs">
              <button 
                type="button" 
                className={`triage-tab ${previewTab === 'ready' ? 'active' : ''}`}
                onClick={() => setPreviewTab('ready')}
              >
                <CheckCircle2 size={15} />
                <span>Ready Records ({previewData.length})</span>
              </button>

              <button 
                type="button" 
                className={`triage-tab ${previewTab === 'all' ? 'active' : ''}`}
                onClick={() => setPreviewTab('all')}
              >
                <span>All Rows ({previewData.length + previewErrors.length})</span>
              </button>

              {previewErrors.length > 0 && (
                <button 
                  type="button" 
                  className={`triage-tab error-tab ${previewTab === 'errors' ? 'active' : ''}`}
                  onClick={() => setPreviewTab('errors')}
                >
                  <AlertTriangle size={15} />
                  <span>Issues &amp; Warnings ({previewErrors.length})</span>
                </button>
              )}
            </div>

            <div className="studio-search-box">
              <Search size={15} />
              <input 
                type="text" 
                placeholder="Search student, ID, subject..."
                value={previewSearch}
                onChange={e => setPreviewSearch(e.target.value)}
              />
            </div>
          </div>

          {/* Table Content depending on active tab */}
          {previewTab === 'errors' ? (
            <div className="preview-table-wrapper">
              <table className="preview-table errors-table">
                <thead>
                  <tr>
                    <th>Row #</th>
                    <th>Admission No.</th>
                    <th>Student Name</th>
                    <th>Subject</th>
                    <th>Score</th>
                    <th>Flag Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {previewErrors
                    .filter(err => {
                      if (!previewSearch.trim()) return true;
                      const q = previewSearch.toLowerCase();
                      return (
                        err.admission_number?.toLowerCase().includes(q) ||
                        err.student_name?.toLowerCase().includes(q) ||
                        err.subject?.toLowerCase().includes(q) ||
                        err.reason?.toLowerCase().includes(q)
                      );
                    })
                    .map((err, i) => (
                      <tr key={i} className="error-row">
                        <td className="row-idx-cell">#{err.row || i + 2}</td>
                        <td><code>{err.admission_number || '—'}</code></td>
                        <td>{err.student_name || '—'}</td>
                        <td>{err.subject || '—'}</td>
                        <td><span className="score-badge error-badge">{err.score || '—'}</span></td>
                        <td className="error-reason-cell">
                          <AlertCircle size={14} />
                          <span>{err.reason}</span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="preview-table-wrapper">
              <table className="preview-table">
                <thead>
                  <tr>
                    <th style={{ width: '40px', textAlign: 'center' }}>
                      <input 
                        type="checkbox" 
                        checked={selectedRowIndices.size === previewData.length && previewData.length > 0}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedRowIndices(new Set(previewData.map((_, idx) => idx)));
                          } else {
                            setSelectedRowIndices(new Set());
                          }
                        }}
                        title="Toggle selection for all rows"
                      />
                    </th>
                    <th>#</th>
                    <th>Student Identity</th>
                    <th>Subject</th>
                    <th>Raw Score</th>
                    <th>Derived Grade</th>
                    <th>Impact</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {previewData
                    .map((row, originalIdx) => ({ row, originalIdx }))
                    .filter(({ row }) => {
                      if (!previewSearch.trim()) return true;
                      const q = previewSearch.toLowerCase();
                      return (
                        row.student_name?.toLowerCase().includes(q) ||
                        row.admission_number?.toLowerCase().includes(q) ||
                        row.subject?.toLowerCase().includes(q)
                      );
                    })
                    .map(({ row, originalIdx }, displayIdx) => {
                      const isSelected = selectedRowIndices.has(originalIdx);
                      const isDistinction = row.score >= 80;
                      const isCredit = row.score >= 65 && row.score < 80;
                      const isPass = row.score >= 50 && row.score < 65;
                      const isFail = row.score < 50;

                      return (
                        <tr key={originalIdx} className={!isSelected ? 'row-excluded' : ''}>
                          <td style={{ textAlign: 'center' }}>
                            <input 
                              type="checkbox" 
                              checked={isSelected}
                              onChange={() => {
                                setSelectedRowIndices(prev => {
                                  const next = new Set(prev);
                                  if (next.has(originalIdx)) next.delete(originalIdx);
                                  else next.add(originalIdx);
                                  return next;
                                });
                              }}
                            />
                          </td>
                          <td className="row-num">{displayIdx + 1}</td>
                          <td>
                            <div className="student-cell">
                              <span className="name">{row.student_name}</span>
                              <span className="id">{row.admission_number}</span>
                            </div>
                          </td>
                          <td>
                            <span className="subject-tag">{row.subject}</span>
                          </td>
                          <td>
                            <span className={`score-badge ${isDistinction ? 'distinction' : isCredit ? 'credit' : isPass ? 'pass' : 'fail'}`}>
                              {row.score}%
                            </span>
                          </td>
                          <td>
                            <span className={`grade-stanine-pill ${isDistinction ? 'grade-1' : isCredit ? 'grade-2' : isPass ? 'grade-4' : 'grade-9'}`}>
                              Grade {row.grade || '—'}
                            </span>
                          </td>
                          <td>
                            <span className={`status-pill ${row.action.toLowerCase()}`}>
                              {row.action === 'Create' ? '+ New Entry' : '↻ Update'}
                            </span>
                          </td>
                          <td>
                            <span className="ready-indicator">
                              <CheckCircle2 size={14} /> Ready
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal Sticky Footer */}
        <div className="modal-footer studio-footer">
          <div className="footer-stats">
            <span>Selected for Import: <strong>{selectedRowIndices.size} of {previewData.length} Records</strong></span>
            {previewErrors.length > 0 && (
              <span className="footer-warning-text">• {previewErrors.length} rows ignored due to format issues</span>
            )}
          </div>
          <div className="footer-actions">
            <button className="btn-secondary" onClick={() => setPreviewData(null)} disabled={uploading}>
              Cancel
            </button>
            <PremiumButton 
              variant="primary" 
              onClick={handleImport}
              loading={uploading}
              disabled={selectedRowIndices.size === 0}
              icon={<CheckCircle2 size={16} />}
            >
              Confirm &amp; Import ({selectedRowIndices.size})
            </PremiumButton>
          </div>
        </div>
      </div>
    </div>
  );

  // Filter sessions by class and search query
  const filteredSessions = sessions.filter(sess => {
    const matchesClass = classFilter === 'ALL' || (sess.target_form_name || 'Unassigned Class') === classFilter;
    const matchesSearch = !searchQuery.trim() || 
      (sess.name && sess.name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (sess.target_form_name && sess.target_form_name.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesClass && matchesSearch;
  });

  // Unique class names for filter pills
  const uniqueClassNames = Array.from(new Set(sessions.map(s => s.target_form_name || 'Unassigned Class'))).sort();

  return (
    <>
      {previewData && createPortal(previewModal, document.body)}

      {/* Notifications */}
      {success && (
        <div className="toast-success mgb-md">
          <CheckCircle2 size={18} />
          {success}
        </div>
      )}
      {error && (
        <div className="notification error mgb-md">
          <AlertCircle size={18} /> 
          {error}
        </div>
      )}

      {/* Premium Upsell Modal */}
      <PremiumModal
        isOpen={premiumUpsellModalOpen}
        onClose={() => setPremiumUpsellModalOpen(false)}
        title="Upgrade to Convenience Plan"
        size="medium"
        closeOnOverlayClick={true}
        footer={(
          <div className="u-flex u-justify-end u-gap-2">
            <button
              className="btn-premium"
              onClick={() => setPremiumUpsellModalOpen(false)}
              type="button"
            >
              Close
            </button>
          </div>
        )}
      >
        <div className="u-flex u-flex-col u-gap-2">
          <p>
            The <strong>Excel Mock Upload</strong> feature is not included in your current subscription plan.
          </p>
          <div style={{ padding: '12px', backgroundColor: 'var(--surface-2)', borderRadius: '8px', borderLeft: '3px solid #3b82f6', margin: '8px 0' }}>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              <em>💡 Sneak Peek: With Excel Mock Upload, you can rapidly import hundreds of mock exam scores at once via a pre-formatted Excel template instead of typing them one by one.</em>
            </p>
          </div>
          <p>
            Please contact your school administrator to upgrade to the <strong>Convenience</strong> or <strong>Super Intelligence</strong> package.
          </p>
        </div>
      </PremiumModal>

      {/* Create / Edit Session Modal */}
      <PremiumModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setFormData({ id: null, name: '', grading_system: '', target_form_ids: [], date_conducted: new Date().toISOString().split('T')[0], description: '' });
        }}
        title={formData.id ? "Edit Mock Session" : "Create New Mock Session"}
        size="medium"
      >
        <form onSubmit={handleSave} className="modal-form-content">
          {!formData.id && (
            <div className="form-group">
              <label>Target Classes</label>
              <div className="dept-groups-container">
                {Object.entries(groupedForms).map(([deptName, deptForms]) => (
                  <details key={deptName} className="dept-details" open>
                    <summary className="dept-summary">{deptName}</summary>
                    <div className="class-pills-grid">
                      {deptForms.map(f => {
                        const strId = f.id.toString();
                        const isSelected = formData.target_form_ids?.includes(strId);
                        return (
                          <button
                            key={f.id}
                            type="button"
                            className={`class-pill ${isSelected ? 'active' : ''}`}
                            onClick={() => {
                              const ids = formData.target_form_ids || [];
                              const newIds = isSelected 
                                ? ids.filter(id => id !== strId)
                                : [...ids, strId];
                              setFormData({...formData, target_form_ids: newIds});
                            }}
                          >
                            {f.name}
                          </button>
                        );
                      })}
                    </div>
                  </details>
                ))}
              </div>
            </div>
          )}

          <div className="form-group">
            <label>Mock Exam Title</label>
            <input 
              value={formData.name} 
              onChange={e => setFormData({...formData, name: e.target.value})} 
              required 
              placeholder="e.g. 1st Mock 2026/2027" 
            />
          </div>

          <div className="form-group">
            <label>Grading Scheme</label>
            <select 
              className="premium-select"
              value={formData.grading_system} 
              onChange={e => setFormData({...formData, grading_system: e.target.value})}
              required
            >
              <option value="">Select a grading scheme...</option>
              {systems.map(sys => (
                <option key={sys.id} value={sys.id}>{sys.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Conduct Date</label>
            <input 
              type="date" 
              value={formData.date_conducted} 
              onChange={e => setFormData({...formData, date_conducted: e.target.value})} 
            />
          </div>

          <div className="u-flex u-justify-end u-gap-2 mgt-lg">
            <button 
              type="button" 
              className="btn-secondary"
              onClick={() => setIsCreateModalOpen(false)}
            >
              Cancel
            </button>
            <PremiumButton 
              variant="primary" 
              type="submit" 
              loading={saving} 
              disabled={!formData.id && (!formData.target_form_ids || formData.target_form_ids.length === 0)}
            >
              {formData.id 
                ? 'Update Session' 
                : (formData.target_form_ids?.length > 0 ? `Create ${formData.target_form_ids.length} Session(s)` : 'Select classes')}
            </PremiumButton>
          </div>
        </form>
      </PremiumModal>

      {/* =========================================================================
          VIEW A: SESSIONS DIRECTORY (FULL WIDTH)
          ========================================================================= */}
      {!importSession ? (
        <div className="sessions-directory-container">
          {/* Top Control Bar */}
          <div className="directory-header-bar premium-glass mgb-xl">
            <div className="header-text-group">
              <h2>Mock Examination Sessions</h2>
              <p>
                {readOnly 
                  ? `View active mock examinations for the ${temporalDetails?.year_label || 'current'} academic year.` 
                  : `Manage independent mock examinations for the ${temporalDetails?.year_label || 'current'} academic year.`
                }
              </p>
            </div>

            {!readOnly && (
              <div className="header-actions">
                <PremiumButton
                  variant="primary"
                  onClick={() => {
                    setFormData({ id: null, name: '', grading_system: '', target_form_ids: [], date_conducted: new Date().toISOString().split('T')[0], description: '' });
                    setIsCreateModalOpen(true);
                  }}
                  icon={<Plus size={18} />}
                >
                  Create Session
                </PremiumButton>
              </div>
            )}
          </div>

          {/* Filter & Search Bar */}
          <div className="directory-filter-row mgb-xl">
            <div className="directory-search-box">
              <Search size={16} className="search-icon text-dim" />
              <input 
                type="text"
                placeholder="Search sessions by title or class..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button className="clear-search-btn" onClick={() => setSearchQuery('')}>
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="class-filter-chips">
              <button 
                className={`filter-chip ${classFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setClassFilter('ALL')}
              >
                All Classes <span className="chip-count">{sessions.length}</span>
              </button>
              {uniqueClassNames.map(clsName => {
                const count = sessions.filter(s => (s.target_form_name || 'Unassigned Class') === clsName).length;
                return (
                  <button 
                    key={clsName}
                    className={`filter-chip ${classFilter === clsName ? 'active' : ''}`}
                    onClick={() => setClassFilter(clsName)}
                  >
                    {clsName} <span className="chip-count">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sessions Card Grid */}
          {filteredSessions.length > 0 ? (
            <div className="mock-sessions-grid">
              {filteredSessions.map(sess => (
                <div key={sess.id} className="session-card-modern premium-glass">
                  <div className="session-card-top">
                    <span className="class-pill-badge">
                      {sess.target_form_name || 'General Form'}
                    </span>
                    <span className="date-pill-badge">
                      <Calendar size={12} />
                      {formatDate(sess.date_conducted)}
                    </span>
                  </div>

                  <div className="session-card-body">
                    <h3 className="session-title">{sess.name}</h3>
                    <div className="session-scheme-chip">
                      <FileSpreadsheet size={14} className="text-purple" />
                      <span>{sess.grading_system_name || 'Standard Scale'}</span>
                    </div>
                  </div>

                  <div className="session-card-footer">
                    <button 
                      className="btn-open-session"
                      onClick={() => {
                        setImportSession(sess);
                        setImportResults(null);
                        setSelectedSubject('all');
                        setSelectedForm(sess.target_form);
                        setActiveSubTab(readOnly ? 'manage' : 'upload');
                      }}
                    >
                      {readOnly ? <BookOpen size={14} /> : <Upload size={14} />} {readOnly ? 'View Results' : 'Manage / Enter Scores'}
                    </button>

                    {!readOnly && (
                      <div className="card-action-icons">
                        <button 
                          className="btn-icon-soft"
                          title="Edit Session"
                          onClick={() => {
                            setFormData({
                              ...sess,
                              target_form_ids: [sess.target_form ? sess.target_form.toString() : '']
                            });
                            setIsCreateModalOpen(true);
                          }}
                        >
                          <Edit2 size={15} />
                        </button>
                        <button 
                          className="btn-icon-soft danger"
                          title="Delete Session"
                          onClick={() => {
                            if (window.confirm(`Are you sure you want to delete "${sess.name}"? All associated scores will be permanently deleted.`)) {
                              examApi.deleteMockExam(sess.id).then(loadData);
                            }
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="directory-empty-state premium-glass">
              <Calendar size={56} className="empty-icon text-dim" />
              <h3>No Mock Sessions Found</h3>
              <p>
                {searchQuery || classFilter !== 'ALL' 
                  ? 'No sessions match your search criteria. Try clearing the filter.' 
                  : (readOnly ? 'No active mock sessions found.' : 'Create your first mock session to start tracking student performance.')}
              </p>
              {!readOnly && (
                <PremiumButton 
                  variant="primary"
                  onClick={() => setIsCreateModalOpen(true)}
                  icon={<Plus size={16} />}
                >
                  Create Mock Session
                </PremiumButton>
              )}
            </div>
          )}
        </div>
      ) : (
        /* =========================================================================
           VIEW B: FULL-WIDTH DEDICATED SESSION STUDIO WORKSPACE
           ========================================================================= */
        <div className="session-studio-workspace">
          {/* Studio Top Navigation & Breadcrumbs */}
          <div className="studio-top-nav mgb-lg">
            <button 
              className="btn-back-breadcrumb" 
              onClick={() => {
                setImportSession(null); 
                setImportResults(null); 
                setActiveSubTab(readOnly ? 'manage' : 'upload');
              }}
            >
              <ArrowLeft size={16} /> Back to Sessions Directory
            </button>

            {!readOnly && (
              <div className="studio-quick-actions">
                <button 
                  className="btn-studio-action" 
                  onClick={handleRecalculateGrades}
                  disabled={recalculating}
                  title="Recalculate all grades for this session"
                >
                  {recalculating ? <Loader2 size={14} className="spinner" /> : <RefreshCcw size={14} />}
                  {recalculating ? 'Recalculating...' : 'Recalculate Grades'}
                </button>
                <button 
                  className="btn-studio-action" 
                  onClick={() => {
                    setIsEditingName(true); 
                    setNewName(importSession.name);
                  }}
                >
                  <Edit2 size={14} /> Rename
                </button>
                <button 
                  className="btn-studio-action danger" 
                  onClick={() => {
                    if (window.confirm(`Delete "${importSession.name}"? This cannot be undone.`)) {
                      examApi.deleteMockExam(importSession.id).then(() => {
                        setImportSession(null);
                        loadData();
                      });
                    }
                  }}
                >
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            )}
          </div>

          {/* Session Hero Banner */}
          <div className="studio-hero-banner premium-glass mgb-xl">
            <div className="banner-left">
              <div className="banner-icon-box">
                <FileSpreadsheet size={32} />
              </div>
              <div className="banner-titles">
                {isEditingName ? (
                  <div className="inline-rename-box">
                    <input 
                      value={newName} 
                      onChange={e => setNewName(e.target.value)}
                      autoFocus
                      onKeyDown={e => e.key === 'Enter' && handleRenameSession()}
                    />
                    <PremiumButton size="small" onClick={handleRenameSession}>Save</PremiumButton>
                    <button className="btn-cancel-mini" onClick={() => setIsEditingName(false)}>Cancel</button>
                  </div>
                ) : (
                  <div className="banner-title-row">
                    <h2>{importSession.name}</h2>
                    {!readOnly && (
                      <button 
                        className="btn-inline-edit"
                        onClick={() => { setIsEditingName(true); setNewName(importSession.name); }}
                        title="Rename Session"
                      >
                        <Edit2 size={14} />
                      </button>
                    )}
                  </div>
                )}
                <div className="banner-meta-strip">
                  <span className="meta-pill class-pill">
                    <Users size={12} /> {importSession.target_form_name || 'General Form'}
                  </span>
                  <span className="meta-pill date-pill">
                    <Calendar size={12} /> {formatDate(importSession.date_conducted)}
                  </span>
                  <span className="meta-pill scheme-pill">
                    <Award size={12} /> {importSession.grading_system_name || 'Standard Scale'}
                  </span>
                </div>
              </div>
            </div>

            <div className="banner-kpis">
              <div className="studio-kpi-card">
                <span className="kpi-label">Recorded Subjects</span>
                <span className="kpi-num purple">{importedSubjects.length}</span>
              </div>
              <div className="studio-kpi-card">
                <span className="kpi-label">Total Graded Records</span>
                <span className="kpi-num blue">{importedSubjects.reduce((acc, curr) => acc + curr.count, 0)}</span>
              </div>
            </div>
          </div>

          {/* Segmented Sub-Tabs */}
          <div className="studio-segmented-bar mgb-xl">
            {!readOnly && (
              <button 
                className={`segmented-tab ${activeSubTab === 'upload' ? 'active' : ''}`}
                onClick={() => {
                  if (!hasSubscriptionFeature('mock_exam_excel')) {
                    setUpsellFeature('mock_exam_excel');
                    setPremiumUpsellModalOpen(true);
                    return;
                  }
                  setActiveSubTab('upload');
                }}
              >
                <Upload size={16} /> Ingest Results {!hasSubscriptionFeature('mock_exam_excel') && '🔒'}
              </button>
            )}
            <button 
              className={`segmented-tab ${activeSubTab === 'manage' ? 'active' : ''}`}
              onClick={() => setActiveSubTab('manage')}
            >
              <Settings2 size={16} /> Managed Subjects ({importedSubjects.length})
            </button>
          </div>

          {/* Sub-Tab 1: Upload Results */}
          {activeSubTab === 'upload' && !readOnly && (
            <div className="studio-upload-grid">
              {/* Left Column: 1. Generate & Download Template */}
              <div className="studio-card premium-glass">
                <div className="card-header-clean">
                  <div className="step-num">1</div>
                  <div>
                    <h4>Generate Template</h4>
                    <p>Download a pre-populated Excel template configured with student admission numbers and subjects.</p>
                  </div>
                </div>

                <div className="card-body-clean">
                  <div className="form-group">
                    <label>Target Class</label>
                    <div className="active-context-pill">
                      <Users size={14} /> {importSession.target_form_name}
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Subject Ingestion Scope</label>
                    <select 
                      className="premium-select"
                      value={selectedSubject} 
                      onChange={e => setSelectedSubject(e.target.value)}
                    >
                      <option value="all">Multiple Subjects (Universal Grid)</option>
                      {subjects
                        .filter(sub => {
                          const targetForm = forms.find(f => f.id === importSession.target_form);
                          const matchesDept = !targetForm || !sub.department || sub.department === targetForm.department;
                          const alreadyUploaded = importedSubjects.some(is => is.id === sub.id);
                          return matchesDept && !alreadyUploaded;
                        })
                        .map(sub => (
                          <option key={sub.id} value={sub.id}>{sub.name}</option>
                        ))
                      }
                    </select>
                  </div>

                  <button 
                    className="btn-generate-template" 
                    onClick={handleDownloadTemplate}
                    disabled={downloadingTemplate}
                  >
                    {downloadingTemplate ? (
                      <><Loader2 className="spinner" size={16} /> Generating Template...</>
                    ) : (
                      <><Download size={16} /> Download Pre-Populated Excel</>
                    )}
                  </button>
                </div>
              </div>

              {/* Right Column: 2. Upload & Ingest Results */}
              <div className="studio-card premium-glass">
                <div className="card-header-clean">
                  <div className="step-num">2</div>
                  <div>
                    <h4>Ingest Results File</h4>
                    <p>Upload your completed Excel or CSV file. The system will automatically detect format and run instant dry-run verification.</p>
                  </div>
                </div>

                <div className="card-body-clean">
                  <div className="file-size-callout">
                    <p>💡 <strong>File Recommendations:</strong> Maximum file size is 50MB. Supports <code>.xlsx</code>, <code>.xls</code>, and <code>.csv</code> files.</p>
                  </div>

                  <form onSubmit={handleImport}>
                    <div className={`studio-dropzone ${selectedFile ? 'has-file' : ''}`}>
                      <input 
                        type="file" 
                        accept=".xlsx, .xls, .csv" 
                        onChange={e => {
                          const file = e.target.files[0];
                          if (!file) return;
                          
                          const maxSize = 50 * 1024 * 1024;
                          if (file.size > maxSize) {
                            setError(`File too large! Maximum size is 50MB.`);
                            setSelectedFile(null);
                            return;
                          }
                          
                          setError(null);
                          setSelectedFile(file);
                          setImportResults(null);
                          runPreviewVerification(file);
                        }}
                        id="mock-file-input"
                      />
                      <label htmlFor="mock-file-input">
                        <Upload size={38} className="drop-icon" />
                        <div className="drop-text-group">
                          <strong>{selectedFile ? selectedFile.name : 'Drag & Drop Results File or Click to Browse'}</strong>
                          <span>Accepts .xlsx, .xls, or .csv with Single or Multiple Subjects</span>
                        </div>
                      </label>
                    </div>

                    {importResults && (
                      <div className="import-summary-pill mgt-md">
                        <CheckCircle2 size={16} className="text-emerald" />
                        <span>Successfully ingested <strong>{importResults.created}</strong> new records and updated <strong>{importResults.updated}</strong> records!</span>
                      </div>
                    )}

                    <div className="upload-actions mgt-lg">
                      <PremiumButton 
                        variant="primary" 
                        type="button"
                        onClick={handlePreview}
                        loading={previewing} 
                        fullWidth 
                        disabled={!selectedFile}
                        icon={<Eye size={16} />}
                      >
                        {previewing ? 'Verifying File...' : 'Verify & Preview Records'}
                      </PremiumButton>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}

          {/* Sub-Tab 2: Managed Subjects */}
          {activeSubTab === 'manage' && (
            <div className="studio-manage-view">
              <div className="manage-header-row mgb-lg">
                <div>
                  <h4>Recorded Subjects Catalog</h4>
                  <p className="text-dim text-sm">Review all academic subjects uploaded for this mock session and wipe records if necessary.</p>
                </div>
              </div>

              {importedSubjects.length > 0 ? (
                <div className="imported-subjects-grid">
                  {importedSubjects.map(item => (
                    <div key={item.subject_id} className="subject-record-card premium-glass">
                      <div className="subject-card-left">
                        <div className="subject-icon-pill">
                          <Book size={20} />
                        </div>
                        <div>
                          <h5>{item.subject__name}</h5>
                          <span className="record-count-badge">
                            <Users size={12} /> {item.count} Student Records
                          </span>
                        </div>
                      </div>

                      {!readOnly && (
                        <button 
                          className="btn-wipe-subject" 
                          onClick={() => handleDeleteSubjectResults(item.subject_id)}
                          title="Wipe all results for this subject"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="directory-empty-state mini premium-glass">
                  <Settings2 size={48} className="empty-icon text-dim" />
                  <h3>No Results Ingested Yet</h3>
                  <p>{readOnly ? 'No subject records exist for this session.' : 'Switch to the "Ingest Results" tab to upload your first results file.'}</p>
                  {!readOnly && (
                    <PremiumButton 
                      variant="primary"
                      size="sm"
                      onClick={() => setActiveSubTab('upload')}
                      icon={<Upload size={14} />}
                    >
                      Go to Ingest Results
                    </PremiumButton>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
