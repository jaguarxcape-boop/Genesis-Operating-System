import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { motion } from 'framer-motion'
import {
  Plus,
  Save,
  BarChart2,
  Calendar,
  TrendingUp,
  X,
  Zap,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Trash2,
  ChevronUp,
  ChevronDown,
  BookOpen,
  Loader2,
  AlertCircle,
  Search,
  UserX,
  Target,
  Clock,
  Wand2,
  TrendingDown,
  Lock
} from 'lucide-react'
import {
  teacherGetDailyAssessments,
  teacherCreateDailyAssessment,
  teacherDeleteDailyAssessment,
  teacherGetDailyScores,
  teacherSaveDailyScores,
  teacherGetDailyAnalytics,
  teacherRollupDailyScoresToSBA
} from '../../../api/staff/teacher'
import { usePremiumNotification } from '../../../context/PremiumNotificationProvider'
import { useSound } from '../../../hooks/useSound'
import SmartCaptureModal from '../../../components/SmartCapture/SmartCaptureModal'
import { useAuthStore } from '../../../store/authStore'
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
} from '../../../components/ui'
import { pageTransition } from '../../../motion/presets'

// Used when rendering the printable mark sheet into a new document.
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[ch]))

// Canonical daily-test mark sheet layout. Single source of truth: it is shown to
// the teacher in the Smart Capture modal, used to build the print/Excel sheets,
// and sent to the extraction endpoint so the model is told the exact format.
const MARK_SHEET_COLUMNS = ['Admission #', 'Full Name', 'Score']

