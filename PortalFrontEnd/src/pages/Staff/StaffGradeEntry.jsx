import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import {
  teacherGetClassStudents,
  teacherSubmitGrades,
  teacherGetAssessmentTemplate,
  teacherImportAssessmentsChunked
} from '../../api/staff/teacher'
import { PATHS } from '../../routes/paths'
import { usePremiumNotification } from '../../context/PremiumNotificationProvider'
import {
  ChevronLeft,
  ChevronDown,
  Save,
  Search,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  FileDown,
  Upload,
  X,
  PieChart as ChartIcon,
  Table as TableIcon,
  Camera,
  Wand2,
  Zap
} from 'lucide-react'
import './StaffGradeEntry.css'
import ClassAnalyticsTab from './components/ClassAnalyticsTab'
import DailyAssessmentManager from './DailyAssessments/DailyAssessmentManager'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import SmartCaptureModal from '../../components/SmartCapture/SmartCaptureModal'
import PremiumModal from '../../components/Common/PremiumModal'
import { useAuthStore } from '../../store/authStore'
import Swal from 'sweetalert2'

const SCORE_FIELDS = ['test_1', 'group_work', 'test_2', 'project_work', 'exam_score']

const toNumber = (value) => {
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : 0
}

const displayScore = (value) => (
  value === null || value === undefined || value === '' ? '-' : value
)

