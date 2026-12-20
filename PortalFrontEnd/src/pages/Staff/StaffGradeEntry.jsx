import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  teacherGetClassStudents,
  teacherSubmitGrades,
  teacherGetAssessmentTemplate,
  teacherImportAssessmentsChunked
} from '../../api/staff/teacher'
import { PATHS } from '../../routes/paths'
import { usePremiumNotification } from '../../context/PremiumNotificationProvider'
import { useSound } from '../../hooks/useSound'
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
  Zap,
  Lock
} from 'lucide-react'
import ClassAnalyticsTab from './components/ClassAnalyticsTab'
import DailyAssessmentManager from './DailyAssessments/DailyAssessmentManager'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import SmartCaptureModal from '../../components/SmartCapture/SmartCaptureModal'
import { useAuthStore } from '../../store/authStore'
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from '../../components/ui'
import { pageTransition } from '../../motion/presets'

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
  const { play } = useSound()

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
        play('success')
        notify({
          type: 'success',
          message: `Successfully saved grades for ${totalUpdated} students.`,
        })
      } else {
        play('warning')
        notify({
          type: 'warning',
          message: `Saved ${totalUpdated} students, but ${totalErrors} failed. Please check for highlighted rows.`,
        })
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
      play('error')
      notify({
        type: 'error',
        message: 'Save failed. Please check your connection.',
      })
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
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-6 sm:px-6 lg:px-8">
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    )
  }

  return (
    <motion.div
      {...pageTransition}
      className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 pb-24 sm:px-6 lg:px-8"
    >
      {isWindowClosed && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle size={18} className="shrink-0 text-rose-500" />
          <span>
            <strong>Grading Window Closed:</strong> You cannot edit or submit grades at this time. Please contact the administrator to request an extension.
          </span>
        </div>
      )}

      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={() => navigate(PATHS.STAFF.ASSIGNMENTS)}
            title="Back"
            aria-label="Back to assignments"
          >
            <ChevronLeft size={18} />
          </Button>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList>
              <TabsTrigger value="ENTRY" className="gap-1.5">
                <TableIcon size={15} />
                <span>Official SBA</span>
              </TabsTrigger>
              <TabsTrigger value="DAILY" className="gap-1.5">
                <Zap size={15} />
                <span>Daily Tests</span>
              </TabsTrigger>
              <TabsTrigger value="ANALYTICS" className="gap-1.5">
                <ChartIcon size={15} />
                <span>Analytics</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {activeTab === 'ENTRY' && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadTemplate}
              disabled={isExporting}
              title="Export Excel Template"
            >
              <FileDown size={15} />
              <span className="hidden sm:inline">Template</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (!hasSubscriptionFeature('grade_entry_ai')) {
                  setUpsellFeature('grade_entry_ai');
                  setPremiumUpsellModalOpen(true);
                } else {
                  setIsSmartCaptureOpen(true);
                }
              }}
              title={hasSubscriptionFeature('grade_entry_ai') ? "Smart Capture" : "Smart Capture (Premium Required)"}
              className={!hasSubscriptionFeature('grade_entry_ai') ? 'opacity-75' : ''}
            >
              <Wand2 size={15} />
              <span className="hidden sm:inline">Smart Capture</span>
              {!hasSubscriptionFeature('grade_entry_ai') && <Lock size={12} className="text-[var(--color-text-muted)]" />}
            </Button>

            <div>
              <input
                type="file"
                id="header-upload"
                accept=".xlsx"
                onChange={handleImportExcel}
                hidden
                disabled={isImporting || isWindowClosed || !hasSubscriptionFeature('grade_entry_excel')}
              />
              <Button
                asChild={hasSubscriptionFeature('grade_entry_excel')}
                variant={importSuccess ? 'primary' : 'outline'}
                size="sm"
                disabled={isImporting || isWindowClosed}
                onClick={() => {
                  if (!hasSubscriptionFeature('grade_entry_excel')) {
                    setUpsellFeature('grade_entry_excel');
                    setPremiumUpsellModalOpen(true);
                  }
                }}
                title={hasSubscriptionFeature('grade_entry_excel') ? "Import Excel" : "Import Excel (Premium Required)"}
                className={!hasSubscriptionFeature('grade_entry_excel') ? 'opacity-75' : ''}
              >
                {hasSubscriptionFeature('grade_entry_excel') ? (
                  <label htmlFor="header-upload" className="cursor-pointer">
                    {isImporting ? (
                      <Loader2 className="animate-spin" size={15} />
                    ) : importSuccess ? (
                      <CheckCircle2 size={15} />
                    ) : (
                      <Upload size={15} />
                    )}
                    <span className="hidden sm:inline">
                      {isImporting ? 'Importing...' : importSuccess ? 'Done!' : 'Import'}
                    </span>
                  </label>
                ) : (
                  <>
                    <Upload size={15} />
                    <span className="hidden sm:inline">Import</span>
                    <Lock size={12} className="text-[var(--color-text-muted)]" />
                  </>
                )}
              </Button>
            </div>

            <div className="mx-1 hidden h-6 w-px bg-[var(--color-border)] sm:block" />

            <Button
              variant="secondary"
              size="sm"
              onClick={handleMagicFill}
              disabled={saving || isLocked}
              title="Magic Fill - Auto-populate random scores"
            >
              <ShieldCheck size={15} />
              <span className="hidden sm:inline">Fill</span>
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={handleSave}
              disabled={saving || dirtyCount === 0 || isLocked || isWindowClosed}
            >
              {saving ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />}
              <span>{saving ? 'Saving...' : 'Commit'}</span>
            </Button>
          </div>
        )}
      </header>

      {/* Import Loading Overlay */}
      {isImporting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-md">
            <CardContent className="flex flex-col items-center gap-3 p-6 text-center">
              <Loader2 className="animate-spin text-[var(--color-primary)]" size={32} />
              <p className="text-sm font-semibold text-[var(--color-text)]">
                Processing {importProgress.current}/{importProgress.total} students...
              </p>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-surface-subtle)]">
                <div
                  className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
                  style={{ width: `${importProgressPercent}%` }}
                />
              </div>
              <span className="text-xs text-[var(--color-text-muted)]">
                Please wait while scores are being imported
              </span>
            </CardContent>
          </Card>
        </div>
      )}

      {importResult && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            importResult.success
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {importResult.success ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <p className="m-0">{importResult.message}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={() => setImportResult(null)} aria-label="Dismiss">
            <X size={14} />
          </Button>
        </div>
      )}

      {activeTab === 'ENTRY' ? (
        <>
          {/* Grading Status Banner */}
          {(() => {
            if (isLocked) {
              return (
                <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
                  <Lock size={16} className="shrink-0" />
                  <span>This term is <strong>sealed</strong>. Grade entry is disabled.</span>
                </div>
              );
            }
            if (!gradingStatus || (!gradingStatus.ca_open && !gradingStatus.exam_open)) {
              return (
                <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>No grading window is currently open. Grades cannot be submitted until the admin opens a window.</span>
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
              <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 size={16} className="shrink-0" />
                <span>
                  <strong>{parts.join(' & ')} entry</strong> is open
                  {gradingStatus.window_name ? ` — ${gradingStatus.window_name}` : ''}
                  {closesAt ? <span className="opacity-75"> · Closes {closesAt}</span> : null}
                </span>
              </div>
            );
          })()}

          {/* Search & Stats */}
          <Card>
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-sm">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                />
                <Input
                  type="text"
                  placeholder="Search students..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9"
                />
              </div>
              <div className="flex items-center gap-4 text-sm text-[var(--color-text-muted)]">
                <span>
                  Class Size: <strong className="text-[var(--color-text)]">{students.length}</strong>
                </span>
                <span>
                  Incomplete: <strong className="text-[var(--color-text)]">{incompleteCount}</strong>
                </span>
                {dirtyCount > 0 && (
                  <Badge variant="warning">{dirtyCount} unsaved</Badge>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Grade Table / Mobile Cards */}
          <div>
            {isMobile ? (
              <div className="flex flex-col gap-3">
                {paginatedStudents.length > 0 ? paginatedStudents.map((s) => {
                  const currentCA = s.isDirty
                    ? (s.caSubtotal || 0)
                    : (toNumber(s.scores.test_1) + toNumber(s.scores.test_2) + toNumber(s.scores.group_work) + toNumber(s.scores.project_work))
                  const statusVariant = s.status === 'COMPLETE' ? 'success' : s.status === 'IN_PROGRESS' ? 'warning' : 'neutral'
                  const isExpanded = expandedStudents.has(s.id)

                  return (
                    <Card
                      key={s.id}
                      className={s.isDirty ? 'border-[var(--color-primary)]/50' : ''}
                    >
                      <div
                        className="flex cursor-pointer items-center justify-between gap-3 p-4"
                        onClick={() => toggleExpand(s.id)}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-xs font-bold text-[var(--color-primary)]">
                            {s.name.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <h4 className="truncate text-sm font-semibold text-[var(--color-text)]">{s.name}</h4>
                            <code className="text-xs text-[var(--color-text-muted)]">{s.admission_number}</code>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {!isExpanded && (
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-[var(--color-text)]">{displayScore(s.total)}</span>
                              <Badge variant={statusVariant}>
                                {s.status === 'COMPLETE' ? 'Done' : 'Draft'}
                              </Badge>
                            </div>
                          )}
                          <ChevronDown
                            size={18}
                            className={`text-[var(--color-text-muted)] transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </div>
                      </div>

                      {isExpanded && (
                        <CardContent className="border-t border-[var(--color-border)] pt-4">
                          <div className="grid grid-cols-2 gap-3">
                            {[
                              { key: 'test_1', label: criteriaLabels.test_1, disabled: isLocked || saving || (gradingStatus && !gradingStatus.ca_open) },
                              { key: 'test_2', label: criteriaLabels.test_2, disabled: isLocked || saving || (gradingStatus && !gradingStatus.ca_open) },
                              { key: 'group_work', label: criteriaLabels.group_work, disabled: isLocked || saving || (gradingStatus && !gradingStatus.ca_open) },
                              { key: 'project_work', label: criteriaLabels.project_work, disabled: isLocked || saving || (gradingStatus && !gradingStatus.ca_open) },
                            ].map(field => (
                              <div key={field.key} className="flex flex-col gap-1">
                                <label className="text-xs font-medium text-[var(--color-text-muted)]">{field.label}</label>
                                <Input
                                  type="number"
                                  value={s.scores[field.key] ?? ''}
                                  onChange={(e) => handleScoreChange(s.id, field.key, e.target.value)}
                                  onClick={(e) => e.stopPropagation()}
                                  disabled={field.disabled}
                                  placeholder="0"
                                />
                              </div>
                            ))}
                            <div className="col-span-2 flex flex-col gap-1">
                              <label className="text-xs font-medium text-[var(--color-text-muted)]">{criteriaLabels.exam_score}</label>
                              <Input
                                type="number"
                                value={s.scores.exam_score ?? ''}
                                onChange={(e) => handleScoreChange(s.id, 'exam_score', e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                disabled={isLocked || saving || (gradingStatus && !gradingStatus.exam_open)}
                                placeholder="Exam Score"
                              />
                            </div>
                          </div>

                          <div className="mt-4 flex items-center justify-between rounded-lg bg-[var(--color-surface-subtle)] px-4 py-2.5 text-sm">
                            <div>
                              <span className="text-xs text-[var(--color-text-muted)]">CA Total: </span>
                              <span className="font-semibold text-[var(--color-text)]">{currentCA.toFixed(1)}</span>
                            </div>
                            <div>
                              <span className="text-xs text-[var(--color-text-muted)]">Grand Total: </span>
                              <span className="font-bold text-[var(--color-primary)]">{displayScore(s.total)}</span>
                            </div>
                          </div>
                        </CardContent>
                      )}
                    </Card>
                  )
                }) : (
                  <EmptyState
                    icon={Search}
                    title="No students found"
                    description="Try adjusting your search query."
                  />
                )}
              </div>
            ) : (
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-left text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        <th className="min-w-[220px] px-4 py-3">Student Identity</th>
                        <th className="px-3 py-3 text-center">{criteriaLabels.test_1} ({criteria?.test_1_max || 15})</th>
                        <th className="px-3 py-3 text-center">{criteriaLabels.group_work} ({criteria?.group_work_max || 15})</th>
                        <th className="px-3 py-3 text-center">{criteriaLabels.test_2} ({criteria?.test_2_max || 15})</th>
                        <th className="px-3 py-3 text-center">{criteriaLabels.project_work} ({criteria?.project_work_max || 15})</th>
                        <th className="px-3 py-3 text-center">CA ({caTotalMax})</th>
                        <th className="px-3 py-3 text-center">{criteriaLabels.exam_score} ({criteria?.exam_max || 100})</th>
                        <th className="px-3 py-3 text-center">Total ({criteria?.total_weight || 100})</th>
                        <th className="px-4 py-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {paginatedStudents.length > 0 ? paginatedStudents.map((s) => {
                        const currentCA = s.isDirty
                          ? (s.caSubtotal || 0)
                          : (toNumber(s.scores.test_1) + toNumber(s.scores.test_2) + toNumber(s.scores.group_work) + toNumber(s.scores.project_work))
                        const statusVariant = s.status === 'COMPLETE' ? 'success' : s.status === 'IN_PROGRESS' ? 'warning' : 'neutral'
                        const statusLabel = s.status === 'COMPLETE' ? 'Complete' : s.status === 'IN_PROGRESS' ? 'In Progress' : 'Empty'

                        return (
                          <tr
                            key={s.id}
                            className={`transition-colors ${
                              s.hasError
                                ? 'bg-rose-500/10'
                                : s.isDirty
                                  ? 'bg-[var(--color-primary-soft)]/30'
                                  : 'hover:bg-[var(--color-surface-subtle)]/50'
                            }`}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-xs font-bold text-[var(--color-primary)]">
                                  {s.name.charAt(0)}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-medium text-[var(--color-text)]">{s.name}</div>
                                  <code className="text-xs text-[var(--color-text-muted)]">{s.admission_number}</code>
                                  {s.hasError && s.errorMessage && (
                                    <div className="mt-1 max-w-[200px] text-[11px] leading-tight text-rose-500">
                                      {s.errorMessage}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            {['test_1', 'group_work', 'test_2', 'project_work'].map(field => (
                              <td key={field} className="px-2 py-2 text-center">
                                <Input
                                  className={`mx-auto h-9 w-20 text-center ${s.isDirty ? 'border-[var(--color-primary)]/60' : ''}`}
                                  type="number"
                                  value={s.scores[field] ?? ''}
                                  onChange={(e) => handleScoreChange(s.id, field, e.target.value)}
                                  disabled={isLocked || saving || (gradingStatus && !gradingStatus.ca_open)}
                                />
                              </td>
                            ))}
                            <td className="px-3 py-2 text-center font-semibold text-[var(--color-text)]">
                              {currentCA.toFixed(1)}
                            </td>
                            <td className="px-2 py-2 text-center">
                              <Input
                                className={`mx-auto h-9 w-24 text-center ${s.isDirty ? 'border-[var(--color-primary)]/60' : ''}`}
                                type="number"
                                value={s.scores.exam_score ?? ''}
                                onChange={(e) => handleScoreChange(s.id, 'exam_score', e.target.value)}
                                disabled={isLocked || saving || (gradingStatus && !gradingStatus.exam_open)}
                              />
                            </td>
                            <td className="px-3 py-2 text-center font-bold text-[var(--color-primary)]">
                              {displayScore(s.total)}
                            </td>
                            <td className="px-4 py-2 text-center">
                              <Badge variant={statusVariant}>{statusLabel}</Badge>
                            </td>
                          </tr>
                        )
                      }) : (
                        <tr>
                          <td colSpan="9" className="px-4 py-12 text-center text-sm text-[var(--color-text-muted)]">
                            No students found matching your search.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </div>

          {totalPages > 1 && (
            <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 sm:flex-row">
              <div className="text-xs text-[var(--color-text-muted)]">
                Showing <strong className="text-[var(--color-text)]">{Math.min(filteredStudents.length, (currentPage - 1) * itemsPerPage + 1)}</strong> -{' '}
                <strong className="text-[var(--color-text)]">{Math.min(filteredStudents.length, currentPage * itemsPerPage)}</strong> of{' '}
                <strong className="text-[var(--color-text)]">{filteredStudents.length}</strong> students
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(prev => prev - 1)}
                >
                  Previous
                </Button>
                <div className="flex items-center gap-1">
                  {[...Array(totalPages)].map((_, i) => (
                    <Button
                      key={i + 1}
                      variant={currentPage === i + 1 ? 'primary' : 'ghost'}
                      size="sm"
                      onClick={() => setCurrentPage(i + 1)}
                    >
                      {i + 1}
                    </Button>
                  ))}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage(prev => prev + 1)}
                >
                  Next
                </Button>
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
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-surface)]/95 px-4 py-3 shadow-lg backdrop-blur">
          <div className="text-xs font-medium">
            {dirtyCount > 0 ? (
              <Badge variant="warning">{dirtyCount} change{dirtyCount !== 1 ? 's' : ''}</Badge>
            ) : (
              <Badge variant="success">All synced</Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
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
              className={!hasSubscriptionFeature('grade_entry_ai') ? 'opacity-75' : ''}
            >
              <Camera size={17} />
            </Button>
            <Button variant="outline" size="icon" onClick={handleMagicFill} disabled={isLocked || saving}>
              <ShieldCheck size={17} />
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSave}
              disabled={saving || dirtyCount === 0 || isLocked}
            >
              {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
              <span>Commit</span>
            </Button>
          </div>
        </div>
      )}

      <Dialog open={premiumUpsellModalOpen} onOpenChange={setPremiumUpsellModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {upsellFeature === 'grade_entry_ai' ? 'Upgrade to Super Intelligence' : 'Upgrade to Convenience Plan'}
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 text-sm text-[var(--color-text-muted)]">
            {upsellFeature === 'grade_entry_ai' ? (
              <>
                <p>
                  The <strong className="text-[var(--color-text)]">AI Grade Capture</strong> feature is not included in your current subscription plan.
                </p>
                <div className="rounded-lg border-l-4 border-emerald-500 bg-[var(--color-surface-subtle)] p-3 text-xs">
                  💡 With AI Grade Capture, you can simply snap a picture of your physical grade sheets, and the AI will instantly extract the handwritten scores and populate this entire grid automatically.
                </div>
                <p>
                  Please contact your school administrator to upgrade to the <strong className="text-[var(--color-text)]">Super Intelligence</strong> package to unlock instant vision grading.
                </p>
              </>
            ) : (
              <>
                <p>
                  The <strong className="text-[var(--color-text)]">Excel Grade Upload</strong> feature is not included in your current subscription plan.
                </p>
                <div className="rounded-lg border-l-4 border-blue-500 bg-[var(--color-surface-subtle)] p-3 text-xs">
                  💡 With Excel Grade Upload, you can download a pre-formatted template, fill it in offline, and upload it to instantly populate grades for the entire class.
                </div>
                <p>
                  Please contact your school administrator to upgrade to the <strong className="text-[var(--color-text)]">Convenience</strong> or <strong className="text-[var(--color-text)]">Super Intelligence</strong> package to unlock bulk offline grading.
                </p>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="primary" onClick={() => setPremiumUpsellModalOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SmartCaptureModal
        isOpen={isSmartCaptureOpen}
        onClose={() => setIsSmartCaptureOpen(false)}
        onDataExtracted={handleSmartCaptureData}
        contextType="grades"
        criteria={criteria}
        expectedStudents={students.map(r => ({ student_id: r.id, name: r.name, admission_number: r.admission_number }))}
      />
    </motion.div>
  )
}