export default function DailyAssessmentManager({ assignmentId, formId, criteria, isLocked = false }) {
  const { notify } = usePremiumNotification()
  const { play } = useSound()
  const hasSubscriptionFeature = useAuthStore(state => state.hasSubscriptionFeature)
  const activeAssignmentId = assignmentId || formId

  const [loading, setLoading] = useState(true)
  const [scoresLoading, setScoresLoading] = useState(false)
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [assessments, setAssessments] = useState([])
  const [activeAssessmentId, setActiveAssessmentId] = useState(null)
  const [roster, setRoster] = useState([])
  const [maxScore, setMaxScore] = useState(10)
  const [saving, setSaving] = useState(false)
  const [analytics, setAnalytics] = useState(null)

  // Search & keypad focus (Raycast-style unified jump & index)
  const [searchTerm, setSearchTerm] = useState('')
  const [focusedIndex, setFocusedIndex] = useState(0) // index into filteredRoster

  // Snapshot of loaded scores for dirty tracking
  const initialRosterSnapshot = useRef('[]')

  // Sidebar tabs
  const [sidebarTab, setSidebarTab] = useState('action') // 'action' | 'mastery'

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showRollupModal, setShowRollupModal] = useState(false)

  // Smart Capture (AI vision) — same entitlement the main grade grid uses
  const [showSmartCapture, setShowSmartCapture] = useState(false)
  const [showCaptureUpsell, setShowCaptureUpsell] = useState(false)
  const [sheetBusy, setSheetBusy] = useState(false)

  // Create Form State
  const [newTitle, setNewTitle] = useState('')
  const [newType, setNewType] = useState('CLASS_TEST')
  const [newTopic, setNewTopic] = useState('')
  const [newDate, setNewDate] = useState(new Date().toISOString().split('T')[0])
  const [newMaxScore, setNewMaxScore] = useState(10)
  const [newTargetSba, setNewTargetSba] = useState('test_1')

  // Roll-up Form State
  const [selectedForRollup, setSelectedForRollup] = useState([])
  const [rollupTargetCol, setRollupTargetCol] = useState('test_1')
  const [rollupMethod, setRollupMethod] = useState('AVERAGE')
  const [rollupBestN, setRollupBestN] = useState(3)
  const [rollupTargetWeight, setRollupTargetWeight] = useState(20)
  const [rollingUp, setRollingUp] = useState(false)

  const inputRefs = useRef([])
  const searchRef = useRef(null)

  // ── Dirty Tracking (Draft Telemetry) ──────────────────────
  const { isDirty, unsavedCount } = useMemo(() => {
    try {
      const initial = JSON.parse(initialRosterSnapshot.current || '[]')
      const initialMap = new Map(initial.map(item => [item.id, item]))
      let count = 0
      roster.forEach(st => {
        const init = initialMap.get(st.student_id)
        if (!init) {
          if (st.score !== null && st.score !== '' || st.is_absent) count++
        } else {
          const scoreChanged = String(st.score ?? '') !== String(init.score ?? '')
          const absentChanged = Boolean(st.is_absent) !== Boolean(init.is_absent)
          if (scoreChanged || absentChanged) {
            count++
          }
        }
      })
      return { isDirty: count > 0, unsavedCount: count }
    } catch (e) {
      return { isDirty: false, unsavedCount: 0 }
    }
  }, [roster])

  // ── Filtered Roster (Raycast instant search) ──────────────
  const filteredRoster = useMemo(() => {
    if (!searchTerm.trim()) return roster.map((s, i) => ({ ...s, _originalIndex: i }))
    const q = searchTerm.toLowerCase()
    return roster
      .map((s, i) => ({ ...s, _originalIndex: i }))
      .filter(s =>
        (s.student_name || '').toLowerCase().includes(q) ||
        (s.admission_number || '').toLowerCase().includes(q)
      )
  }, [roster, searchTerm])

  // Reset focus to top match when search changes
  useEffect(() => {
    setFocusedIndex(0)
  }, [searchTerm])

  // ── Live Calculation from local state ─────────────────────
  const liveStats = useMemo(() => {
    const scoredStudents = roster.filter(s => !s.is_absent && s.score !== null && s.score !== '' && !isNaN(Number(s.score)))
    if (scoredStudents.length === 0) return null

    const validScores = scoredStudents.map(s => Number(s.score))
    const sum = validScores.reduce((acc, v) => acc + v, 0)
    const avg = sum / validScores.length
    const avgPct = maxScore > 0 ? (avg / maxScore) * 100 : 0
    const top = Math.max(...validScores)
    const low = Math.min(...validScores)

    let mastery = 'CRITICAL'
    if (avgPct >= 70) mastery = 'MASTERED'
    else if (avgPct >= 40) mastery = 'DEVELOPING'

    const buckets = {
      '80% - 100% (High Mastery)': 0,
      '60% - 79% (Proficient)': 0,
      '40% - 59% (Developing)': 0,
      'Below 40% (Remedial)': 0,
    }
    scoredStudents.forEach(s => {
      const pct = maxScore > 0 ? (Number(s.score) / maxScore) * 100 : 0
      if (pct >= 80) buckets['80% - 100% (High Mastery)']++
      else if (pct >= 60) buckets['60% - 79% (Proficient)']++
      else if (pct >= 40) buckets['40% - 59% (Developing)']++
      else buckets['Below 40% (Remedial)']++
    })

    const struggling = scoredStudents.filter(s => {
      const pct = maxScore > 0 ? (Number(s.score) / maxScore) * 100 : 0
      return pct < 50
    }).map(s => ({
      id: s.student_id,
      name: s.student_name,
      score: Number(s.score)
    }))

    // Live pacing recommendation
    let pacing = null
    if (avgPct >= 70) {
      pacing = {
        status: 'ADVANCE',
        label: 'Ready to Advance',
        review_minutes: 2,
        action_message: `Class comprehension is strong (${Math.round(avgPct)}%). Safe to advance to next topic; take 2 minutes for starter recap.`
      }
    } else if (avgPct >= 40) {
      pacing = {
        status: 'REVIEW_STARTER',
        label: '5–8 Min Starter Review Needed',
        review_minutes: 6,
        action_message: `Moderate comprehension (${Math.round(avgPct)}%). Spend 5–8 minutes reviewing core problem areas on the board before new concept.`
      }
    } else {
      pacing = {
        status: 'RETEACH_FULL',
        label: 'Do Not Advance — Full Board Review',
        review_minutes: 15,
        action_message: `High friction detected (${Math.round(avgPct)}%). Do not introduce new topic today; work through test questions on the board for 15 minutes.`
      }
    }

    return {
      total_assessed: scoredStudents.length,
      absent_count: roster.filter(s => s.is_absent).length,
      average_score: Math.round(avg * 10) / 10,
      average_percentage: Math.round(avgPct * 10) / 10,
      highest_score: top,
      lowest_score: low,
      mastery_level: mastery,
      distribution: buckets,
      struggling_students: struggling,
      pacing_recommendation: pacing,
      absentees: roster.filter(s => s.is_absent).map(s => ({ id: s.student_id, name: s.student_name, admission_number: s.admission_number })),
      isLive: true
    }
  }, [roster, maxScore])

  const displayAnalytics = liveStats || analytics

  // Load assessments
  useEffect(() => {
    if (!activeAssignmentId) return
    loadAssessments()
  }, [activeAssignmentId])

  // Load scores & analytics when active assessment changes
  useEffect(() => {
    if (!activeAssessmentId) return
    loadScoresAndAnalytics(activeAssessmentId)
  }, [activeAssessmentId])

  const loadAssessments = async () => {
    try {
      setLoading(true)
      const data = await teacherGetDailyAssessments(activeAssignmentId)
      const list = Array.isArray(data) ? data : (data?.results || [])
      setAssessments(list)
      if (list.length > 0 && !activeAssessmentId) {
        setActiveAssessmentId(list[0].id)
      }
    } catch (err) {
      console.error("Failed to load daily assessments", err)
      notify({ type: 'error', title: 'Error', message: 'Failed to load daily tests.' })
    } finally {
      setLoading(false)
    }
  }

  const loadScoresAndAnalytics = async (assessmentId) => {
    try {
      setScoresLoading(true)
      const [scoresData, analyticsData] = await Promise.all([
        teacherGetDailyScores(assessmentId),
        teacherGetDailyAnalytics(assessmentId)
      ])

      if (scoresData?.students) {
        setRoster(scoresData.students)
        setMaxScore(scoresData.max_score || 10)
        initialRosterSnapshot.current = JSON.stringify(
          scoresData.students.map(s => ({
            id: s.student_id,
            score: s.score,
            is_absent: s.is_absent
          }))
        )
      }
      setAnalytics(analyticsData)
    } catch (err) {
      console.error("Failed to load scores/analytics", err)
    } finally {
      setScoresLoading(false)
    }
  }

  // Handle score change in the rapid table
  const handleScoreChange = (originalIndex, value) => {
    setRoster(prev => {
      const next = [...prev]
      next[originalIndex] = { ...next[originalIndex], score: value === '' ? null : Number(value) }
      return next
    })
  }

  const handleAbsentToggle = (originalIndex) => {
    setRoster(prev => {
      const next = [...prev]
      const currentAbsent = next[originalIndex].is_absent
      next[originalIndex] = {
        ...next[originalIndex],
        is_absent: !currentAbsent,
        score: !currentAbsent ? null : next[originalIndex].score
      }
      return next
    })
  }

  // Keyboard navigation: Enter or Down Arrow moves focus to next student
  const handleKeyDown = (e, filteredIdx) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault()
      const nextIdx = filteredIdx + 1
      if (nextIdx < filteredRoster.length && inputRefs.current[nextIdx]) {
        setFocusedIndex(nextIdx)
        inputRefs.current[nextIdx].focus()
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      const prevIdx = filteredIdx - 1
      if (prevIdx >= 0 && inputRefs.current[prevIdx]) {
        setFocusedIndex(prevIdx)
        inputRefs.current[prevIdx].focus()
      }
    }
  }

  // Quick-Tap Keypad Actions
  const handleKeypadTap = useCallback((value) => {
    if (filteredRoster.length === 0) return
    const currentFocused = Math.min(focusedIndex, filteredRoster.length - 1)
    const originalIdx = filteredRoster[currentFocused]._originalIndex

    if (value === 'ABS') {
      handleAbsentToggle(originalIdx)
    } else if (value === 'CLR') {
      handleScoreChange(originalIdx, '')
    } else {
      handleScoreChange(originalIdx, value)
    }

    // Auto-advance to next student and scroll into view
    const nextFocused = currentFocused + 1
    if (nextFocused < filteredRoster.length) {
      setFocusedIndex(nextFocused)
      setTimeout(() => {
        if (inputRefs.current[nextFocused]) {
          inputRefs.current[nextFocused].focus()
          inputRefs.current[nextFocused].scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        }
      }, 40)
    }
  }, [filteredRoster, focusedIndex])

  // Navigate student focus manually (Prev/Next)
  const handleNavigateFocus = useCallback((delta) => {
    if (filteredRoster.length === 0) return
    const nextIdx = Math.max(0, Math.min(filteredRoster.length - 1, focusedIndex + delta))
    setFocusedIndex(nextIdx)
    setTimeout(() => {
      if (inputRefs.current[nextIdx]) {
        inputRefs.current[nextIdx].focus()
        inputRefs.current[nextIdx].scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      }
    }, 40)
  }, [filteredRoster.length, focusedIndex])

  // Handle step score bump (+1, +5)
  const handleScoreBump = useCallback((delta) => {
    if (filteredRoster.length === 0) return
    const currentFocused = Math.min(focusedIndex, filteredRoster.length - 1)
    const st = filteredRoster[currentFocused]
    const originalIdx = st._originalIndex
    const currentScore = Number(st.score || 0)
    const nextScore = Math.max(0, Math.min(maxScore, currentScore + delta))
    handleScoreChange(originalIdx, nextScore)
  }, [filteredRoster, focusedIndex, maxScore])

  // Quick batch utilities
  const handleSetAllMax = () => {
    setRoster(prev => prev.map(s => s.is_absent ? s : { ...s, score: maxScore }))
    notify({ type: 'info', title: 'Quick Fill', message: `All present students set to ${maxScore}.` })
  }

  const handleSetAllMedian = () => {
    const median = Math.round(maxScore * 0.7)
    setRoster(prev => prev.map(s => s.is_absent ? s : { ...s, score: median }))
    notify({ type: 'info', title: 'Quick Fill', message: `All present students set to ${median} (70% baseline).` })
  }

  const handleClearAll = () => {
    setRoster(prev => prev.map(s => ({ ...s, score: null })))
  }

  // Save scores
  const handleSaveScores = async () => {
    if (!activeAssessmentId) return
    try {
      setSaving(true)
      const payload = roster.map(s => ({
        student_id: s.student_id,
        score: s.score,
        is_absent: s.is_absent,
        quick_note: ''
      }))

      await teacherSaveDailyScores(activeAssessmentId, payload)
      notify({ type: 'success', title: 'Saved', message: 'Daily test scores saved successfully!' })
      
      initialRosterSnapshot.current = JSON.stringify(
        roster.map(s => ({
          id: s.student_id,
          score: s.score,
          is_absent: s.is_absent
        }))
      )

      loadScoresAndAnalytics(activeAssessmentId)
      loadAssessments()
    } catch (err) {
      console.error("Save scores failed", err)
      notify({ type: 'error', title: 'Save Failed', message: err.message || 'Could not save scores.' })
    } finally {
      setSaving(false)
    }
  }

  // Create assessment
  const handleCreateAssessment = async (e) => {
    e.preventDefault()
    if (!newTitle.trim()) {
      notify({ type: 'warning', title: 'Required', message: 'Please provide a test title.' })
      return
    }

    try {
      setCreating(true)
      const payload = {
        subject_assignment: activeAssignmentId,
        term: criteria?.term || 1,
        title: newTitle.trim(),
        assessment_type: newType,
        topic: newTopic.trim(),
        date_administered: newDate,
        max_score: Number(newMaxScore),
        target_sba_component: newTargetSba
      }

      const created = await teacherCreateDailyAssessment(payload)
      notify({ type: 'success', title: 'Created', message: `Created "${created.title}".` })
      setShowCreateModal(false)
      setNewTitle('')
      setNewTopic('')
      await loadAssessments()
      setActiveAssessmentId(created.id)
    } catch (err) {
      console.error("Create assessment error", err)
      notify({ type: 'error', title: 'Creation Failed', message: err.message || 'Could not create assessment.' })
    } finally {
      setCreating(false)
    }
  }

  // Delete assessment
  const handleDeleteAssessment = async (id, title) => {
    if (!window.confirm(`Are you sure you want to delete "${title}"? This cannot be undone.`)) return
    try {
      setDeleting(true)
      await teacherDeleteDailyAssessment(id)
      notify({ type: 'info', title: 'Deleted', message: `Deleted assessment "${title}".` })
      setActiveAssessmentId(null)
      loadAssessments()
    } catch (err) {
      notify({ type: 'error', title: 'Delete Failed', message: err.message || 'Failed to delete.' })
    } finally {
      setDeleting(false)
    }
  }

  // Roll-up to official SBA
  const handleRollup = async () => {
    if (selectedForRollup.length === 0) {
      notify({ type: 'warning', title: 'Select Tests', message: 'Please check at least one test to roll up.' })
      return
    }

    try {
      setRollingUp(true)
      const payload = {
        assessment_ids: selectedForRollup,
        target_component: rollupTargetCol,
        method: rollupMethod,
        best_n_count: Number(rollupBestN),
        target_max_weight: Number(rollupTargetWeight)
      }

      const res = await teacherRollupDailyScoresToSBA(payload)
      notify({
        type: 'success',
        title: 'SBA Updated!',
        message: `Pushed marks for ${res.updated_count} students into ${rollupTargetCol.toUpperCase()}!`
      })
      setShowRollupModal(false)
    } catch (err) {
      console.error("Rollup error", err)
      notify({ type: 'error', title: 'Roll-up Failed', message: err.message || 'Could not push to SBA.' })
    } finally {
      setRollingUp(false)
    }
  }

  const activeAssessment = assessments.find(a => a.id === activeAssessmentId)

  // The quick-tap rail only exists when the roster is actually gradeable.
  const showQuickTapRail = !isLocked && roster.length > 0

  // ── Keypad Button List ────────────────────────────────────
  const isHighMaxScore = maxScore > 15

  const keypadButtons = useMemo(() => {
    if (maxScore <= 15) {
      const buttons = []
      for (let i = 0; i <= maxScore; i++) {
        buttons.push(i)
      }
      return buttons
    } else {
      const milestones = new Set([0, 5, 10, 15, 20])
      if (maxScore > 20) {
        milestones.add(Math.round(maxScore * 0.5))
        milestones.add(Math.round(maxScore * 0.75))
        milestones.add(maxScore)
      } else {
        milestones.add(maxScore)
      }
      return Array.from(milestones).filter(n => n <= maxScore).sort((a, b) => a - b)
    }
  }, [maxScore])

  // ═════════════════════════════════════════════════════════════════════════
  //  SMART CAPTURE — AI extraction of the handwritten mark sheet
  // ═════════════════════════════════════════════════════════════════════════
  const hasCaptureAccess = hasSubscriptionFeature('grade_entry_ai')

  // Tells the extraction endpoint the exact layout to look for. Sent verbatim
  // (the backend sanitises + caps it) and rendered in the modal's format card.
  const captureTemplateHint = useMemo(() => (
    'The sheet has exactly 3 columns, in this order: "Admission #", "Full Name", "Score". '
    + 'Row 1 is a title line naming the test and its maximum score. Row 2 holds Date, Type and '
    + 'Topic. Row 3 is the column header row. Every row below the header is one student. '
    + `Read the score from the "Score" column, which is marked out of ${maxScore}. `
    + 'A blank Score cell means the student was absent or not yet marked - omit that student '
    + 'entirely instead of returning 0. Match every student using the "Admission #" column.'
  ), [maxScore])

  // Only the FULL roster is sent: the backend drops any row whose student_id is
  // not in this list, which is what keeps stray names out of the marksheet.
  const captureExpectedStudents = useMemo(() => roster.map(r => ({
    student_id: r.student_id,
    name: r.student_name,
    admission_number: r.admission_number
  })), [roster])

  // `score` is the one field the endpoint accepts for a single-column sheet, so the
  // label names the active test and the AI returns { student_id, score }.
  const captureCriteria = useMemo(() => (
    activeAssessment
      ? { labels: { score: `${activeAssessment.title} (/${maxScore})` } }
      : undefined
  ), [activeAssessment, maxScore])

  // Mark sheet rows, in the roster's own order (surname-alphabetical, straight
  // from the API) so the printed sheet matches the students on screen.
  const markSheetRows = useMemo(() => roster.map((s, i) => ({
    index: i + 1,
    admission: s.admission_number || '',
    name: s.student_name || '',
    score: s.score ?? '',
    isAbsent: Boolean(s.is_absent)
  })), [roster])

  const handleCapturedScores = useCallback((rows) => {
    setShowSmartCapture(false)

    if (!Array.isArray(rows) || rows.length === 0) {
      notify({ type: 'warning', title: 'Nothing Found', message: 'No scores were recognised. Try a clearer photo.' })
      return
    }

    const byStudentId = new Map(rows.map(r => [String(r.student_id), r]))
    let applied = 0
    let clamped = 0

    // Built outside the state updater so the counters stay pure (updaters run
    // twice in React StrictMode) — same review-then-save flow as Excel import.
    const next = roster.map(st => {
      const hit = byStudentId.get(String(st.student_id))
      if (!hit) return st                       // blank cells / absentees untouched
      const raw = Number(hit.score ?? hit.exam_score)
      if (!Number.isFinite(raw)) return st
      let value = Math.round(raw * 10) / 10     // the model may return 0.5 steps
      if (value < 0) value = 0
      if (value > maxScore) { value = maxScore; clamped += 1 }
      applied += 1
      return { ...st, score: value, is_absent: false }
    })

    if (applied === 0) {
      notify({
        type: 'warning',
        title: 'No Matches',
        message: 'No recognised student matched this class list. Check the admission numbers.'
      })
      return
    }

    setRoster(next)
    const unmatched = rows.length - applied
    notify({
      type: 'success',
      title: 'Scores Captured',
      message: `${applied} student${applied === 1 ? '' : 's'} filled in`
        + `${clamped ? ` (${clamped} capped at ${maxScore})` : ''}`
        + `${unmatched > 0 ? `, ${unmatched} row${unmatched === 1 ? '' : 's'} unmatched` : ''}. `
        + 'Review, then Save Marks.'
    })
  }, [roster, maxScore, notify])

  // ── Mark sheet artefacts (blank, for handwriting or typing) ───────────────
  const buildMarkSheetAoa = useCallback(() => {
    if (!activeAssessment) return []
    const typeLabel = (activeAssessment.assessment_type || '').replace(/_/g, ' ')
    return [
      [`${activeAssessment.title} — Daily Test Mark Sheet`],
      [`Date: ${activeAssessment.date_administered}`, `Type: ${typeLabel}`, `Maximum: ${maxScore}`],
      [],
      [...MARK_SHEET_COLUMNS],
      ...markSheetRows.map(r => [r.admission, r.name, ''])
    ]
  }, [activeAssessment, maxScore, markSheetRows])

  const handleDownloadMarkSheet = async () => {
    if (!activeAssessment) return
    try {
      setSheetBusy(true)
      const XLSX = await import('xlsx')   // lazy: keeps xlsx out of the main chunk
      const writer = XLSX.default || XLSX  // CJS interop: namespace vs default
      const ws = writer.utils.aoa_to_sheet(buildMarkSheetAoa())
      ws['!cols'] = [{ wch: 18 }, { wch: 34 }, { wch: 12 }]
      const wb = writer.utils.book_new()
      writer.utils.book_append_sheet(wb, ws, 'Mark Sheet')
      const safeTitle = activeAssessment.title.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '')
      writer.writeFile(wb, `Marksheet_${safeTitle || 'Test'}_${activeAssessment.date_administered}.xlsx`)
      notify({ type: 'success', title: 'Sheet Downloaded', message: 'Print or fill it in, then use Smart Capture.' })
    } catch (err) {
      console.error('Mark sheet export failed', err)
      notify({ type: 'error', title: 'Export Failed', message: 'Could not build the mark sheet.' })
    } finally {
      setSheetBusy(false)
    }
  }

  const handlePrintMarkSheet = () => {
    if (!activeAssessment) return
    const win = window.open('', '_blank', 'width=920,height=1100')
    if (!win) {
      notify({ type: 'warning', title: 'Pop-up Blocked', message: 'Allow pop-ups to print the mark sheet.' })
      return
    }
    const rowsHtml = markSheetRows.map(r => `
      <tr>
        <td class="idx">${r.index}</td>
        <td class="adm">${escapeHtml(r.admission)}</td>
        <td class="name">${escapeHtml(r.name)}</td>
        <td class="score"></td>
      </tr>`).join('')
    const typeLabel = escapeHtml((activeAssessment.assessment_type || '').replace(/_/g, ' '))

    win.document.write(`<!doctype html>
<html><head><meta charset="utf-8" />
<title>${escapeHtml(activeAssessment.title)} — Mark Sheet</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 24px; }
  header { display: flex; justify-content: space-between; align-items: flex-end;
           border-bottom: 2px solid #0f172a; padding-bottom: 8px; }
  h1 { font-size: 17px; margin: 0; }
  .meta { font-size: 11px; color: #475569; margin-top: 4px; }
  .maxbox { border: 2px solid #0f172a; border-radius: 6px; padding: 4px 10px;
            font-size: 12px; font-weight: 700; white-space: nowrap; }
  .rules { font-size: 11px; color: #475569; margin: 10px 0 14px; line-height: 1.5; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #1a365d; color: #fff; font-size: 11px; text-align: left;
       padding: 7px 8px; border: 1px solid #1a365d; }
  td { border: 1px solid #94a3b8; padding: 8px; font-size: 12px; }
  tr { height: 30px; }
  .idx { width: 34px; text-align: center; color: #64748b; }
  .adm { width: 132px; color: #475569; }
  th.score, td.score { width: 120px; }
  footer { margin-top: 14px; font-size: 10px; color: #94a3b8; }
  @media print { body { margin: 12mm; } }
</style></head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(activeAssessment.title)}</h1>
      <div class="meta">
        ${escapeHtml(activeAssessment.subject_name || '')}${activeAssessment.form_name ? ' · ' + escapeHtml(activeAssessment.form_name) : ''}
        · ${escapeHtml(activeAssessment.date_administered)} · ${typeLabel}
      </div>
    </div>
    <div class="maxbox">Score out of ${escapeHtml(maxScore)}</div>
  </header>
  <div class="rules">
    Write the score in the <strong>Score</strong> column. Decimals are allowed. Leave the cell
    <strong>blank</strong> if a student was absent or is not being marked — do not write 0.
  </div>
  <table>
    <thead><tr>
      <th class="idx">#</th>
      <th>${escapeHtml(MARK_SHEET_COLUMNS[0])}</th>
      <th>${escapeHtml(MARK_SHEET_COLUMNS[1])}</th>
      <th class="score">${escapeHtml(MARK_SHEET_COLUMNS[2])}</th>
    </tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <footer>Generated by Genesis OS · photograph this sheet and use Smart Capture to record the marks.</footer>
</body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 250)
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  TERM PULSE — statistics derived from the assessment list (no extra request)
  // ══════════════════════════════════════════════════════════════════════════
  const termStats = useMemo(() => {
    const tests = assessments.length
    const marksRecorded = assessments.reduce((sum, a) => sum + (a.scores_count || 0), 0)
    const awaiting = assessments.filter(a => !a.scores_count)

    // Chronological (the API returns newest-first), scored and %-normalised.
    const perTest = [...assessments]
      .sort((a, b) => String(a.date_administered).localeCompare(String(b.date_administered)))
      .filter(a => a.average_score !== null && a.average_score !== undefined && Number(a.max_score) > 0)
      .map(a => ({
        id: a.id,
        title: a.title,
        date: a.date_administered,
        pct: (Number(a.average_score) / Number(a.max_score)) * 100,
        captured: a.scores_count || 0
      }))

    // Weight each test by how many students it actually captured.
    const capturedWeight = perTest.reduce((s, t) => s + t.captured, 0)
    const classAverage = capturedWeight > 0
      ? perTest.reduce((s, t) => s + t.pct * t.captured, 0) / capturedWeight
      : null

    // Momentum: mean of the older half of the term vs the newer half.
    let trend = null
    if (perTest.length >= 4) {
      const mid = Math.floor(perTest.length / 2)
      const mean = arr => arr.reduce((s, t) => s + t.pct, 0) / arr.length
      trend = { delta: mean(perTest.slice(mid)) - mean(perTest.slice(0, mid)) }
    }

    const best = perTest.length ? perTest.reduce((a, b) => (b.pct > a.pct ? b : a)) : null
    const focus = perTest.length ? perTest.reduce((a, b) => (b.pct < a.pct ? b : a)) : null

    const dates = assessments.map(a => a.date_administered).filter(Boolean).sort()
    const lastDate = dates.length ? dates[dates.length - 1] : null
    const daysSinceLast = lastDate
      ? Math.max(0, Math.floor((Date.now() - new Date(`${lastDate}T00:00:00`).getTime()) / 86400000))
      : null
    const weekAgo = new Date(Date.now() - 6 * 86400000).toISOString().split('T')[0]
    const thisWeek = assessments.filter(a => String(a.date_administered) >= weekAgo).length

    const typeMix = assessments.reduce((acc, a) => {
      const key = a.assessment_type || 'CLASS_TEST'
      acc[key] = (acc[key] || 0) + 1
      return acc
    }, {})
    const mappedToSba = assessments.filter(a => a.target_sba_component).length

    return {
      tests, marksRecorded, awaiting, classAverage, trend, best, focus,
      lastDate, daysSinceLast, thisWeek, typeMix, mappedToSba, perTest
    }
  }, [assessments])

  const formatPct = (value) => (value === null || value === undefined ? '—' : `${Math.round(value)}%`)

  if (loading) {
    return (
      <div className="flex flex-col gap-4 py-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    )
  }

  const getPacingTone = (status) => {
    if (status === 'ADVANCE') return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    if (status === 'REVIEW_STARTER') return 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
    return 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
  }

  const getPacingEmoji = (status) => {
    if (status === 'ADVANCE') return '🟢'
    if (status === 'REVIEW_STARTER') return '🟡'
    return '🔴'
  }

  const selectClass =
    'flex h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/40 disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <motion.div {...pageTransition} className="flex flex-col gap-5">
      {/* ── Top Header Bar ── */}
      <Card>
        <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <Zap size={22} />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[var(--color-text)]">
                Daily Classroom Assessments
              </h2>
              <p className="mt-0.5 text-sm text-[var(--color-text-muted)]">
                Administer rapid quizzes, track immediate topic mastery, and push aggregates directly into official SBA.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                play('tap')
                if (hasCaptureAccess) setShowSmartCapture(true)
                else setShowCaptureUpsell(true)
              }}
              disabled={isLocked || !activeAssessment || scoresLoading}
              title={
                !activeAssessment
                  ? 'Select a daily test first'
                  : isLocked
                    ? 'The grading window is closed'
                    : hasCaptureAccess
                      ? 'Photograph the mark sheet — AI fills in the scores'
                      : 'Smart Capture (Premium Required)'
              }
            >
              <Wand2 size={15} />
              <span>Smart Capture</span>
              {!hasCaptureAccess && <Lock size={12} className="text-[var(--color-text-muted)]" />}
            </Button>

            {assessments.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  play('tap')
                  setSelectedForRollup(assessments.map(a => a.id))
                  setShowRollupModal(true)
                }}
              >
                <FileSpreadsheet size={15} />
                <span>Push to Official SBA</span>
              </Button>
            )}

            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                play('tap')
                setShowCreateModal(true)
              }}
              disabled={isLocked}
            >
              <Plus size={15} />
              <span>New Daily Test</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ── Term Pulse ── */}
      {assessments.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <Card>
              <CardContent className="flex flex-col gap-1 p-4">
                <span className="text-2xl font-bold text-[var(--color-text)]">{termStats.tests}</span>
                <span className="text-xs font-semibold text-[var(--color-text)]">Tests Recorded</span>
                <span className="text-[11px] text-[var(--color-text-muted)]">{termStats.thisWeek} in the last 7 days</span>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex flex-col gap-1 p-4">
                <span className="text-2xl font-bold text-[var(--color-text)]">{termStats.marksRecorded}</span>
                <span className="text-xs font-semibold text-[var(--color-text)]">Marks Captured</span>
                <span className="text-[11px] text-[var(--color-text-muted)]">of {termStats.tests * roster.length} possible</span>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex flex-col gap-1 p-4">
                <div className="flex items-center gap-1.5">
                  <span className="text-2xl font-bold text-[var(--color-text)]">{formatPct(termStats.classAverage)}</span>
                  {termStats.trend && (
                    <Badge variant={termStats.trend.delta >= 0 ? 'success' : 'danger'} className="gap-0.5 text-[10px]">
                      {termStats.trend.delta >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                      {Math.abs(Math.round(termStats.trend.delta))}%
                    </Badge>
                  )}
                </div>
                <span className="text-xs font-semibold text-[var(--color-text)]">Class Average</span>
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  across {termStats.perTest.length} scored test{termStats.perTest.length === 1 ? '' : 's'}
                </span>
              </CardContent>
            </Card>

            <button
              type="button"
              onClick={() => { if (termStats.awaiting.length) setActiveAssessmentId(termStats.awaiting[0].id) }}
              disabled={termStats.awaiting.length === 0}
              title={termStats.awaiting.length ? `Open "${termStats.awaiting[0].title}"` : 'Every test has marks'}
              className={`rounded-xl border p-4 text-left transition-colors ${
                termStats.awaiting.length
                  ? 'cursor-pointer border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/15'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)]'
              }`}
            >
              <div className="text-2xl font-bold text-[var(--color-text)]">{termStats.awaiting.length}</div>
              <div className="mt-1 text-xs font-semibold text-[var(--color-text)]">Awaiting Marks</div>
              <div className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                {termStats.awaiting.length ? 'click to open the first' : 'all tests marked'}
              </div>
            </button>

            <Card>
              <CardContent className="flex flex-col gap-1 p-4">
                <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{formatPct(termStats.best?.pct)}</span>
                <span className="text-xs font-semibold text-[var(--color-text)]">Strongest Test</span>
                <span className="truncate text-[11px] text-[var(--color-text-muted)]" title={termStats.best?.title || ''}>
                  {termStats.best?.title || '—'}
                </span>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex flex-col gap-1 p-4">
                <span className="text-2xl font-bold text-rose-600 dark:text-rose-400">{formatPct(termStats.focus?.pct)}</span>
                <span className="text-xs font-semibold text-[var(--color-text)]">Needs Attention</span>
                <span className="truncate text-[11px] text-[var(--color-text-muted)]" title={termStats.focus?.title || ''}>
                  {termStats.focus?.title || '—'}
                </span>
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-wrap items-center gap-2 px-1 text-xs text-[var(--color-text-muted)]">
            <span>
              {termStats.daysSinceLast === null
                ? 'No tests recorded yet'
                : termStats.daysSinceLast === 0
                  ? 'Last test: today'
                  : `Last test: ${termStats.daysSinceLast} day${termStats.daysSinceLast === 1 ? '' : 's'} ago`}
            </span>
            <span>·</span>
            <span>{termStats.mappedToSba} of {termStats.tests} mapped to official SBA</span>
            <span>·</span>
            {Object.entries(termStats.typeMix).map(([type, count]) => (
              <Badge key={type} variant="neutral" className="text-[11px] capitalize">
                {type.replace(/_/g, ' ').toLowerCase()} · {count}
              </Badge>
            ))}
          </div>
        </div>
      )}

      {/* ── Test Selector Strip ── */}
      {assessments.length > 0 ? (
        <div className="flex gap-3 overflow-x-auto pb-1">
          {assessments.map(a => {
            const isActive = a.id === activeAssessmentId
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  play('tap')
                  setActiveAssessmentId(a.id)
                }}
                className={`flex min-w-[220px] shrink-0 flex-col gap-2 rounded-xl border p-3.5 text-left transition-all ${
                  isActive
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/50 shadow-sm'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)]/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="line-clamp-1 text-sm font-semibold text-[var(--color-text)]">{a.title}</span>
                  <Badge variant={isActive ? 'primary' : 'neutral'} className="shrink-0 text-[10px]">
                    {a.assessment_type?.replace('_', ' ') || 'TEST'}
                  </Badge>
                </div>
                {a.topic ? (
                  <div className="truncate text-xs text-[var(--color-text-muted)]" title={a.topic}>
                    Topic: {a.topic}
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                    <Calendar size={12} />
                    <span>{a.date_administered}</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                  <span>Max: {a.max_score}</span>
                  {a.average_score !== null && (
                    <span>
                      Avg: <strong className="text-[var(--color-text)]">{a.average_score}</strong>
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="p-8">
            <EmptyState
              icon={BookOpen}
              title="No Daily Tests Recorded Yet"
              description="Administer quick quizzes or daily exercises and record them here in seconds."
              action={
                <Button variant="primary" onClick={() => setShowCreateModal(true)} disabled={isLocked}>
                  <Plus size={16} />
                  <span>Create Your First Test</span>
                </Button>
              }
            />
          </CardContent>
        </Card>
      )}

      {/* ── Workspace Grid: Marks Entry + Action Deck ── */}
      {activeAssessment && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Left Side: Rapid Marks Table + Sticky Quick-Tap Rail */}
          <Card className="xl:col-span-8">
            <CardContent className="flex flex-col gap-4 p-4 sm:p-5">
              {/* Filter & Quick Action Bar */}
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative flex-1">
                  <Search
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                  />
                  <Input
                    ref={searchRef}
                    type="text"
                    placeholder="Type student name or ID to jump directly..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 pr-20"
                  />
                  {searchTerm ? (
                    <button
                      type="button"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                      onClick={() => setSearchTerm('')}
                      title="Clear search"
                    >
                      <X size={14} />
                    </button>
                  ) : (
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-[var(--color-text-muted)]">
                      {roster.length} Students
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" onClick={handleSetAllMedian} disabled={scoresLoading || isLocked} title="Set 70% baseline for all">
                    Set All {Math.round(maxScore * 0.7)}
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleSetAllMax} disabled={scoresLoading || isLocked} title="Set max marks for all">
                    Set All {maxScore}
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleClearAll} disabled={scoresLoading || isLocked}>
                    Clear
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleSaveScores}
                    disabled={saving || isLocked || scoresLoading}
                    title={isDirty ? `${unsavedCount} unsaved change(s)` : 'All changes saved'}
                  >
                    {saving ? <Loader2 className="animate-spin" size={14} /> : <Save size={14} />}
                    <span>{saving ? 'Saving...' : isDirty ? `Save Marks (${unsavedCount})` : 'Save Marks'}</span>
                  </Button>
                </div>
              </div>

              <div className={showQuickTapRail ? 'grid grid-cols-1 gap-4 lg:grid-cols-12' : ''}>
                <div className={showQuickTapRail ? 'lg:col-span-8' : ''}>
                  {scoresLoading ? (
                    <div className="flex flex-col items-center justify-center gap-3 py-12 text-sm text-[var(--color-text-muted)]">
                      <Loader2 className="animate-spin text-[var(--color-primary)]" size={26} />
                      <span>Loading marksheet...</span>
                    </div>
                  ) : roster.length === 0 ? (
                    <EmptyState
                      icon={AlertCircle}
                      title="No active students found"
                      description="No active students found in this class."
                    />
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-[var(--color-border)]">
                      <table className="w-full border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-left text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                            <th className="w-12 px-3 py-2.5">#</th>
                            <th className="px-3 py-2.5">Student Name</th>
                            <th className="w-28 px-3 py-2.5">Score</th>
                            <th className="w-20 px-3 py-2.5 text-center">Abs</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--color-border)]">
                          {filteredRoster.map((st, filteredIdx) => {
                            const originalIdx = st._originalIndex
                            const isExceeded = st.score !== null && st.score > maxScore
                            const isFocused = filteredIdx === focusedIndex

                            return (
                              <tr
                                key={st.student_id}
                                className={
                                  isFocused
                                    ? 'bg-[var(--color-primary-soft)]/35'
                                    : 'hover:bg-[var(--color-surface-subtle)]/50'
                                }
                              >
                                <td className="px-3 py-2.5 text-xs text-[var(--color-text-muted)]">{originalIdx + 1}</td>
                                <td className="px-3 py-2.5">
                                  <div className="font-medium text-[var(--color-text)]">{st.student_name}</div>
                                  <div className="text-xs text-[var(--color-text-muted)]">{st.admission_number}</div>
                                </td>
                                <td className="px-3 py-2">
                                  <Input
                                    ref={el => { inputRefs.current[filteredIdx] = el }}
                                    type="number"
                                    step="0.5"
                                    min="0"
                                    max={maxScore}
                                    className={`h-9 w-24 text-center ${isExceeded ? 'border-rose-500 text-rose-500' : ''}`}
                                    value={st.score ?? ''}
                                    disabled={st.is_absent || isLocked}
                                    onChange={(e) => handleScoreChange(originalIdx, e.target.value)}
                                    onKeyDown={(e) => handleKeyDown(e, filteredIdx)}
                                    onFocus={() => setFocusedIndex(filteredIdx)}
                                    placeholder="-"
                                  />
                                </td>
                                <td className="px-3 py-2 text-center">
                                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                                    <input
                                      type="checkbox"
                                      checked={st.is_absent}
                                      disabled={isLocked}
                                      onChange={() => handleAbsentToggle(originalIdx)}
                                      className="h-4 w-4 rounded border-[var(--color-border)] accent-[var(--color-primary)]"
                                    />
                                    <span>Abs</span>
                                  </label>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Sticky Quick-Tap Side Rail */}
                {showQuickTapRail && (
                  <aside
                    className="flex flex-col gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/60 p-3.5 lg:sticky lg:top-4 lg:col-span-4 lg:self-start"
                    aria-label="Quick-tap score keypad"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5 text-xs">
                        <Target size={14} className="shrink-0 text-[var(--color-primary)]" />
                        <span className="text-[var(--color-text-muted)]">Grading:</span>
                        <strong className="truncate text-[var(--color-text)]">
                          {filteredRoster[focusedIndex]?.student_name || 'Select a student'}
                        </strong>
                        {filteredRoster.length > 0 && (
                          <span className="shrink-0 text-[var(--color-text-muted)]">
                            ({focusedIndex + 1}/{filteredRoster.length})
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => handleNavigateFocus(-1)}
                          disabled={focusedIndex === 0}
                          title="Previous Student (↑)"
                        >
                          <ChevronUp size={14} />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => handleNavigateFocus(1)}
                          disabled={focusedIndex >= filteredRoster.length - 1}
                          title="Next Student (↓)"
                        >
                          <ChevronDown size={14} />
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Tap score
                      </span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {keypadButtons.map(n => (
                          <Button
                            key={n}
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              play('tap')
                              handleKeypadTap(n)
                            }}
                          >
                            {n}
                          </Button>
                        ))}
                        {isHighMaxScore && (
                          <>
                            <Button variant="secondary" size="sm" onClick={() => handleScoreBump(1)} title="+1 mark">
                              +1
                            </Button>
                            <Button variant="secondary" size="sm" onClick={() => handleScoreBump(5)} title="+5 marks">
                              +5
                            </Button>
                          </>
                        )}
                        <Button variant="outline" size="sm" onClick={() => handleKeypadTap('ABS')} title="Mark Absent">
                          Abs
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleKeypadTap('CLR')} title="Clear score">
                          Clr
                        </Button>
                      </div>
                    </div>

                    <div className="text-[11px] text-[var(--color-text-muted)]">
                      <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 py-0.5 text-[10px]">Enter</kbd> /{' '}
                      <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 py-0.5 text-[10px]">↓</kbd> next
                    </div>
                  </aside>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => handleDeleteAssessment(activeAssessment.id, activeAssessment.title)}
                  disabled={deleting || isLocked}
                >
                  {deleting ? <Loader2 className="animate-spin" size={14} /> : <Trash2 size={14} />}
                  <span>{deleting ? 'Deleting...' : 'Delete Test'}</span>
                </Button>

                <Button
                  variant="primary"
                  size="md"
                  onClick={handleSaveScores}
                  disabled={saving || isLocked || scoresLoading}
                >
                  {saving ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />}
                  <span>
                    {saving ? 'Recording Scores...' : isDirty ? `Save All Scores (${unsavedCount} Unsaved)` : 'Save All Scores'}
                  </span>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* ══════ Right Side: 2-Tab Analytics Sidebar ══════ */}
          <Card className="xl:col-span-4 xl:self-start">
            <CardContent className="flex flex-col gap-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart2 size={18} className="text-[var(--color-primary)]" />
                  <h3 className="text-sm font-bold text-[var(--color-text)]">Classroom Intelligence</h3>
                </div>
                {isDirty ? (
                  <Badge variant="warning" title="Diagnostics reflect unsaved local entries in real-time.">
                    Draft Preview ({unsavedCount})
                  </Badge>
                ) : (
                  <Badge variant="success" title="All analytics are saved and synced with database.">
                    Saved & Synced
                  </Badge>
                )}
              </div>

              <Tabs value={sidebarTab} onValueChange={setSidebarTab}>
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="action" className="gap-1.5 text-xs">
                    <Zap size={13} />
                    <span>Next-Day Actions</span>
                  </TabsTrigger>
                  <TabsTrigger value="mastery" className="gap-1.5 text-xs">
                    <BarChart2 size={13} />
                    <span>Mastery</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              {displayAnalytics && displayAnalytics.total_assessed > 0 ? (
                <>
                  {sidebarTab === 'action' && (
                    <div className="flex flex-col gap-4">
                      {displayAnalytics.pacing_recommendation && (
                        <div className={`flex items-start gap-3 rounded-xl border p-3.5 ${getPacingTone(displayAnalytics.pacing_recommendation.status)}`}>
                          <span className="text-lg">{getPacingEmoji(displayAnalytics.pacing_recommendation.status)}</span>
                          <div className="text-xs">
                            <div className="font-bold">{displayAnalytics.pacing_recommendation.label}</div>
                            <div className="mt-0.5 opacity-90">{displayAnalytics.pacing_recommendation.action_message}</div>
                            <div className="mt-1.5 flex items-center gap-1 font-medium opacity-80">
                              <Clock size={12} /> {displayAnalytics.pacing_recommendation.review_minutes} min review suggested
                            </div>
                          </div>
                        </div>
                      )}

                      <div>
                        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text)]">
                          <AlertTriangle size={14} className="text-rose-500" />
                          <span>Call to My Table ({displayAnalytics.struggling_students?.length || 0})</span>
                        </div>

                        {displayAnalytics.struggling_students && displayAnalytics.struggling_students.length > 0 ? (
                          <div className="flex flex-col gap-1.5">
                            {displayAnalytics.struggling_students.slice(0, 8).map(s => (
                              <div
                                key={s.id}
                                className="flex items-center justify-between rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/50 px-3 py-2 text-xs"
                              >
                                <div className="flex items-center gap-2 font-medium text-[var(--color-text)]">
                                  <span>{s.name}</span>
                                  {s.is_repeat_struggler && (
                                    <Badge variant="warning" className="text-[10px]">2nd low</Badge>
                                  )}
                                </div>
                                <Badge variant="danger">{s.score}/{maxScore}</Badge>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 size={15} />
                            <span>All assessed students above 50%!</span>
                          </div>
                        )}
                      </div>

                      {displayAnalytics.absentees && displayAnalytics.absentees.length > 0 && (
                        <div>
                          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text)]">
                            <UserX size={14} className="text-amber-500" />
                            <span>Absentee Catch-Up ({displayAnalytics.absentees.length})</span>
                          </div>
                          <div className="flex flex-col gap-1.5">
                            {displayAnalytics.absentees.map(a => (
                              <div
                                key={a.id}
                                className="flex items-center justify-between rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs"
                              >
                                <span className="font-medium text-[var(--color-text)]">{a.name}</span>
                                <span className="text-[var(--color-text-muted)]">{a.admission_number}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {sidebarTab === 'mastery' && (
                    <div className="flex flex-col gap-4">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/50 p-3 text-center">
                          <div className="text-xl font-bold text-[var(--color-text)]">{displayAnalytics.average_score ?? '-'}</div>
                          <div className="text-[11px] text-[var(--color-text-muted)]">
                            Class Avg ({displayAnalytics.average_percentage}%)
                          </div>
                        </div>
                        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/50 p-3 text-center">
                          <div className="text-xl font-bold text-[var(--color-text)]">{displayAnalytics.highest_score ?? '-'}</div>
                          <div className="text-[11px] text-[var(--color-text-muted)]">Top Score (/ {maxScore})</div>
                        </div>
                      </div>

                      <div
                        className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
                          displayAnalytics.mastery_level === 'MASTERED'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : displayAnalytics.mastery_level === 'DEVELOPING'
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {displayAnalytics.mastery_level === 'MASTERED' && <CheckCircle2 size={16} className="shrink-0" />}
                        {displayAnalytics.mastery_level === 'DEVELOPING' && <TrendingUp size={16} className="shrink-0" />}
                        {displayAnalytics.mastery_level === 'CRITICAL' && <AlertTriangle size={16} className="shrink-0" />}
                        <div>
                          <strong className="block">
                            {displayAnalytics.mastery_level === 'MASTERED' && 'Topic Mastered (70%+)'}
                            {displayAnalytics.mastery_level === 'DEVELOPING' && 'Developing (40% - 69%)'}
                            {displayAnalytics.mastery_level === 'CRITICAL' && 'Needs Reteaching (<40%)'}
                          </strong>
                          <span className="opacity-80">
                            {displayAnalytics.total_assessed} students marked • {displayAnalytics.absent_count} absent
                          </span>
                        </div>
                      </div>

                      {displayAnalytics.distribution && (
                        <div className="flex flex-col gap-2">
                          <div className="text-xs font-semibold text-[var(--color-text)]">Score Distribution</div>
                          <div className="flex flex-col gap-2">
                            {Object.entries(displayAnalytics.distribution).map(([label, count]) => {
                              const pct = displayAnalytics.total_assessed > 0
                                ? Math.round((count / displayAnalytics.total_assessed) * 100)
                                : 0
                              return (
                                <div key={label} className="flex flex-col gap-1 text-xs">
                                  <div className="flex justify-between text-[var(--color-text-muted)]">
                                    <span>{label.split(' ')[0]}</span>
                                    <span>{count} ({pct}%)</span>
                                  </div>
                                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-surface-subtle)]">
                                    <div
                                      className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--color-border)] p-4 text-center text-xs text-[var(--color-text-muted)]">
                  Enter and save student scores to view real-time class mastery diagnostics.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ── Modal: Create Daily Test ── */}
      <Dialog open={showCreateModal} onOpenChange={(open) => !creating && setShowCreateModal(open)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Daily Assessment</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateAssessment} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-[var(--color-text)]">Test Title *</label>
              <Input
                type="text"
                placeholder="e.g. Indices & Surds Drill 1"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                required
                disabled={creating}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--color-text)]">Type</label>
                <select className={selectClass} value={newType} onChange={(e) => setNewType(e.target.value)} disabled={creating}>
                  <option value="CLASS_TEST">Class Test / Quiz</option>
                  <option value="HOMEWORK">Homework / Assignment</option>
                  <option value="POP_QUIZ">Pop Quiz / Mental Drill</option>
                  <option value="CLASSWORK">Classwork / Exercise</option>
                  <option value="LAB_PRACTICAL">Practical / Project</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--color-text)]">Max Score (Points)</label>
                <Input
                  type="number"
                  min="1"
                  max="100"
                  value={newMaxScore}
                  onChange={(e) => setNewMaxScore(e.target.value)}
                  disabled={creating}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-[var(--color-text)]">Curriculum Topic / GES Strand (Optional)</label>
              <Input
                type="text"
                placeholder="e.g. B8.1.1.2 Laws of Indices"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                disabled={creating}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--color-text)]">Date Administered</label>
                <Input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  disabled={creating}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--color-text)]">Default SBA Target</label>
                <select className={selectClass} value={newTargetSba} onChange={(e) => setNewTargetSba(e.target.value)} disabled={creating}>
                  <option value="test_1">Test 1 (Continuous Assessment)</option>
                  <option value="test_2">Test 2 (Continuous Assessment)</option>
                  <option value="group_work">Group Work</option>
                  <option value="project_work">Project Work</option>
                </select>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)} disabled={creating}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={creating}>
                {creating && <Loader2 className="animate-spin" size={14} />}
                <span>{creating ? 'Creating...' : 'Create Test'}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Modal: Roll Up to Official SBA ── */}
      <Dialog open={showRollupModal} onOpenChange={(open) => !rollingUp && setShowRollupModal(open)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Push Daily Tests to Official SBA</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-[var(--color-text-muted)]">
              Automatically calculate and populate terminal continuous assessment scores from recorded daily quizzes.
            </p>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--color-text)]">
                  Select Daily Assessments ({selectedForRollup.length} chosen)
                </label>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedForRollup(assessments.map(a => a.id))}
                    disabled={rollingUp}
                  >
                    Select All
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedForRollup([])}
                    disabled={rollingUp}
                  >
                    Clear
                  </Button>
                </div>
              </div>
              <div className="flex max-h-44 flex-col gap-1.5 overflow-y-auto rounded-xl border border-[var(--color-border)] p-2.5">
                {assessments.map(a => {
                  const isChecked = selectedForRollup.includes(a.id)
                  return (
                    <label
                      key={a.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--color-surface-subtle)]"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={rollingUp}
                        className="h-4 w-4 rounded accent-[var(--color-primary)]"
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedForRollup(prev => [...prev, a.id])
                          } else {
                            setSelectedForRollup(prev => prev.filter(id => id !== a.id))
                          }
                        }}
                      />
                      <span className="text-[var(--color-text)]">
                        {a.title} ({a.date_administered}) — Max: {a.max_score}
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--color-text)]">Calculation Method</label>
                <select className={selectClass} value={rollupMethod} onChange={(e) => setRollupMethod(e.target.value)} disabled={rollingUp}>
                  <option value="AVERAGE">Straight Average</option>
                  <option value="BEST_N">Best N Scores (Reward Top Effort)</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--color-text)]">Target SBA Column</label>
                <select className={selectClass} value={rollupTargetCol} onChange={(e) => setRollupTargetCol(e.target.value)} disabled={rollingUp}>
                  <option value="test_1">Test 1</option>
                  <option value="test_2">Test 2</option>
                  <option value="group_work">Group Work</option>
                  <option value="project_work">Project Work</option>
                </select>
              </div>
            </div>

            {rollupMethod === 'BEST_N' && (
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[var(--color-text)]">Best N Count (Top scores to take)</label>
                <Input
                  type="number"
                  min="1"
                  max={selectedForRollup.length || 5}
                  value={rollupBestN}
                  onChange={(e) => setRollupBestN(e.target.value)}
                  disabled={rollingUp}
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-[var(--color-text)]">Scaled Maximum Weight (Points)</label>
              <Input
                type="number"
                min="5"
                max="100"
                value={rollupTargetWeight}
                onChange={(e) => setRollupTargetWeight(e.target.value)}
                placeholder="e.g. 20 (scales to out of 20)"
                disabled={rollingUp}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShowRollupModal(false)} disabled={rollingUp}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={handleRollup}
              disabled={rollingUp || selectedForRollup.length === 0}
            >
              {rollingUp ? <Loader2 className="animate-spin" size={15} /> : <Zap size={15} />}
              <span>{rollingUp ? 'Calculating & Pushing...' : 'Push to SBA'}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal: Smart Capture (AI mark-sheet extraction) ── */}
      {activeAssessment && (
        <SmartCaptureModal
          isOpen={showSmartCapture}
          onClose={() => setShowSmartCapture(false)}
          onDataExtracted={handleCapturedScores}
          contextType="grades"
          criteria={captureCriteria}
          expectedStudents={captureExpectedStudents}
          templateHint={captureTemplateHint}
          formatGuide={
            <div className="flex flex-col gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-[var(--color-text)]">Required format — {MARK_SHEET_COLUMNS.length} columns</strong>
                <span className="text-[var(--color-text-muted)]">one student per row, in class-list order</span>
              </div>

              <div className="overflow-x-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-left">
                      <th className="px-3 py-2">{MARK_SHEET_COLUMNS[0]}</th>
                      <th className="px-3 py-2">{MARK_SHEET_COLUMNS[1]}</th>
                      <th className="px-3 py-2 text-right">{MARK_SHEET_COLUMNS[2]} (/{maxScore})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {(markSheetRows.slice(0, 2)).map(r => (
                      <tr key={r.index}>
                        <td className="px-3 py-2">{r.admission || 'ADM-0001'}</td>
                        <td className="px-3 py-2">{r.name || 'Student Name'}</td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {r.index === 1 ? Math.round(maxScore * 0.75 * 10) / 10 : maxScore}
                        </td>
                      </tr>
                    ))}
                    <tr>
                      <td className="px-3 py-2">{markSheetRows[2]?.admission || 'ADM-0003'}</td>
                      <td className="px-3 py-2">{markSheetRows[2]?.name || 'Student Name'}</td>
                      <td className="px-3 py-2 text-right italic text-[var(--color-text-muted)]">leave blank</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <ul className="list-disc space-y-1 pl-4 text-[var(--color-text-muted)]">
                <li>Scores run from <strong>0</strong> to <strong>{maxScore}</strong>; decimals are fine.</li>
                <li>A <strong>blank</strong> score cell means absent or not marked — never write 0.</li>
                <li>Write the admission number exactly as shown so students match correctly.</li>
              </ul>

              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handlePrintMarkSheet} disabled={sheetBusy}>
                  Print blank sheet
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={handleDownloadMarkSheet} disabled={sheetBusy}>
                  {sheetBusy ? <Loader2 className="animate-spin" size={13} /> : null}
                  <span>{sheetBusy ? 'Building…' : 'Download Excel'}</span>
                </Button>
              </div>
            </div>
          }
        />
      )}

      {/* ── Modal: Smart Capture paywall ── */}
      {!hasCaptureAccess && (
        <Dialog open={showCaptureUpsell} onOpenChange={setShowCaptureUpsell}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Upgrade to Super Intelligence</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3 text-sm text-[var(--color-text-muted)]">
              <p>
                The <strong className="text-[var(--color-text)]">AI Grade Capture</strong> feature is not included in your current subscription plan.
              </p>
              <div className="rounded-lg border-l-4 border-emerald-500 bg-[var(--color-surface-subtle)] p-3 text-xs">
                💡 Sneak Peek: photograph your handwritten daily-test mark sheet and the AI will extract every score and map it straight onto this class list — no typing.
              </div>
              <p>
                Please contact your school administrator to upgrade to the <strong className="text-[var(--color-text)]">Super Intelligence</strong> package to unlock instant vision marking.
              </p>
            </div>
            <DialogFooter>
              <Button variant="primary" onClick={() => setShowCaptureUpsell(false)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </motion.div>
  )
}
