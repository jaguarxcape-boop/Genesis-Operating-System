import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Calendar, 
  Plus, 
  Upload, 
  FileSpreadsheet, 
  Search, 
  MoreVertical, 
  Trash2, 
  Edit2, 
  CheckCircle2, 
  AlertCircle,
  Loader2,
  Users,
  Clock,
  Book,
  Download,
  Eye,
  Settings2,
  RefreshCcw
} from 'lucide-react';
import examApi from '../../api/admin/exams';
import { getSubjects, getForms } from '../../api/admin/academics';
import PremiumButton from '../../components/Common/PremiumButton';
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
  const { temporalDetails } = useAuthStore();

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

  const handlePreview = async () => {
    if (!selectedFile || !importSession) return;
    setPreviewing(true);
    setError(null);
    try {
      const res = await examApi.importMockResults(
        importSession.id, 
        selectedFile, 
        selectedSubject === 'all' ? null : selectedSubject,
        true // dryRun
      );
      setPreviewData(res.preview);
      if (res.errors?.length > 0) {
        setError(`${res.errors.length} issues found in the file. See below.`);
      }
    } catch (err) {
      setError(err.message || 'Preview failed.');
    } finally {
      setPreviewing(false);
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
      <div className="preview-modal-content premium-glass">
        <div className="modal-header">
          <div className="header-titles">
            <h3>Data Verification Suite</h3>
            <p>Source: {selectedFile?.name}</p>
          </div>
          <button className="btn-close-modal" onClick={() => setPreviewData(null)}>&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="modal-summary-bar">
            <div className="summary-stat-pill">
              <span className="s-label">Total Records</span>
              <span className="s-value">{previewData.length}</span>
            </div>
            <div className="summary-stat-pill">
              <span className="s-label">New Entries</span>
              <span className="s-value">{previewData.filter(r => r.action === 'Create').length}</span>
            </div>
            <div className="summary-stat-pill">
              <span className="s-label">Updates</span>
              <span className="s-value">{previewData.filter(r => r.action === 'Update').length}</span>
            </div>
          </div>

          <div className="preview-table-wrapper">
            <table className="preview-table">
              <thead>
                <tr>
                  <th>Student Identity</th>
                  <th>Academic Subject</th>
                  <th>Raw Score</th>
                  <th>System Impact</th>
                </tr>
              </thead>
              <tbody>
                {previewData.map((row, i) => (
                  <tr key={i}>
                    <td>
                      <div className="student-cell">
                        <span className="name">{row.student_name}</span>
                        <span className="id">{row.admission_number}</span>
                      </div>
                    </td>
                    <td>{row.subject}</td>
                    <td><span className="score-badge">{row.score}</span></td>
                    <td>
                      <span className={`status-pill ${row.action.toLowerCase()}`}>
                        {row.action}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="modal-footer">
          <div className="footer-stats">
            <span>Ready for Ingestion: <strong>{previewData.length} Records</strong></span>
          </div>
          <div className="footer-actions">
            <button className="btn-secondary" onClick={() => setPreviewData(null)}>Abort</button>
            <PremiumButton 
              variant="primary" 
              onClick={handleImport}
              loading={uploading}
              icon={<CheckCircle2 size={16} />}
            >
              Execute Import
            </PremiumButton>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
    {previewData && createPortal(previewModal, document.body)}
    <div className={`grading-scale-container ${readOnly && !importSession ? 'readonly-layout' : ''}`}>
      <div className="scale-list-section">
        <h2>Mock Exam Sessions</h2>
        <p className="mgb-md">
          {readOnly 
            ? `View active mock examinations for the ${temporalDetails?.year_label} academic year.` 
            : `Manage independent mock examinations for the ${temporalDetails?.year_label} academic year.`
          }
        </p>

        {success && <div className="notification success"><CheckCircle2 size={18} /> {success}</div>}
        {error && <div className="notification error"><AlertCircle size={18} /> {error}</div>}

        <div className="scale-list">
          {sessions.length > 0 ? (
            Object.entries(
              sessions.reduce((acc, sess) => {
                const group = sess.target_form_name || 'Unassigned Class';
                if (!acc[group]) acc[group] = [];
                acc[group].push(sess);
                return acc;
              }, {})
            ).sort().map(([groupName, groupSessions]) => (
              <div key={groupName} className="class-group-section mgb-lg">
                <h3 className="class-group-title text-purple mgb-sm">{groupName} Mocks</h3>
                <div className="class-group-grid">
                  {groupSessions.map(sess => (
                    <div key={sess.id} className="scale-card">
                      <div className="grade-info">
                        <div className="grade-badge">
                          <FileSpreadsheet size={24} />
                        </div>
                        <div className="range-info">
                          <h4>{sess.name}</h4>
                          <p><Clock size={14} className="inline-icon" /> {sess.date_conducted || 'No date set'}</p>
                          <span className="system-tag">{sess.grading_system_name || 'No Grading Scheme'}</span>
                        </div>
                      </div>
                      <div className="actions">
                        <PremiumButton 
                          variant="secondary" 
                          size="sm" 
                          onClick={() => {
                            setImportSession(sess);
                            setImportResults(null);
                            setSelectedSubject('all');
                            setSelectedForm(sess.target_form);
                            setActiveSubTab(readOnly ? 'manage' : 'upload');
                          }}
                          icon={<Eye size={14} />}
                        >
                          Details
                        </PremiumButton>
                        {!readOnly && (
                          <>
                            <button className="btn-icon" onClick={() => setFormData({...sess, target_form_ids: [sess.target_form]})}><Edit2 size={16} /></button>
                            <button className="btn-icon delete" onClick={() => examApi.deleteMockExam(sess.id).then(loadData)}><Trash2 size={16} /></button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          ) : (
            <div className="empty-state">
              <Calendar size={64} />
              <h3>No Mock Sessions</h3>
              <p>{readOnly ? 'No active mock sessions found.' : 'Create a session on the right to start tracking performance.'}</p>
            </div>
          )}
        </div>
      </div>

      {(!readOnly || importSession) && (
        <div className="scale-form-panel">
          {!importSession ? (
            <>
              <h3><Plus size={20} /> {formData.id ? 'Edit Session' : 'New Session'}</h3>
            <form onSubmit={handleSave}>
              {!formData.id && (
                <div className="form-group">
                  <label>Target classes</label>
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
                <label>Mock Title</label>
                <input 
                  value={formData.name} 
                  onChange={e => setFormData({...formData, name: e.target.value})} 
                  required 
                  placeholder="e.g. 1st Mock 2024" 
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
                  <option value="">Select a system...</option>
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
              <PremiumButton variant="primary" type="submit" loading={saving} fullWidth disabled={!formData.id && (!formData.target_form_ids || formData.target_form_ids.length === 0)}>
                {formData.id 
                  ? 'Update Session' 
                  : (formData.target_form_ids?.length > 0 ? `Create ${formData.target_form_ids.length} Session(s)` : 'Select classes above')
                }
              </PremiumButton>
            </form>
          </>
        ) : (
          <div className="upload-workflow">
            <button className="btn-cancel mgb-md" onClick={() => {setImportSession(null); setImportResults(null); setActiveSubTab(readOnly ? 'manage' : 'upload');}}>
              &larr; Back to Sessions
            </button>

            <div className="session-title-area mgb-lg">
              {isEditingName ? (
                <div className="rename-field">
                  <input 
                    value={newName} 
                    onChange={e => setNewName(e.target.value)}
                    autoFocus
                    onBlur={() => handleRenameSession()}
                    onKeyDown={e => e.key === 'Enter' && handleRenameSession()}
                  />
                  <PremiumButton size="small" onClick={handleRenameSession}>Save</PremiumButton>
                </div>
              ) : (
                <div className="title-display">
                  <div className="title-info">
                    <h3>{importSession.name}</h3>
                    <div className="u-flex u-items-center u-gap-2 mgt-xs">
                       <span className="system-tag premium-tag">{importSession.grading_system_name || 'No System Linked'}</span>
                       {!readOnly && (
                         <button 
                           className="btn-rename text-xs" 
                           onClick={handleRecalculateGrades}
                           title="Recalculate all grades for this session"
                           disabled={recalculating}
                         >
                           {recalculating ? <Loader2 size={12} className="spinner" /> : <RefreshCcw size={12} />} 
                           {recalculating ? 'Processing...' : 'Recalculate Grades'}
                         </button>
                       )}
                    </div>
                  </div>
                  {!readOnly && (
                    <button className="btn-rename" onClick={() => {setIsEditingName(true); setNewName(importSession.name);}}>
                      <Edit2 size={16} /> Rename
                    </button>
                  )}
                </div>
              )}
            </div>
            
            {!readOnly && (
              <div className="session-sub-tabs mgb-lg">
                <button 
                  className={`sub-tab ${activeSubTab === 'upload' ? 'active' : ''}`}
                  onClick={() => setActiveSubTab('upload')}
                >
                  <Upload size={16} /> Upload Results
                </button>
                <button 
                  className={`sub-tab ${activeSubTab === 'manage' ? 'active' : ''}`}
                  onClick={() => setActiveSubTab('manage')}
                >
                  <Settings2 size={16} /> Manage Data ({importedSubjects.length})
                </button>
              </div>
            )}

            {activeSubTab === 'upload' && !readOnly ? (
              <>
                <div style={{
                  background: 'rgba(99, 102, 241, 0.1)',
                  border: '1px solid rgba(99, 102, 241, 0.2)',
                  borderRadius: '16px',
                  padding: '1rem 1.5rem',
                  marginBottom: '1.5rem',
                  fontSize: '0.9rem',
                  color: 'rgba(255, 255, 255, 0.7)'
                }}>
                  <p style={{margin: '0 0 0.5rem 0'}}>💡 <strong>File Size Recommendation:</strong></p>
                  <p style={{margin: '0'}}>Maximum file size is 50MB. If uploading many students (1000+), consider splitting into multiple files for faster processing.</p>
                </div>
                
                <div className="template-download-card mgb-lg">
                  <div className="card-header">
                    <Download size={20} />
                    <span>1. Generate Template</span>
                  </div>
                  <div className="card-body">
                    <div className="form-group">
                      <label>Active Context</label>
                      <div className="active-context-pill">
                        <Users size={14} /> {importSession.target_form_name}
                      </div>
                    </div>
                    <div className="form-group">
                      <label>Subject</label>
                      <select 
                        className="premium-select"
                        value={selectedSubject} 
                        onChange={e => setSelectedSubject(e.target.value)}
                      >
                        <option value="all">Multiple Subjects</option>
                        {subjects
                          .filter(sub => {
                            // 1. Filter by Department
                            const targetForm = forms.find(f => f.id === importSession.target_form);
                            const matchesDept = !targetForm || !sub.department || sub.department === targetForm.department;
                            
                            // 2. Hide already uploaded subjects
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
                      className="btn-template-download" 
                      onClick={handleDownloadTemplate}
                      disabled={downloadingTemplate}
                    >
                      {downloadingTemplate ? (
                        <><Loader2 className="spinner" size={16} /> Generating...</>
                      ) : (
                        <><Download size={16} /> Download Pre-populated Excel</>
                      )}
                    </button>
                  </div>
                </div>

                <div className="upload-step">
                  <div className="card-header">
                    <Upload size={20} />
                    <span>2. Upload Filled File</span>
                  </div>
                  <form onSubmit={handleImport}>
                    <div className={`dropzone ${selectedFile ? 'has-file' : ''} mgt-sm`}>
                      <input 
                        type="file" 
                        accept=".xlsx" 
                        onChange={e => {
                          const file = e.target.files[0];
                          if (!file) return;
                          
                          // File size validation (max 50MB to prevent memory overload on Render)
                          const maxSize = 50 * 1024 * 1024; // 50MB
                          if (file.size > maxSize) {
                            setError(`File too large! Maximum size is 50MB. Your file is ${(file.size / 1024 / 1024).toFixed(2)}MB. Please split into multiple files.`);
                            setSelectedFile(null);
                            return;
                          }
                          
                          setError(null);
                          setSelectedFile(file);
                          setPreviewData(null);
                          setImportResults(null);
                        }}
                        id="mock-file-input"
                      />
                      <label htmlFor="mock-file-input">
                        <Upload size={32} />
                        <span>{selectedFile ? selectedFile.name : 'Select Excel Results File'}</span>
                      </label>
                    </div>

                    {importResults && (
                      <div className="import-summary mgt-md">
                        <div className="summary-item">
                          <span className="label">Successfully Created:</span>
                          <span className="val success">{importResults.created}</span>
                        </div>
                        <div className="summary-item">
                          <span className="label">Updated Records:</span>
                          <span className="val warning">{importResults.updated}</span>
                        </div>
                      </div>
                    )}

                    <div className="upload-actions mgt-lg">
                      <PremiumButton 
                        variant="secondary" 
                        type="button"
                        onClick={handlePreview}
                        loading={previewing} 
                        fullWidth 
                        disabled={!selectedFile}
                        icon={<Eye size={16} />}
                      >
                        Preview Data
                      </PremiumButton>
                    </div>
                  </form>
                </div>

              </>
            ) : (
              <div className="manage-data-view">
                <div className="view-header mgb-lg">
                  <div className="header-text">
                    <h4 className="view-subtitle">Session Overview & Results</h4>
                    <p className="text-dim text-xs">Review uploaded subjects and manage academic records for this session.</p>
                  </div>
                </div>

                <div className="stats-grid-mini mgb-lg">
                  <div className="mini-stat-card premium-glass">
                    <span className="s-label">Total Subjects</span>
                    <span className="s-value">{importedSubjects.length}</span>
                  </div>
                  <div className="mini-stat-card premium-glass">
                    <span className="s-label">Students Recorded</span>
                    <span className="s-value">{importedSubjects.reduce((acc, curr) => acc + curr.count, 0)}</span>
                  </div>
                </div>
                
                <div className="imported-list">
                  {importedSubjects.map(item => (
                    <div key={item.subject_id} className="imported-item premium-glass">
                      <div className="item-info">
                        <div className="subject-icon-box">
                          <Book size={20} />
                        </div>
                        <div>
                          <p className="subject-name">{item.subject__name}</p>
                          <p className="record-count">{item.count} Student Records</p>
                        </div>
                      </div>
                      {!readOnly && (
                        <button 
                          className="btn-wipe" 
                          onClick={() => handleDeleteSubjectResults(item.subject_id)}
                          title="Delete all results for this subject"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  ))}

                  {importedSubjects.length === 0 && (
                    <div className="empty-state mini">
                      <Settings2 size={48} className="text-dim" />
                      <h3>No Results Yet</h3>
                      <p>{readOnly ? 'No subject records exist for this session.' : 'Start by downloading a template and uploading results.'}</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      )}
    </div>
  </>
  );
}