export default function StaffGradeEntry() {
  const { assignmentId, formId } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const activeAssignmentId = assignmentId || formId
  const initialTab = searchParams.get('tab')?.toUpperCase() === 'DAILY' ? 'DAILY' : (searchParams.get('tab')?.toUpperCase() === 'ANALYTICS' ? 'ANALYTICS' : 'ENTRY')

  const [loading, setLoading] = useState(true)
  const [students, setStudents] = useState([])
  const [criteria, setCriteria] = useState(null)
  const [isLocked, setIsLocked] = useState(false)
  const [gradingStatus, setGradingStatus] = useState(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [saving, setSaving] = useState(false)
  const isMobile = useMediaQuery('(max-width: 768px)')
  const { notify } = usePremiumNotification()

  const [isExporting, setIsExporting] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [importResult, setImportResult] = useState(null)
  const [importSuccess, setImportSuccess] = useState(false)
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0 })
  const [activeTab, setActiveTab] = useState(initialTab)
  const [expandedStudents, setExpandedStudents] = useState(new Set())
  const [isSmartCaptureOpen, setIsSmartCaptureOpen] = useState(false)
  const [premiumUpsellModalOpen, setPremiumUpsellModalOpen] = useState(false)
  const [upsellFeature, setUpsellFeature] = useState('grade_entry_ai')

  // Auth Store
  const hasSubscriptionFeature = useAuthStore(state => state.hasSubscriptionFeature)

  const handleSmartCaptureData = (extractedData) => {
    setIsSmartCaptureOpen(false);
    const extractedByStudent = new Map(extractedData.map(item => [item.student_id, item]));
    const mappedCount = students.filter(student => extractedByStudent.has(student.id)).length;
    setStudents(prev => {
      const next = prev.map(s => {
        const item = extractedByStudent.get(s.id);
        if (item) {
          const newScores = { ...s.scores };
          let updated = false;

          SCORE_FIELDS.forEach(field => {
            if (item[field] !== undefined && item[field] !== null) {
              const numericScore = Number(item[field]);
              if (Number.isFinite(numericScore)) {
                newScores[field] = Math.round(numericScore).toString();
                updated = true;
              }
            }
          });

          // Fallback for old single score mechanism
          if (!updated && item.score !== undefined && item.score !== null) {
            const numericScore = Number(item.score);
            if (Number.isFinite(numericScore)) {
              newScores.exam_score = Math.round(numericScore).toString();
              updated = true;
            }
          }

          if (updated) {
            const { caSubtotal, total } = calculatePreviewTotals(newScores);
            const isSet = (field) => (
              newScores[field] !== null &&
              newScores[field] !== undefined &&
              newScores[field] !== ''
            );
            const allSet = SCORE_FIELDS.every(isSet);
            return {
              ...s,
              scores: newScores,
              caSubtotal,
              total: allSet ? total : s.total,
              isDirty: true
            };
          }
        }
        return s;
      });
      return next;
    });
    if (mappedCount > 0) {
      notify({ type: 'success', message: `Smart Capture updated grades for ${mappedCount} students.` });
    } else {
      notify({ type: 'warning', message: 'No matching grades found.' });
    }
  }

  const toggleExpand = (id) => {
    setExpandedStudents(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 25

  // Derived State
  const dirtyCount = students.filter(s => s.isDirty).length
  const incompleteCount = students.filter(s => s.status !== 'COMPLETE').length
  const isWindowClosed = gradingStatus && !gradingStatus.ca_open && !gradingStatus.exam_open

  const criteriaLabels = criteria?.labels || {
    test_1: 'Test 1',
    group_work: 'Group Work',
    test_2: 'Test 2',
    project_work: 'Project Work',
    exam_score: 'Exam',
  }

  // Dynamic CA max, derived from criteria so the header label always matches
  // the same caMax used in calculatePreviewTotals (avoids drift from a
  // hardcoded "60" default when criteria field maxes differ from the norm).
  const caTotalMax = criteria
    ? (criteria.test_1_max || 0) + (criteria.test_2_max || 0) + (criteria.group_work_max || 0) + (criteria.project_work_max || 0)
    : (criteria?.ca_total_max || 60)

  const fetchData = async () => {
    if (!activeAssignmentId) {
      notify({ type: 'error', message: 'No subject assignment selected.' })
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      const res = await teacherGetClassStudents(activeAssignmentId, 'SUBJECT')
      setStudents(res.students.map(s => ({ ...s, isDirty: false })))
      setIsLocked(res.is_locked)
      setGradingStatus(res.grading_status ?? null)
      setCriteria(res.criteria || null)
    } catch (err) {
      notify({ type: 'error', message: 'Failed to load grade sheet.' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [activeAssignmentId])

  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm])

  // Refresh Protection: Handle habitual refreshers
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (dirtyCount > 0) {
        e.preventDefault()
        e.returnValue = '' // Modern browsers require this to trigger confirmation
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [dirtyCount])

  const handleDownloadTemplate = async () => {
    setIsExporting(true)
    try {
      const subjectName = criteria?.name?.split(' - ')[0] || 'Subject'
      const filename = `Grading_${subjectName}_${new Date().toISOString().split('T')[0]}.xlsx`
      await teacherGetAssessmentTemplate(activeAssignmentId, filename, 'subject')
    } catch (err) {
      notify({ type: 'error', message: 'Failed to generate grading template.' })
    } finally {
      setIsExporting(false)
    }
  }

  const handleImportExcel = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    if (isWindowClosed) {
      notify({ type: 'error', message: 'Grading window is closed. Imports are disabled.' })
      e.target.value = ''
      return
    }

    setIsImporting(true)
    setImportResult(null)
    setImportSuccess(false)
    setImportProgress({ current: 0, total: 0 })

    try {
      const response = await teacherImportAssessmentsChunked(file, (current, total) => {
        setImportProgress({ current, total })
      }, activeAssignmentId)

      // Aggregate results from chunked responses
      let totalUpdated = 0;
      let totalErrors = 0;
      let allErrors = [];

      response.forEach(res => {
        if (res.updated_count) totalUpdated += res.updated_count;
        if (res.error_count !== undefined) totalErrors += res.error_count;
        else if (res.errors) totalErrors += res.errors.length;
        if (res.errors) allErrors = allErrors.concat(res.errors);
      });

      let message = `Successfully processed ${totalUpdated} students.`;
      if (totalErrors > 0) {
        message += ` ${totalErrors} students had errors.`;
      }

      setImportResult({
        success: totalErrors === 0,
        message: message,
        errors: allErrors
      })
      // Show success state on button briefly
      setImportSuccess(true)
      setTimeout(() => setImportSuccess(false), 2500)
      // Refresh data to show updated scores
      await fetchData()
    } catch (error) {
      console.error('Import failed:', error)
      setImportResult({
        success: false,
        message: error.message || 'Failed to process assessment file.'
      })
    } finally {
      setIsImporting(false)
      setImportProgress({ current: 0, total: 0 }) // Reset progress
      e.target.value = ''
    }
  }

  // Local helper for "Preview" calculations
  // NOTE: Final calculations are done on the server, this is just for UI responsiveness.
  const calculatePreviewTotals = (scores) => {
    if (!criteria) return { caSubtotal: 0, total: 0 }

    const s1 = toNumber(scores.test_1)
    const s2 = toNumber(scores.test_2)
    const gw = toNumber(scores.group_work)
    const pw = toNumber(scores.project_work)
    const exam = toNumber(scores.exam_score)

    const caSubtotal = s1 + s2 + gw + pw
    const caMax = criteria.test_1_max + criteria.test_2_max + criteria.group_work_max + criteria.project_work_max

    // Dynamic weighted logic: (CA / caMax * caWeightage) + (Exam / examMax * examWeightage)
    const caWeighted = caMax ? (caSubtotal / caMax) * criteria.ca_weightage : 0
    const examWeighted = criteria.exam_max ? (exam / criteria.exam_max) * criteria.exam_weightage : 0
    const total = Math.round(caWeighted + examWeighted)

    return { caSubtotal, total }
  }

  const handleScoreChange = (studentId, field, value) => {
    if (!criteria) return

    // Dynamic validation: must be number between 0 and dynamic max
    let max = 0
    if (field === 'test_1') max = criteria.test_1_max
    else if (field === 'test_2') max = criteria.test_2_max
    else if (field === 'group_work') max = criteria.group_work_max
    else if (field === 'project_work') max = criteria.project_work_max
    else if (field === 'exam_score') max = criteria.exam_max

    let processedValue = value;
    if (value !== '') {
      if (isNaN(value) || value < 0 || value > max) return;
      processedValue = Math.round(Number(value)).toString();
    }

    setStudents(prev => prev.map(s => {
      if (s.id === studentId) {
        const updatedScores = { ...s.scores, [field]: processedValue === '' ? null : processedValue }
        const { caSubtotal, total } = calculatePreviewTotals(updatedScores)

        // Check if all components are present for a full total preview
        const isSet = (f) => updatedScores[f] !== null && updatedScores[f] !== undefined && updatedScores[f] !== ''
        const allSet = SCORE_FIELDS.every(isSet)

        return {
          ...s,
          scores: updatedScores,
          caSubtotal,
          total: allSet ? total : s.total,
          isDirty: true
        }
      }
      return s
    }))
  }

  const handleSave = async () => {
    if (isWindowClosed) {
      notify({ type: 'error', message: 'Grading window is closed. Saves are disabled.' })
      return
    }

    const dirtyStudents = students.filter(s => s.isDirty)
    if (dirtyStudents.length === 0) return

    try {
      setSaving(true)
      const allPayloads = dirtyStudents.map(s => ({
        grade_id: s.grade_id,
        scores: s.scores
      })).filter(g => g.grade_id)

      let totalUpdated = 0;
      let totalErrors = 0;
      let failedGradeErrors = new Map();

      // Save in batches of 2
      for (let i = 0; i < allPayloads.length; i += 2) {
        const batch = allPayloads.slice(i, i + 2);
        const res = await teacherSubmitGrades(batch);

        if (res && typeof res.updated_count !== 'undefined') {
          totalUpdated += res.updated_count || 0;
          totalErrors += res.error_count || 0;
          if (res.errors && res.errors.length > 0) {
            res.errors.forEach(errStr => {
              const match = errStr.match(/Grade (\d+)(?: |:)/);
              if (match) {
                const gradeId = Number(match[1]);
                const cleanMsg = errStr.replace(/^Grade \d+(?: |:)\s*/, '');
                failedGradeErrors.set(gradeId, cleanMsg);
              }
            });
          }
        } else {
          totalErrors += batch.length;
          batch.forEach(b => failedGradeErrors.set(b.grade_id, 'Network error or unknown failure'));
        }
      }

      if (totalErrors === 0) {
        Swal.fire({
          title: 'Success!',
          text: `Successfully saved grades for ${totalUpdated} students.`,
          icon: 'success',
          confirmButtonColor: '#10b981',
          background: '#1e293b',
          color: '#fff'
        });
      } else {
        Swal.fire({
          title: 'Partial Success',
          text: `Saved ${totalUpdated} students, but ${totalErrors} failed. Please check for red marks.`,
          icon: 'warning',
          confirmButtonColor: '#fbbf24',
          background: '#1e293b',
          color: '#fff'
        });
      }

      // CRITICAL: Refetch to get fresh status ('COMPLETE', 'IN_PROGRESS') and server-calc totals
      const freshData = await teacherGetClassStudents(activeAssignmentId, 'SUBJECT');

      // Merge fresh data with local dirty state for failed students
      setStudents(prev => {
        return freshData.students.map(serverStudent => {
          const localStudent = prev.find(s => s.id === serverStudent.id);
          if (localStudent && failedGradeErrors.has(serverStudent.grade_id)) {
            // Keep local typed data and mark with error
            return {
              ...serverStudent,
              scores: localStudent.scores,
              isDirty: true,
              hasError: true,
              errorMessage: failedGradeErrors.get(serverStudent.grade_id)
            }
          }
          return { ...serverStudent, isDirty: false, hasError: false, errorMessage: null }
        });
      });

      setIsLocked(freshData.is_locked)
      setGradingStatus(freshData.grading_status ?? null)
      setCriteria(freshData.criteria || null)

    } catch (err) {
      Swal.fire({
        title: 'Error',
        text: 'Save failed. Please check your connection.',
        icon: 'error',
        confirmButtonColor: '#ef4444',
        background: '#1e293b',
        color: '#fff'
      });
    } finally {
      setSaving(false)
    }
  }

  const handleMagicFill = () => {
    if (!criteria || isLocked) return

    setStudents(prev => prev.map(s => {
      const randomScore = (max) => Math.round(Math.random() * (max * 0.4) + (max * 0.6)) // 60% to 100%, whole number

      const updatedScores = {
        test_1: randomScore(criteria.test_1_max),
        test_2: randomScore(criteria.test_2_max),
        group_work: randomScore(criteria.group_work_max),
        project_work: randomScore(criteria.project_work_max),
        exam_score: randomScore(criteria.exam_max)
      }

      const { caSubtotal, total } = calculatePreviewTotals(updatedScores)

      return {
        ...s,
        scores: updatedScores,
        caSubtotal,
        total,
        isDirty: true
      }
    }))

    notify({ type: 'success', message: 'Magic! All students populated with random scores. Don\'t forget to save.' })
  }

  const filteredStudents = students.filter(s =>
    (s.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (s.admission_number || '').toLowerCase().includes(searchTerm.toLowerCase())
  )

  const totalPages = Math.ceil(filteredStudents.length / itemsPerPage)
  const paginatedStudents = filteredStudents.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  )
  const importProgressPercent = importProgress.total
    ? Math.min(100, Math.round((importProgress.current / importProgress.total) * 100))
    : 0



  if (loading) {
    return (
      <div className="remarks-loading">
        <Loader2 className="spinner" size={48} />
        <p>Opening official grade sheet...</p>
      </div>
    )
  }

  return (
    <div className="premium-grade-entry">
      {/* Removed old notification banner - now using usePremiumNotification */}

      {isWindowClosed && (
        <div className="alert-banner window-closed-banner" style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid #fecaca' }}>
          <AlertCircle size={20} />
          <span>
            <strong>Grading Window Closed:</strong> You cannot edit or submit grades at this time. Please contact the administrator to request an extension.
          </span>
        </div>
      )}

      <header className="grade-header">
        <div className="header-zone-nav">
          <button className="btn-back-circle" onClick={() => navigate(PATHS.STAFF.ASSIGNMENTS)} title="Back">
            <ChevronLeft size={20} />
          </button>
        </div>

        <div className="header-zone-tabs">
          <div className="tab-switcher-premium">
            <button
              className={`tab-btn ${activeTab === 'ENTRY' ? 'active' : ''}`}
              onClick={() => setActiveTab('ENTRY')}
            >
              <TableIcon size={16} />
              <span>Official SBA</span>
            </button>
            <button
              className={`tab-btn ${activeTab === 'DAILY' ? 'active' : ''}`}
              onClick={() => setActiveTab('DAILY')}
            >
              <Zap size={16} />
              <span>Daily Tests</span>
            </button>
            <button
              className={`tab-btn ${activeTab === 'ANALYTICS' ? 'active' : ''}`}
              onClick={() => setActiveTab('ANALYTICS')}
            >
              <ChartIcon size={16} />
              <span>Analytics</span>
            </button>
          </div>
        </div>

        <div className="header-zone-actions">
          {activeTab === 'ENTRY' && (
            <div className="action-group">
              <div className="action-group-sub">
                <button
                  className="btn-item-action"
                  onClick={handleDownloadTemplate}
                  disabled={isExporting}
                  title="Export Excel Template"
                >
                  <FileDown size={16} />
                  <span className="btn-text-desktop">Template</span>
                </button>
                <button
                  className="btn-item-action"
                  onClick={() => {
                    if (!hasSubscriptionFeature('grade_entry_ai')) {
                      setUpsellFeature('grade_entry_ai');
                      setPremiumUpsellModalOpen(true);
                    } else {
                      setIsSmartCaptureOpen(true);
                    }
                  }}
                  title={hasSubscriptionFeature('grade_entry_ai') ? "Smart Capture" : "Smart Capture (Premium Required)"}
                  style={!hasSubscriptionFeature('grade_entry_ai') ? { filter: 'grayscale(0.8)', opacity: 0.8 } : {}}
                >
                  <Wand2 size={16} />
                  {!hasSubscriptionFeature('grade_entry_ai') && <span style={{ fontSize: '10px', marginLeft: '4px' }}>🔒</span>}
                  <span className="btn-text-desktop">Smart Capture</span>
                </button>
                <div className="upload-wrapper">
                  <input
                    type="file"
                    id="header-upload"
                    accept=".xlsx"
                    onChange={handleImportExcel}
                    hidden
                    disabled={isImporting || isWindowClosed || !hasSubscriptionFeature('grade_entry_excel')}
                  />
                  <label 
                    htmlFor={hasSubscriptionFeature('grade_entry_excel') ? "header-upload" : undefined}
                    className={`btn-item-action ${(isImporting || isWindowClosed) ? 'importing disabled' : ''} ${importSuccess ? 'import-success' : ''}`}
                    onClick={() => {
                      if (!hasSubscriptionFeature('grade_entry_excel')) {
                        setUpsellFeature('grade_entry_excel');
                        setPremiumUpsellModalOpen(true);
                      }
                    }}
                    style={!hasSubscriptionFeature('grade_entry_excel') ? { filter: 'grayscale(0.8)', opacity: 0.8, cursor: 'pointer' } : {}}
                    title={hasSubscriptionFeature('grade_entry_excel') ? "Import Excel" : "Import Excel (Premium Required)"}
                  >
                    {isImporting ? (
                      <Loader2 className="spinner" size={16} />
                    ) : importSuccess ? (
                      <CheckCircle2 size={16} />
                    ) : (
                      <Upload size={16} />
                    )}
                    <span className="btn-text-desktop">
                      {isImporting ? 'Importing...' : importSuccess ? 'Done!' : 'Import'}
                    </span>
                    {!hasSubscriptionFeature('grade_entry_excel') && <span style={{ fontSize: '10px', marginLeft: '4px' }}>🔒</span>}
                  </label>
                </div>
              </div>

              <div className="divider-v"></div>

              <div className="action-group-sub">
                <button
                  className="btn-magic-fill"
                  onClick={handleMagicFill}
                  disabled={saving || isLocked}
                  title="Magic Fill - Auto-populate random scores"
                >
                  <ShieldCheck size={16} />
                  <span className="btn-text-desktop">Fill</span>
                </button>
                <button
                  className="btn-save-premium"
                  onClick={handleSave}
                  disabled={saving || dirtyCount === 0 || isLocked || isWindowClosed}
                >
                  {saving ? <Loader2 className="spinner" size={16} /> : <Save size={16} />}
                  <span>{saving ? 'Saving...' : 'Commit'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </header>



      {/* Import Loading Overlay */}
      {isImporting && (
        <div className="import-overlay">
          <div className="import-overlay-content">
            <Loader2 className="spinner" size={32} />
            <p>Processing {importProgress.current}/{importProgress.total} students...</p>
            <div className="progress-bar-container">
              <div
                className="progress-bar-fill"
                style={{ width: `${importProgressPercent}%` }}
              ></div>
            </div>
            <span>Please wait while scores are being imported</span>
          </div>
        </div>
      )}

      {importResult && (
        <div className={`import-feedback-banner ${importResult.success ? 'success' : 'error'}`}>
          <div className="feedback-content">
            {importResult.success ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <p>{importResult.message}</p>
          </div>
          <button className="close-feedback" onClick={() => setImportResult(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {activeTab === 'ENTRY' ? (
        <>
          {/* Grading Status Banner */}
          {(() => {
            if (isLocked) {
              return (
                <div className="import-feedback-banner error" style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '1.1rem' }}>🔒</span>
                  <span>This term is <strong>sealed</strong>. Grade entry is disabled.</span>
                </div>
              );
            }
            if (!gradingStatus || (!gradingStatus.ca_open && !gradingStatus.exam_open)) {
              return (
                <div className="import-feedback-banner error" style={{ marginBottom: '12px', background: 'rgba(245,158,11,0.12)', borderColor: 'rgba(251,191,36,0.4)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '1.1rem' }}>⚠️</span>
                  <span style={{ color: '#fbbf24' }}>No grading window is currently open. Grades cannot be submitted until the admin opens a window.</span>
                </div>
              );
            }
            const parts = [];
            if (gradingStatus.ca_open) parts.push('CA');
            if (gradingStatus.exam_open) parts.push('Exam');
            const closesAt = gradingStatus.window_ends_at
              ? new Date(gradingStatus.window_ends_at).toLocaleString()
              : null;
            return (
              <div className="import-feedback-banner success" style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ fontSize: '1.1rem' }}>✅</span>
                <span>
                  <strong>{parts.join(' & ')} entry</strong> is open
                  {gradingStatus.window_name ? ` — ${gradingStatus.window_name}` : ''}
                  {closesAt ? <span style={{ opacity: 0.75 }}> · Closes {closesAt}</span> : null}
                </span>
              </div>
            );
          })()}

          <section className="grade-tools">
            <div className="search-box-premium">
              <Search size={18} />
              <input
                type="text"
                placeholder="Search students..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="tool-stats">
              <span>Class Size: <strong>{students.length}</strong></span>
              <span>Incomplete: <strong>{incompleteCount}</strong></span>
            </div>
          </section>

          <div className="spreadsheet-wrapper">
            {isMobile ? (
              <div className="mobile-grade-list">
                {paginatedStudents.length > 0 ? paginatedStudents.map((s) => {
                  const currentCA = s.isDirty ? (s.caSubtotal || 0) : (toNumber(s.scores.test_1) + toNumber(s.scores.test_2) + toNumber(s.scores.group_work) + toNumber(s.scores.project_work))
                  const statusClass = s.status === 'COMPLETE' ? 'complete' : s.status === 'IN_PROGRESS' ? 'draft' : 'pending'

                  return (
                    <div key={s.id} className={`student-grade-card ${s.isDirty ? 'is-dirty' : ''} ${expandedStudents.has(s.id) ? 'expanded' : 'collapsed'}`}>
                      <div className="card-header" onClick={() => toggleExpand(s.id)}>
                        <div className="student-main">
                          <div className="avatar-mini">{s.name.charAt(0)}</div>
                          <div className="name-meta">
                            <h4>{s.name}</h4>
                            <code>{s.admission_number}</code>
                          </div>
                        </div>

                        <div className="header-right-meta">
                          {!expandedStudents.has(s.id) && (
                            <div className="collapsed-stats">
                              <span className="mini-total">{displayScore(s.total)}</span>
                              <span className={`badge ${statusClass}`}>
                                {s.status === 'COMPLETE' ? 'Done' : 'Draft'}
                              </span>
                            </div>
                          )}
                          <div className={`expand-chevron ${expandedStudents.has(s.id) ? 'up' : ''}`}>
                            <ChevronDown size={18} />
                          </div>
                        </div>
                      </div>

                      {expandedStudents.has(s.id) && (
                        <>
                          <div className="card-inputs-grid">
                            <div className="input-group">
                              <label>{criteriaLabels.test_1}</label>
                              <input
                                type="number"
                                value={s.scores.test_1 ?? ''}
                                onChange={(e) => handleScoreChange(s.id, 'test_1', e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                disabled={isLocked || saving || (gradingStatus && !gradingStatus.ca_open)}
                                placeholder="0"
                              />
                            </div>
                            <div className="input-group">
                              <label>{criteriaLabels.test_2}</label>
                              <input
                                type="number"
                                value={s.scores.test_2 ?? ''}
                                onChange={(e) => handleScoreChange(s.id, 'test_2', e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                disabled={isLocked || saving || (gradingStatus && !gradingStatus.ca_open)}
                                placeholder="0"
                              />
                            </div>
                            <div className="input-group">
                              <label>{criteriaLabels.group_work}</label>
                              <input
                                type="number"
                                value={s.scores.group_work ?? ''}
                                onChange={(e) => handleScoreChange(s.id, 'group_work', e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                disabled={isLocked || saving || (gradingStatus && !gradingStatus.ca_open)}
                                placeholder="0"
                              />
                            </div>
                            <div className="input-group">
                              <label>{criteriaLabels.project_work}</label>
                              <input
                                type="number"
                                value={s.scores.project_work ?? ''}
                                onChange={(e) => handleScoreChange(s.id, 'project_work', e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                disabled={isLocked || saving || (gradingStatus && !gradingStatus.ca_open)}
                                placeholder="0"
                              />
                            </div>
                            <div className="input-group full">
                              <label>{criteriaLabels.exam_score}</label>
                              <input
                                className="exam-input-mobile"
                                type="number"
                                value={s.scores.exam_score ?? ''}
                                onChange={(e) => handleScoreChange(s.id, 'exam_score', e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                disabled={isLocked || saving || (gradingStatus && !gradingStatus.exam_open)}
                                placeholder="Exam Score"
                              />
                            </div>
                          </div>

                          <div className="card-footer-metrics">
                            <div className="metric">
                              <span className="label">CA Total</span>
                              <span className="value">{currentCA.toFixed(1)}</span>
                            </div>
                            <div className="metric highlight">
                              <span className="label">Grand Total</span>
                              <span className="value">{displayScore(s.total)}</span>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )
                }) : (
                  <div className="empty-results-mobile">No students found.</div>
                )}
              </div>
            ) : (
              <div className="table-scroll">
                <table className="grade-table-premium">
                  <thead>
                    <tr>
                      <th className="sticky-col">Student Identity</th>
                      <th>{criteriaLabels.test_1} ({criteria?.test_1_max || 15})</th>
                      <th>{criteriaLabels.group_work} ({criteria?.group_work_max || 15})</th>
                      <th>{criteriaLabels.test_2} ({criteria?.test_2_max || 15})</th>
                      <th>{criteriaLabels.project_work} ({criteria?.project_work_max || 15})</th>
                      <th className="ca-total-cell">CA ({caTotalMax})</th>
                      <th>{criteriaLabels.exam_score} ({criteria?.exam_max || 100})</th>
                      <th className="grand-total-cell">Total ({criteria?.total_weight || 100})</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedStudents.length > 0 ? paginatedStudents.map((s) => {
                      // Determine current CA subtotal
                      const currentCA = s.isDirty ? (s.caSubtotal || 0) : (toNumber(s.scores.test_1) + toNumber(s.scores.test_2) + toNumber(s.scores.group_work) + toNumber(s.scores.project_work))
                      const statusClass = s.status === 'COMPLETE' ? 'complete' : s.status === 'IN_PROGRESS' ? 'draft' : 'pending'
                      const statusLabel = s.status === 'COMPLETE' ? 'Complete' : s.status === 'IN_PROGRESS' ? 'In Progress' : 'Empty'

                      return (
                        <tr key={s.id} className={`row-entry ${s.isDirty ? 'is-dirty' : ''} ${s.hasError ? 'has-error' : ''}`}>
                          <td className="sticky-col">
                            <div className="student-info-mini">
                              <div className="avatar-mini">{s.name.charAt(0)}</div>
                              <div className="name-group">
                                <h4>{s.name}</h4>
                                <code>{s.admission_number}</code>
                                {s.hasError && s.errorMessage && (
                                  <div style={{ color: '#ef4444', fontSize: '11px', marginTop: '4px', maxWidth: '200px', lineHeight: '1.2' }}>
                                    {s.errorMessage}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="input-cell">
                            <div className="score-input-container">
                              <input
                                className={`score-field ${s.isDirty ? 'dirty' : ''}`}
                                type="number"
                                value={s.scores.test_1 ?? ''}
                                onChange={(e) => handleScoreChange(s.id, 'test_1', e.target.value)}
                                disabled={isLocked || saving || (gradingStatus && !gradingStatus.ca_open)}
                              />
                            </div>
                          </td>
                          <td className="input-cell">
                            <div className="score-input-container">
                              <input
                                className={`score-field ${s.isDirty ? 'dirty' : ''}`}
                                type="number"
                                value={s.scores.group_work ?? ''}
                                onChange={(e) => handleScoreChange(s.id, 'group_work', e.target.value)}
                                disabled={isLocked || saving || (gradingStatus && !gradingStatus.ca_open)}
                              />
                            </div>
                          </td>
                          <td className="input-cell">
                            <div className="score-input-container">
                              <input
                                className={`score-field ${s.isDirty ? 'dirty' : ''}`}
                                type="number"
                                value={s.scores.test_2 ?? ''}
                                onChange={(e) => handleScoreChange(s.id, 'test_2', e.target.value)}
                                disabled={isLocked || saving || (gradingStatus && !gradingStatus.ca_open)}
                              />
                            </div>
                          </td>
                          <td className="input-cell">
                            <div className="score-input-container">
                              <input
                                className={`score-field ${s.isDirty ? 'dirty' : ''}`}
                                type="number"
                                value={s.scores.project_work ?? ''}
                                onChange={(e) => handleScoreChange(s.id, 'project_work', e.target.value)}
                                disabled={isLocked || saving || (gradingStatus && !gradingStatus.ca_open)}
                              />
                            </div>
                          </td>
                          <td className="ca-total-cell">
                            {currentCA.toFixed(1)}
                          </td>
                          <td className="input-cell">
                            <div className="score-input-container">
                              <input
                                className={`score-field ${s.isDirty ? 'dirty' : ''}`}
                                type="number"
                                value={s.scores.exam_score ?? ''}
                                onChange={(e) => handleScoreChange(s.id, 'exam_score', e.target.value)}
                                disabled={isLocked || saving || (gradingStatus && !gradingStatus.exam_open)}
                              />
                            </div>
                          </td>
                          <td className="grand-total-cell">
                            {displayScore(s.total)}
                          </td>
                          <td>
                            <span className={`badge ${statusClass}`}>
                              {statusLabel}
                            </span>
                          </td>
                        </tr>
                      )
                    }) : (
                      <tr>
                        <td colSpan="9" style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                          No students found matching your search.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {totalPages > 1 && (
            <div className="pagination-premium">
              <div className="pagination-info">
                Showing <strong>{Math.min(filteredStudents.length, (currentPage - 1) * itemsPerPage + 1)}</strong> - <strong>{Math.min(filteredStudents.length, currentPage * itemsPerPage)}</strong> of <strong>{filteredStudents.length}</strong> students
              </div>
              <div className="pagination-controls">
                <button
                  className="p-btn"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(prev => prev - 1)}
                >
                  Previous
                </button>
                <div className="p-numbers">
                  {[...Array(totalPages)].map((_, i) => (
                    <button
                      key={i + 1}
                      className={`p-num ${currentPage === i + 1 ? 'active' : ''}`}
                      onClick={() => setCurrentPage(i + 1)}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
                <button
                  className="p-btn"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage(prev => prev + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      ) : activeTab === 'DAILY' ? (
        <DailyAssessmentManager
          assignmentId={activeAssignmentId}
          formId={formId}
          criteria={criteria}
          isLocked={isLocked || isWindowClosed}
        />
      ) : (
        <ClassAnalyticsTab assignmentId={activeAssignmentId} type="SUBJECT" />
      )}
      {activeTab === 'ENTRY' && isMobile && (
        <div className="sticky-action-bar-mobile">
          <div className="bar-info">
            {dirtyCount > 0 ? (
              <span className="unsaved-badge-bar">{dirtyCount} change{dirtyCount !== 1 ? 's' : ''}</span>
            ) : (
              <span className="safe-badge">All synced</span>
            )}
          </div>
          <div className="bar-actions">
            <button
              className="btn-magic-bar"
              onClick={() => {
                if (!hasSubscriptionFeature('grade_entry_ai')) {
                  setUpsellFeature('grade_entry_ai');
                  setPremiumUpsellModalOpen(true);
                } else {
                  setIsSmartCaptureOpen(true);
                }
              }}
              disabled={isLocked || saving}
              title={hasSubscriptionFeature('grade_entry_ai') ? "Smart Capture" : "Smart Capture (Premium Required)"}
              style={!hasSubscriptionFeature('grade_entry_ai') ? { filter: 'grayscale(0.8)', opacity: 0.8 } : {}}
            >
              <Camera size={18} />
              {!hasSubscriptionFeature('grade_entry_ai') && <span style={{ fontSize: '10px', marginLeft: '2px' }}>🔒</span>}
            </button>
            <button className="btn-magic-bar" onClick={handleMagicFill} disabled={isLocked || saving}>
              <ShieldCheck size={18} />
            </button>
            <button
              className="btn-save-bar"
              onClick={handleSave}
              disabled={saving || dirtyCount === 0 || isLocked}
            >
              {saving ? <Loader2 className="spinner" size={18} /> : <Save size={18} />}
              <span>Commit</span>
            </button>
          </div>
        </div>
      )}

      <PremiumModal
        isOpen={premiumUpsellModalOpen}
        onClose={() => setPremiumUpsellModalOpen(false)}
        title={upsellFeature === 'grade_entry_ai' ? "Upgrade to Super Intelligence" : "Upgrade to Convenience Plan"}
        size="medium"
        closeOnOverlayClick={true}
        footer={(
          <div className="u-flex u-justify-end u-gap-2">
            <button
              className="btn-premium"
              onClick={() => {
                setPremiumUpsellModalOpen(false)
              }}
              type="button"
            >
              Close
            </button>
          </div>
        )}
      >
        <div className="u-flex u-flex-col u-gap-2">
          {upsellFeature === 'grade_entry_ai' ? (
            <>
              <p>
                The <strong>AI Grade Capture</strong> feature is not included in your current subscription plan.
              </p>
              <div style={{ padding: '12px', backgroundColor: 'var(--surface-2)', borderRadius: '8px', borderLeft: '3px solid #10b981', margin: '8px 0' }}>
                <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  <em>💡 Sneak Peek: With AI Grade Capture, you can simply snap a picture of your physical grade sheets, and the AI will instantly extract the handwritten scores and populate this entire grid automatically. No more manual data entry!</em>
                </p>
              </div>
              <p>
                Please contact your school administrator to upgrade to the <strong>Super Intelligence</strong> package to unlock instant vision grading.
              </p>
            </>
          ) : (
            <>
              <p>
                The <strong>Excel Grade Upload</strong> feature is not included in your current subscription plan.
              </p>
              <div style={{ padding: '12px', backgroundColor: 'var(--surface-2)', borderRadius: '8px', borderLeft: '3px solid #3b82f6', margin: '8px 0' }}>
                <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  <em>💡 Sneak Peek: With Excel Grade Upload, you can download a pre-formatted template, fill it in offline, and upload it to instantly populate grades for the entire class.</em>
                </p>
              </div>
              <p>
                Please contact your school administrator to upgrade to the <strong>Convenience</strong> or <strong>Super Intelligence</strong> package to unlock bulk offline grading.
              </p>
            </>
          )}
        </div>
      </PremiumModal>

      <SmartCaptureModal
        isOpen={isSmartCaptureOpen}
        onClose={() => setIsSmartCaptureOpen(false)}
        onDataExtracted={handleSmartCaptureData}
        contextType="grades"
        criteria={criteria}
        expectedStudents={students.map(r => ({ student_id: r.id, name: r.name, admission_number: r.admission_number }))}
      />
    </div>
  )
}
