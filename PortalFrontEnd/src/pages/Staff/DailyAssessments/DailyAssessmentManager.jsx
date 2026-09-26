import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import {
  Plus,
  Save,
  BarChart2,
  Calendar,
  Award,
  TrendingUp,
  X,
  Zap,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Trash2,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  BookOpen,
  Loader2,
  AlertCircle,
  Check,
  Search,
  UserX,
  Target,
  Clock,
  Wand2,
  TrendingDown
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
import SmartCaptureModal from '../../../components/SmartCapture/SmartCaptureModal'
import PremiumModal from '../../../components/Common/PremiumModal'
import { useAuthStore } from '../../../store/authStore'
import './DailyAssessmentManager.css'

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
      <div className="daily-assessment-container">
        <div className="daily-loading-card">
          <Loader2 className="spinner" size={32} />
          <span>Loading classroom assessments and student roster...</span>
        </div>
      </div>
    )
  }

  const getPacingClass = (status) => {
    if (status === 'ADVANCE') return 'advance'
    if (status === 'REVIEW_STARTER') return 'review'
    return 'reteach'
  }

  const getPacingEmoji = (status) => {
    if (status === 'ADVANCE') return '🟢'
    if (status === 'REVIEW_STARTER') return '🟡'
    return '🔴'
  }

  return (
    <div className="daily-assessment-container">
      {/* ── Top Header Bar (Vercel Spatial Rhythm) ── */}
      <div className="daily-header-card">
        <div className="daily-header-left">
          <div className="daily-header-icon">
            <Zap size={22} />
          </div>
          <div className="daily-header-titles">
            <h2>Daily Classroom Assessments</h2>
            <p>Administer rapid quizzes, track immediate topic mastery, and push aggregates directly into official SBA.</p>
          </div>
        </div>

        <div className="daily-header-actions">
          <button
            className="btn-daily btn-daily-capture"
            onClick={() => (hasCaptureAccess ? setShowSmartCapture(true) : setShowCaptureUpsell(true))}
            disabled={isLocked || !activeAssessment || scoresLoading}
            title={
              !activeAssessment ? 'Select a daily test first'
                : isLocked ? 'The grading window is closed'
                  : hasCaptureAccess
                    ? 'Photograph the mark sheet — AI fills in the scores'
                    : 'Smart Capture (Premium Required)'
            }
          >
            <Wand2 size={16} />
            Smart Capture
            {!hasCaptureAccess && <span className="capture-lock">🔒</span>}
          </button>

          {assessments.length > 0 && (
            <button
              className="btn-daily btn-daily-accent"
              onClick={() => {
                setSelectedForRollup(assessments.map(a => a.id))
                setShowRollupModal(true)
              }}
            >
              <FileSpreadsheet size={16} />
              Push to Official SBA
            </button>
          )}

          <button
            className="btn-daily btn-daily-primary"
            onClick={() => setShowCreateModal(true)}
            disabled={isLocked}
          >
            <Plus size={16} />
            New Daily Test
          </button>
        </div>
      </div>

      {/* ── Term Pulse: at-a-glance statistics for this subject's daily tests ── */}
      {assessments.length > 0 && (
        <>
          <div className="daily-stat-strip">
            <div className="stat-tile">
              <span className="st-value">{termStats.tests}</span>
              <span className="st-label">Tests Recorded</span>
              <span className="st-sub">{termStats.thisWeek} in the last 7 days</span>
            </div>

            <div className="stat-tile">
              <span className="st-value">{termStats.marksRecorded}</span>
              <span className="st-label">Marks Captured</span>
              <span className="st-sub">of {termStats.tests * roster.length} possible</span>
            </div>

            <div className="stat-tile">
              <span className="st-value">
                {formatPct(termStats.classAverage)}
                {termStats.trend && (
                  <span className={`st-trend ${termStats.trend.delta >= 0 ? 'up' : 'down'}`}>
                    {termStats.trend.delta >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                    {Math.abs(Math.round(termStats.trend.delta))}%
                  </span>
                )}
              </span>
              <span className="st-label">Class Average</span>
              <span className="st-sub">
                weighted across {termStats.perTest.length} scored test{termStats.perTest.length === 1 ? '' : 's'}
              </span>
            </div>

            <button
              type="button"
              className={`stat-tile ${termStats.awaiting.length ? 'st-alert' : ''}`}
              onClick={() => { if (termStats.awaiting.length) setActiveAssessmentId(termStats.awaiting[0].id) }}
              disabled={termStats.awaiting.length === 0}
              title={termStats.awaiting.length ? `Open "${termStats.awaiting[0].title}"` : 'Every test has marks'}
            >
              <span className="st-value">{termStats.awaiting.length}</span>
              <span className="st-label">Awaiting Marks</span>
              <span className="st-sub">
                {termStats.awaiting.length ? 'click to open the first' : 'all tests marked'}
              </span>
            </button>

            <div className="stat-tile">
              <span className="st-value st-strong">{formatPct(termStats.best?.pct)}</span>
              <span className="st-label">Strongest Test</span>
              <span className="st-sub" title={termStats.best?.title || ''}>{termStats.best?.title || '—'}</span>
            </div>

            <div className="stat-tile">
              <span className="st-value st-weak">{formatPct(termStats.focus?.pct)}</span>
              <span className="st-label">Needs Attention</span>
              <span className="st-sub" title={termStats.focus?.title || ''}>{termStats.focus?.title || '—'}</span>
            </div>
          </div>

          <div className="daily-stat-footnote">
            <span>
              {termStats.daysSinceLast === null
                ? 'No tests recorded yet'
                : termStats.daysSinceLast === 0
                  ? 'Last test: today'
                  : `Last test: ${termStats.daysSinceLast} day${termStats.daysSinceLast === 1 ? '' : 's'} ago`}
            </span>
            <span className="stf-divider" />
            <span>{termStats.mappedToSba} of {termStats.tests} mapped to official SBA</span>
            <span className="stf-divider" />
            {Object.entries(termStats.typeMix).map(([type, count]) => (
              <span key={type} className="stf-chip">
                {type.replace(/_/g, ' ').toLowerCase()} · {count}
              </span>
            ))}
          </div>
        </>
      )}

      {/* ── Test Selector Strip (Streamlined Reflect Cards) ── */}
      {assessments.length > 0 ? (
        <div className="daily-test-selector-card">
          {assessments.map(a => {
            const isActive = a.id === activeAssessmentId
            return (
              <div
                key={a.id}
                className={`daily-test-chip ${isActive ? 'active' : ''}`}
                onClick={() => setActiveAssessmentId(a.id)}
              >
                <div className="chip-header-line">
                  <span className="chip-title">{a.title}</span>
                  <span className="chip-type-badge">{a.assessment_type?.replace('_', ' ') || 'TEST'}</span>
                </div>
                {a.topic ? (
                  <div className="chip-topic" title={a.topic}>
                    <span>Topic: {a.topic}</span>
                  </div>
                ) : (
                  <div className="chip-date-sub">
                    <Calendar size={12} />
                    <span>{a.date_administered}</span>
                  </div>
                )}
                <div className="chip-footer-line">
                  <span className="chip-metric">Max: {a.max_score}</span>
                  {a.average_score !== null && (
                    <span className="chip-avg-badge">
                      Avg: <strong>{a.average_score}</strong>
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="daily-table-card empty-tests-state">
          <BookOpen size={48} className="empty-icon" />
          <h3>No Daily Tests Recorded Yet</h3>
          <p>
            Administer quick quizzes or daily exercises and record them here in seconds.
          </p>
          <button className="btn-daily btn-daily-primary" onClick={() => setShowCreateModal(true)}>
            <Plus size={16} /> Create Your First Test
          </button>
        </div>
      )}

      {/* ── Workspace Grid: Marks Entry + Action Deck ── */}
      {activeAssessment && (
        <div className="daily-workspace-grid">
          {/* Left Side: Rapid Marks Table + Sticky Quick-Tap Rail */}
          <div className={`daily-table-card ${showQuickTapRail ? 'daily-table-card-workspace' : ''}`}>
            
            {/* ── Raycast Command Filter & Quick Action Bar ── */}
            <div className="marking-flow-header">
              <div className="search-filter-bar">
                <Search size={16} className="search-icon" />
                <input
                  ref={searchRef}
                  type="text"
                  placeholder="Type student name or ID to jump directly..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm ? (
                  <button className="search-clear-btn" onClick={() => setSearchTerm('')} title="Clear search">
                    <X size={14} />
                  </button>
                ) : (
                  <span className="search-hint-badge">{roster.length} Students</span>
                )}
              </div>

              <div className="toolbar-quick-buttons">
                <button className="btn-mini-quick" onClick={handleSetAllMedian} disabled={scoresLoading || isLocked} title="Set 70% baseline for all">
                  Set All {Math.round(maxScore * 0.7)}
                </button>
                <button className="btn-mini-quick" onClick={handleSetAllMax} disabled={scoresLoading || isLocked} title="Set max marks for all">
                  Set All {maxScore}
                </button>
                <button className="btn-mini-quick" onClick={handleClearAll} disabled={scoresLoading || isLocked}>
                  Clear
                </button>
                <button
                  className={`btn-daily btn-daily-primary ${isDirty ? 'btn-has-unsaved' : ''}`}
                  onClick={handleSaveScores}
                  disabled={saving || isLocked || scoresLoading}
                  title={isDirty ? `${unsavedCount} unsaved change(s)` : 'All changes saved'}
                >
                  {saving ? <Loader2 className="spinner" size={14} /> : <Save size={14} />}
                  {saving ? 'Saving...' : isDirty ? `Save Marks (${unsavedCount})` : 'Save Marks'}
                </button>
              </div>
            </div>

            {scoresLoading ? (
              <div className="table-loading-overlay">
                <Loader2 className="spinner" size={28} />
                <span>Loading marksheet...</span>
              </div>
            ) : roster.length === 0 ? (
              <div className="table-loading-overlay">
                <AlertCircle size={28} className="empty-alert-icon" />
                <span>No active students found in this class.</span>
              </div>
            ) : (
              <div className="daily-table-wrapper">
                <table className="daily-marks-table">
                  <thead>
                    <tr>
                      <th style={{ width: '48px' }}>#</th>
                      <th>Student Name</th>
                      <th style={{ width: '120px' }}>Score</th>
                      <th style={{ width: '80px' }}>Abs</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRoster.map((st, filteredIdx) => {
                      const originalIdx = st._originalIndex
                      const isExceeded = st.score !== null && st.score > maxScore
                      const isFocused = filteredIdx === focusedIndex

                      return (
                        <tr key={st.student_id} className={isFocused ? 'keypad-focused' : ''}>
                          <td className="row-index">{originalIdx + 1}</td>
                          <td>
                            <div className="student-name-text">
                              {st.student_name}
                            </div>
                            <div className="student-id-text">
                              {st.admission_number}
                            </div>
                          </td>
                          <td>
                            <input
                              ref={el => inputRefs.current[filteredIdx] = el}
                              type="number"
                              step="0.5"
                              min="0"
                              max={maxScore}
                              className={`daily-score-input ${isExceeded ? 'error' : ''}`}
                              value={st.score ?? ''}
                              disabled={st.is_absent || isLocked}
                              onChange={(e) => handleScoreChange(originalIdx, e.target.value)}
                              onKeyDown={(e) => handleKeyDown(e, filteredIdx)}
                              onFocus={() => setFocusedIndex(filteredIdx)}
                              placeholder="-"
                            />
                          </td>
                          <td>
                            <label className="absent-toggle">
                              <input
                                type="checkbox"
                                checked={st.is_absent}
                                disabled={isLocked}
                                onChange={() => handleAbsentToggle(originalIdx)}
                              />
                              Abs
                            </label>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* ── Sticky Quick-Tap Side Rail (Linear/Raycast Ergonomics) ──
                Pinned beside the roster: the keypad stays in reach while the
                class is being graded and only scrolls once the last student
                row has been reached. ── */}
            {showQuickTapRail && (
              <aside className="quick-keypad-panel daily-quicktap-rail" aria-label="Quick-tap score keypad">
                <div className="keypad-student-target">
                  <div className="target-badge">
                    <Target size={14} className="target-icon" />
                    <span className="target-label">Grading:</span>
                    <strong className="target-name">
                      {filteredRoster[focusedIndex]?.student_name || 'Select a student'}
                    </strong>
                    {filteredRoster.length > 0 && (
                      <span className="target-counter">
                        ({focusedIndex + 1}/{filteredRoster.length})
                      </span>
                    )}
                  </div>
                  <div className="target-nav-arrows">
                    <button
                      type="button"
                      className="btn-target-nav"
                      onClick={() => handleNavigateFocus(-1)}
                      disabled={focusedIndex === 0}
                      title="Previous Student (↑)"
                    >
                      <ChevronUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn-target-nav"
                      onClick={() => handleNavigateFocus(1)}
                      disabled={focusedIndex >= filteredRoster.length - 1}
                      title="Next Student (↓)"
                    >
                      <ChevronDown size={14} />
                    </button>
                  </div>
                </div>

                <div className="quick-keypad-strip">
                  <span className="keypad-label">Tap:</span>
                  <div className="keypad-buttons-scroll">
                    {keypadButtons.map(n => (
                      <button
                        key={n}
                        type="button"
                        className="keypad-btn"
                        onClick={() => handleKeypadTap(n)}
                      >
                        {n}
                      </button>
                    ))}

                    {isHighMaxScore && (
                      <>
                        <button type="button" className="keypad-btn keypad-bump" onClick={() => handleScoreBump(1)} title="+1 mark">+1</button>
                        <button type="button" className="keypad-btn keypad-bump" onClick={() => handleScoreBump(5)} title="+5 marks">+5</button>
                      </>
                    )}

                    <button type="button" className="keypad-btn keypad-absent" onClick={() => handleKeypadTap('ABS')} title="Mark Absent">
                      Abs
                    </button>
                    <button type="button" className="keypad-btn keypad-clear" onClick={() => handleKeypadTap('CLR')} title="Clear score">
                      Clr
                    </button>
                  </div>
                </div>

                <div className="target-keyboard-hint">
                  <span><kbd>Enter</kbd> / <kbd>↓</kbd> next</span>
                </div>
              </aside>
            )}

            <div className="table-footer-actions">
              <button
                className="btn-mini-quick btn-delete-test"
                onClick={() => handleDeleteAssessment(activeAssessment.id, activeAssessment.title)}
                disabled={deleting || isLocked}
              >
                {deleting ? (
                  <Loader2 className="spinner" size={14} />
                ) : (
                  <Trash2 size={14} />
                )}
                {deleting ? 'Deleting...' : 'Delete Test'}
              </button>

              <button
                className={`btn-daily btn-daily-primary ${isDirty ? 'btn-has-unsaved' : ''}`}
                onClick={handleSaveScores}
                disabled={saving || isLocked || scoresLoading}
              >
                {saving ? <Loader2 className="spinner" size={16} /> : <Save size={16} />}
                {saving ? 'Recording Scores...' : isDirty ? `Save All Scores (${unsavedCount} Unsaved)` : 'Save All Scores'}
              </button>
            </div>
          </div>

          {/* ══════ Right Side: 2-Tab Analytics Sidebar ══════ */}
          <div className="daily-analytics-sidebar">
            <div className="analytics-card">
              <h3>
                <div className="card-title-group">
                  <BarChart2 size={18} className="primary-icon" />
                  <span>Classroom Intelligence</span>
                </div>
                
                {/* Telemetry Status Indicator (Stripe Style) */}
                <div className="intelligence-sync-indicator">
                  {isDirty ? (
                    <span className="status-pill status-draft" title="Diagnostics reflect unsaved local entries in real-time. Click 'Save Marks' to save.">
                      <span className="pulse-dot orange"></span>
                      Draft Preview ({unsavedCount})
                    </span>
                  ) : (
                    <span className="status-pill status-synced" title="All analytics are saved and synced with database.">
                      <span className="pulse-dot green"></span>
                      Saved & Synced
                    </span>
                  )}
                </div>
              </h3>

              {/* Tab Switcher */}
              <div className="sidebar-tab-bar">
                <button
                  className={`sidebar-tab ${sidebarTab === 'action' ? 'active' : ''}`}
                  onClick={() => setSidebarTab('action')}
                >
                  <Zap size={14} /> Next-Day Actions
                </button>
                <button
                  className={`sidebar-tab ${sidebarTab === 'mastery' ? 'active' : ''}`}
                  onClick={() => setSidebarTab('mastery')}
                >
                  <BarChart2 size={14} /> Mastery & Distribution
                </button>
              </div>

              {displayAnalytics && displayAnalytics.total_assessed > 0 ? (
                <>
                  {/* ── TAB 1: Next-Day Action Deck ── */}
                  {sidebarTab === 'action' && (
                    <>
                      {/* Pacing Thermometer */}
                      {displayAnalytics.pacing_recommendation && (
                        <div className={`pacing-cue-card ${getPacingClass(displayAnalytics.pacing_recommendation.status)}`}>
                          <div className="pacing-icon">
                            {getPacingEmoji(displayAnalytics.pacing_recommendation.status)}
                          </div>
                          <div>
                            <div className="pacing-label">{displayAnalytics.pacing_recommendation.label}</div>
                            <div className="pacing-message">{displayAnalytics.pacing_recommendation.action_message}</div>
                            <div className="pacing-minutes">
                              <Clock size={12} /> {displayAnalytics.pacing_recommendation.review_minutes} min review suggested
                            </div>
                          </div>
                        </div>
                      )}

                      {/* "Call to My Table" List */}
                      <div className="call-to-table-section">
                        <div className="section-title">
                          <AlertTriangle size={14} className="danger-icon" />
                          Call to My Table ({displayAnalytics.struggling_students?.length || 0})
                        </div>

                        {displayAnalytics.struggling_students && displayAnalytics.struggling_students.length > 0 ? (
                          <div className="call-to-table-list">
                            {displayAnalytics.struggling_students.slice(0, 8).map(s => (
                              <div key={s.id} className="call-to-table-item">
                                <div className="student-info">
                                  <div className="student-name">
                                    {s.name}
                                    {s.is_repeat_struggler && (
                                      <span className="repeat-struggler-badge">
                                        ⚠️ 2nd low
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="student-score-badge">{s.score}/{maxScore}</div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="empty-struggling-badge">
                            <CheckCircle2 size={16} />
                            <span>All assessed students above 50%!</span>
                          </div>
                        )}
                      </div>

                      {/* Absentee Catch-Up Queue */}
                      {displayAnalytics.absentees && displayAnalytics.absentees.length > 0 && (
                        <div className="absentee-queue-section">
                          <div className="section-title">
                            <UserX size={14} className="warning-icon" />
                            Absentee Catch-Up ({displayAnalytics.absentees.length})
                          </div>
                          <div className="absentee-list">
                            {displayAnalytics.absentees.map(a => (
                              <div key={a.id} className="absentee-item">
                                <div className="absentee-icon">?</div>
                                <span className="absentee-name">{a.name}</span>
                                <span className="absentee-id">{a.admission_number}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* ── TAB 2: Mastery & Distribution ── */}
                  {sidebarTab === 'mastery' && (
                    <>
                      <div className="stat-grid-duo">
                        <div className="stat-box">
                          <div className="stat-val">{displayAnalytics.average_score ?? '-'}</div>
                          <div className="stat-lbl">Class Avg ({displayAnalytics.average_percentage}%)</div>
                        </div>
                        <div className="stat-box">
                          <div className="stat-val">{displayAnalytics.highest_score ?? '-'}</div>
                          <div className="stat-lbl">Top Score (/ {maxScore})</div>
                        </div>
                      </div>

                      {/* Mastery Badge */}
                      <div className={`mastery-badge ${displayAnalytics.mastery_level.toLowerCase()}`}>
                        {displayAnalytics.mastery_level === 'MASTERED' && <CheckCircle2 size={18} />}
                        {displayAnalytics.mastery_level === 'DEVELOPING' && <TrendingUp size={18} />}
                        {displayAnalytics.mastery_level === 'CRITICAL' && <AlertTriangle size={18} />}
                        <div>
                          <strong>
                            {displayAnalytics.mastery_level === 'MASTERED' && 'Topic Mastered (70%+)'}
                            {displayAnalytics.mastery_level === 'DEVELOPING' && 'Developing (40% - 69%)'}
                            {displayAnalytics.mastery_level === 'CRITICAL' && 'Needs Reteaching (<40%)'}
                          </strong>
                          <div className="mastery-sub-stat">
                            {displayAnalytics.total_assessed} students marked • {displayAnalytics.absent_count} absent
                          </div>
                        </div>
                      </div>

                      {/* Score Distribution Bar Chart */}
                      {displayAnalytics.distribution && (
                        <div className="distribution-section">
                          <div className="distribution-title">Score Distribution</div>
                          <div className="dist-bar-list">
                            {Object.entries(displayAnalytics.distribution).map(([label, count]) => {
                              const pct = displayAnalytics.total_assessed > 0
                                ? Math.round((count / displayAnalytics.total_assessed) * 100)
                                : 0
                              return (
                                <div key={label} className="dist-row">
                                  <div className="dist-row-label">
                                    <span>{label.split(' ')[0]}</span>
                                    <span>{count} ({pct}%)</span>
                                  </div>
                                  <div className="dist-bar-bg">
                                    <div className="dist-bar-fill" style={{ width: `${pct}%` }} />
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </>
              ) : (
                <div className="empty-section-badge">
                  <span>Enter and save student scores to view real-time class mastery diagnostics.</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Create Daily Test ── */}
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="modal-content-card">
            <div className="modal-header">
              <h3>Create Daily Assessment</h3>
              <button className="btn-mini-quick" onClick={() => setShowCreateModal(false)} disabled={creating}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreateAssessment} className="modal-body">
              <div className="form-group-daily">
                <label>Test Title *</label>
                <input
                  type="text"
                  placeholder="e.g. Indices & Surds Drill 1"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  required
                  disabled={creating}
                />
              </div>

              <div className="form-row-duo">
                <div className="form-group-daily">
                  <label>Type</label>
                  <select value={newType} onChange={(e) => setNewType(e.target.value)} disabled={creating}>
                    <option value="CLASS_TEST">Class Test / Quiz</option>
                    <option value="HOMEWORK">Homework / Assignment</option>
                    <option value="POP_QUIZ">Pop Quiz / Mental Drill</option>
                    <option value="CLASSWORK">Classwork / Exercise</option>
                    <option value="LAB_PRACTICAL">Practical / Project</option>
                  </select>
                </div>

                <div className="form-group-daily">
                  <label>Max Score (Points)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={newMaxScore}
                    onChange={(e) => setNewMaxScore(e.target.value)}
                    disabled={creating}
                  />
                </div>
              </div>

              <div className="form-group-daily">
                <label>Curriculum Topic / GES Strand (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. B8.1.1.2 Laws of Indices"
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  disabled={creating}
                />
              </div>

              <div className="form-row-duo">
                <div className="form-group-daily">
                  <label>Date Administered</label>
                  <input
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    disabled={creating}
                  />
                </div>

                <div className="form-group-daily">
                  <label>Default SBA Target</label>
                  <select value={newTargetSba} onChange={(e) => setNewTargetSba(e.target.value)} disabled={creating}>
                    <option value="test_1">Test 1 (Continuous Assessment)</option>
                    <option value="test_2">Test 2 (Continuous Assessment)</option>
                    <option value="group_work">Group Work</option>
                    <option value="project_work">Project Work</option>
                  </select>
                </div>
              </div>

              <div className="modal-footer-actions">
                <button type="button" className="btn-daily btn-daily-secondary" onClick={() => setShowCreateModal(false)} disabled={creating}>
                  Cancel
                </button>
                <button type="submit" className="btn-daily btn-daily-primary" disabled={creating}>
                  {creating && <Loader2 className="spinner" size={14} />}
                  {creating ? 'Creating...' : 'Create Test'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Roll Up to Official SBA ── */}
      {showRollupModal && (
        <div className="modal-overlay">
          <div className="modal-content-card">
            <div className="modal-header">
              <h3>Push Daily Tests to Official SBA</h3>
              <button className="btn-mini-quick" onClick={() => setShowRollupModal(false)} disabled={rollingUp}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p className="modal-intro-text">
                Automatically calculate and populate terminal continuous assessment scores from recorded daily quizzes.
              </p>

              <div className="form-group-daily">
                <div className="multiselect-header">
                  <label>Select Daily Assessments ({selectedForRollup.length} chosen)</label>
                  <div className="quick-select-actions">
                    <button
                      type="button"
                      className="btn-mini-quick"
                      onClick={() => setSelectedForRollup(assessments.map(a => a.id))}
                      disabled={rollingUp}
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      className="btn-mini-quick"
                      onClick={() => setSelectedForRollup([])}
                      disabled={rollingUp}
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="test-multiselect-list">
                  {assessments.map(a => {
                    const isChecked = selectedForRollup.includes(a.id)
                    return (
                      <label key={a.id} className="test-checkbox-row">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={rollingUp}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedForRollup(prev => [...prev, a.id])
                            } else {
                              setSelectedForRollup(prev => prev.filter(id => id !== a.id))
                            }
                          }}
                        />
                        <span>{a.title} ({a.date_administered}) — Max: {a.max_score}</span>
                      </label>
                    )
                  })}
                </div>
              </div>

              <div className="form-row-duo">
                <div className="form-group-daily">
                  <label>Calculation Method</label>
                  <select value={rollupMethod} onChange={(e) => setRollupMethod(e.target.value)} disabled={rollingUp}>
                    <option value="AVERAGE">Straight Average</option>
                    <option value="BEST_N">Best N Scores (Reward Top Effort)</option>
                  </select>
                </div>

                <div className="form-group-daily">
                  <label>Target SBA Column</label>
                  <select value={rollupTargetCol} onChange={(e) => setRollupTargetCol(e.target.value)} disabled={rollingUp}>
                    <option value="test_1">Test 1</option>
                    <option value="test_2">Test 2</option>
                    <option value="group_work">Group Work</option>
                    <option value="project_work">Project Work</option>
                  </select>
                </div>
              </div>

              {rollupMethod === 'BEST_N' && (
                <div className="form-group-daily">
                  <label>Best N Count (Top scores to take)</label>
                  <input
                    type="number"
                    min="1"
                    max={selectedForRollup.length || 5}
                    value={rollupBestN}
                    onChange={(e) => setRollupBestN(e.target.value)}
                    disabled={rollingUp}
                  />
                </div>
              )}

              <div className="form-group-daily">
                <label>Scaled Maximum Weight (Points)</label>
                <input
                  type="number"
                  min="5"
                  max="100"
                  value={rollupTargetWeight}
                  onChange={(e) => setRollupTargetWeight(e.target.value)}
                  placeholder="e.g. 20 (scales to out of 20)"
                  disabled={rollingUp}
                />
              </div>

              <div className="modal-footer-actions">
                <button type="button" className="btn-daily btn-daily-secondary" onClick={() => setShowRollupModal(false)} disabled={rollingUp}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-daily btn-daily-accent"
                  onClick={handleRollup}
                  disabled={rollingUp || selectedForRollup.length === 0}
                >
                  {rollingUp ? <Loader2 className="spinner" size={16} /> : <Zap size={16} />}
                  {rollingUp ? 'Calculating & Pushing...' : 'Push to SBA'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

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
            <div className="capture-format-card">
              <div className="cfg-head">
                <strong>Required format — {MARK_SHEET_COLUMNS.length} columns</strong>
                <span className="cfg-note">one student per row, in class-list order</span>
              </div>

              <table className="cfg-table">
                <thead>
                  <tr>
                    <th>{MARK_SHEET_COLUMNS[0]}</th>
                    <th>{MARK_SHEET_COLUMNS[1]}</th>
                    <th className="cfg-score-col">{MARK_SHEET_COLUMNS[2]} (/{maxScore})</th>
                  </tr>
                </thead>
                <tbody>
                  {(markSheetRows.slice(0, 2)).map(r => (
                    <tr key={r.index}>
                      <td>{r.admission || 'ADM-0001'}</td>
                      <td>{r.name || 'Student Name'}</td>
                      <td className="cfg-score-col">{r.index === 1 ? Math.round(maxScore * 0.75 * 10) / 10 : maxScore}</td>
                    </tr>
                  ))}
                  <tr>
                    <td>{markSheetRows[2]?.admission || 'ADM-0003'}</td>
                    <td>{markSheetRows[2]?.name || 'Student Name'}</td>
                    <td className="cfg-score-col cfg-blank">leave blank</td>
                  </tr>
                </tbody>
              </table>

              <ul className="cfg-rules">
                <li>Scores run from <strong>0</strong> to <strong>{maxScore}</strong>; decimals are fine.</li>
                <li>A <strong>blank</strong> score cell means absent or not marked — never write 0.</li>
                <li>Write the admission number exactly as shown so students match correctly.</li>
              </ul>

              <div className="cfg-actions">
                <button type="button" className="btn-mini-quick" onClick={handlePrintMarkSheet} disabled={sheetBusy}>
                  Print blank sheet
                </button>
                <button type="button" className="btn-mini-quick" onClick={handleDownloadMarkSheet} disabled={sheetBusy}>
                  {sheetBusy ? <Loader2 className="spinner" size={13} /> : null}
                  {sheetBusy ? 'Building…' : 'Download Excel'}
                </button>
              </div>
            </div>
          }
        />
      )}

      {/* ── Modal: Smart Capture paywall (same entitlement as the grade grid) ── */}
      {!hasCaptureAccess && (
        <PremiumModal
          isOpen={showCaptureUpsell}
          onClose={() => setShowCaptureUpsell(false)}
          title="Upgrade to Super Intelligence"
          size="medium"
          closeOnOverlayClick
          footer={(
            <div className="u-flex u-justify-end u-gap-2">
              <button className="btn-daily btn-daily-secondary" onClick={() => setShowCaptureUpsell(false)}>
                Close
              </button>
            </div>
          )}
        >
          <div className="u-flex u-flex-col u-gap-2">
            <p>
              The <strong>AI Grade Capture</strong> feature is not included in your current subscription plan.
            </p>
            <div className="capture-upsell-peek">
              <em>
                💡 Sneak Peek: photograph your handwritten daily-test mark sheet and the AI will
                extract every score and map it straight onto this class list — no typing.
              </em>
            </div>
            <p>
              Please contact your school administrator to upgrade to the{' '}
              <strong>Super Intelligence</strong> package to unlock instant vision marking.
            </p>
          </div>
        </PremiumModal>
      )}
    </div>
  )
}
