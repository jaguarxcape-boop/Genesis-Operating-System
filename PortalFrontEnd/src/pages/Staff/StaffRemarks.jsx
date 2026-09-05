import React, { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  teacherGetAssessmentTemplate,
  teacherGetClassStudents,
  teacherGetAssignments,
  teacherImportRemarksChunked,
  teacherSubmitRemarks,
  teacherGenerateAIRemarks
} from '../../api/staff/teacher'
import { PATHS } from '../../routes/paths'
import {
  MessageSquare,
  Heart,
  Star,
  ChevronLeft,
  Save,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Users,
  FileDown,
  Upload,
  X,
} from 'lucide-react'
import PremiumModal from '../../components/Common/PremiumModal'
import AILoadingProgress from '../../components/Common/AILoadingProgress'
import NeedHelpPanel from '../Admin/Finance/components/NeedHelpPanel'
import { useAuthStore } from '../../store/authStore'
import './StaffRemarks.css'
import { useMediaQuery } from '../../hooks/useMediaQuery'

const fallbackConductRatings = [
  'EXCELLENT', 'VERY GOOD', 'GOOD', 'FAIR', 'NEEDS IMPROVEMENT'
]

export default function StaffRemarks() {
  const { formId } = useParams()
  const navigate = useNavigate()
  const isMobile = useMediaQuery('(max-width: 768px)')

  const [loading, setLoading] = useState(true)
  const [data, setData] = useState({ students: [], is_locked: false, conduct_options: [] })
  const [assignments, setAssignments] = useState([]) // For selection if formId is missing
  const [searchTerm, setSearchTerm] = useState('')
  const [saving, setSaving] = useState(false)
  const [notification, setNotification] = useState(null)
  const [isExporting, setIsExporting] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [isGeneratingAI, setIsGeneratingAI] = useState(false)
  const [importResult, setImportResult] = useState(null)
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0 })
  const [promotionBlockedModalOpen, setPromotionBlockedModalOpen] = useState(false)
  const promotionBlockedModalShownRef = useRef(false)
  
  const [premiumUpsellModalOpen, setPremiumUpsellModalOpen] = useState(false)
  const [upsellFeature, setUpsellFeature] = useState('ai_remarks')

  // Subscriptions & Auth
  const hasSubscriptionFeature = useAuthStore(state => state.hasSubscriptionFeature)

  const loadRemarks = async () => {
    const res = await teacherGetClassStudents(formId, 'FORM')
    setData({
      students: res.students.map(s => ({
        ...s,
        isDirty: false,
        promotion_decision: s.promotion_decision || '',
        promotion_to_form: s.promotion_to_form || null
      })),
      is_locked: res.is_locked,
      conduct_options: res.conduct_options || []
    })
  }

  // Auto-dismiss floating notifications after 4 seconds
  useEffect(() => {
    if (!notification) return
    const timer = setTimeout(() => {
      setNotification(null)
    }, 4000)
    return () => clearTimeout(timer)
  }, [notification])

  useEffect(() => {
    async function init() {
      try {
        setLoading(true)
        if (!formId) {
          const res = await teacherGetAssignments()
          setAssignments(res.forms || [])
        } else {
          await loadRemarks()
        }
      } catch (_err) {
        setNotification({ type: 'error', message: _err?.message || 'Failed to load data.' })
      } finally {
        setLoading(false)
      }
    }
    init()
  }, [formId])

  const handleChange = (studentId, field, value) => {
    setData(prev => ({
      ...prev,
      students: prev.students.map(s => {
        if (s.id !== studentId) return s

        // If the decision changes away from PROMOTE/REPEAT, clear destination
        if (field === 'promotion_decision') {
          const newDecision = value || ''
          if (newDecision !== 'PROMOTE' && newDecision !== 'REPEAT') {
            return { ...s, promotion_decision: newDecision, promotion_to_form: null, isDirty: true }
          }
          return { ...s, promotion_decision: newDecision, isDirty: true }
        }

        return { ...s, [field]: value, isDirty: true }
      })
    }))
  }

  const handleDownloadTemplate = async () => {
    if (!formId) return

    try {
      setIsExporting(true)
      const filename = `Class_Remarks_${new Date().toISOString().split('T')[0]}.xlsx`
      await teacherGetAssessmentTemplate(formId, filename, 'remarks')
    } catch (err) {
      setNotification({ type: 'error', message: 'Failed to generate remarks template.' })
    } finally {
      setIsExporting(false)
    }
  }

  const handleImportTemplate = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    try {
      setIsImporting(true)
      setImportResult(null)
      setImportProgress({ current: 0, total: 0 })
      const response = await teacherImportRemarksChunked(file, (current, total) => {
        setImportProgress({ current, total })
      }, formId)

      let totalUpdated = 0
      let totalErrors = 0
      let allErrors = []

      response.forEach(res => {
        if (res.updated_count) totalUpdated += res.updated_count
        if (res.error_count !== undefined) totalErrors += res.error_count
        else if (res.errors) totalErrors += res.errors.length
        if (res.errors) allErrors = allErrors.concat(res.errors)
      })

      setImportResult({
        success: totalErrors === 0,
        message: `Successfully processed ${totalUpdated} student remark${totalUpdated === 1 ? '' : 's'}.${totalErrors > 0 ? ` ${totalErrors} row issue${totalErrors === 1 ? '' : 's'} found.` : ''}`,
        errors: allErrors
      })
      await loadRemarks()
    } catch (_err) {
      setImportResult({
        success: false,
        message: _err.message || 'Failed to import remarks template.',
        errors: []
      })
    } finally {
      setIsImporting(false)
      setImportProgress({ current: 0, total: 0 })
      event.target.value = ''
    }
  }

  const handleSave = async () => {
    const dirtyStudents = data.students.filter(s => s.isDirty)
    if (dirtyStudents.length === 0) return

    const hasPromoteOrRepeatInPayload = dirtyStudents.some(
      s =>
        (s.promotion_decision || '').toUpperCase() === 'PROMOTE' ||
        (s.promotion_decision || '').toUpperCase() === 'REPEAT'
    )

    try {
      console.log(dirtyStudents)
      setSaving(true)
      const payload = dirtyStudents.map(s => ({
        remark_id: s.remark_id,
        remark: s.remark,
        conduct: s.conduct,
        interest: s.interest,
        promotion_decision: s.promotion_decision || '',

        to_form: s.promotion_to_form || null
      }))

      const res = await teacherSubmitRemarks(payload)

      if (
        hasPromoteOrRepeatInPayload &&
        res?.promotion_blocked === true &&
        !promotionBlockedModalShownRef.current
      ) {
        promotionBlockedModalShownRef.current = true
        setPromotionBlockedModalOpen(true)
      }

      setData(prev => ({
        ...prev,
        students: prev.students.map(s => ({ ...s, isDirty: false }))
      }))

      setNotification({ type: 'success', message: `Saved marks + promotions for ${dirtyStudents.length} students.` })
      setTimeout(() => setNotification(null), 3000)
    } catch (_err) {
      setNotification({ type: 'error', message: _err?.message || 'Save failed. Please try again.' })
    } finally {
      setSaving(false)
    }
  }

  const handleMagicFill = async () => {
    if (data.is_locked || !formId) return

    if (!hasSubscriptionFeature('ai_remarks')) {
      setPremiumUpsellModalOpen(true)
      return
    }

    const pendingStudents = data.students.filter(s => !s.remark || s.remark.trim() === '')
    if (pendingStudents.length === 0) {
      setNotification({ type: 'error', message: 'All students already have remarks.' })
      return
    }

    const studentsMissingConduct = pendingStudents.filter(s => !s.conduct || s.conduct.trim() === '')
    if (studentsMissingConduct.length > 0) {
      setNotification({
        type: 'error',
        message: `Enter a conduct rating for ${studentsMissingConduct.length} student${studentsMissingConduct.length === 1 ? '' : 's'} before generating remarks.`
      })
      return
    }

    try {
      setIsGeneratingAI(true)
      const payload = pendingStudents.map(s => ({
        id: s.id,
        name: s.name,
        conduct: s.conduct,
        interest: s.interest
      }))

      const res = await teacherGenerateAIRemarks(formId, payload)
      const aiRemarks = res.remarks || []

      if (aiRemarks.length > 0) {
        setData(prev => {
          const next = { ...prev }
          next.students = next.students.map(s => {
            const generated = aiRemarks.find(ar => ar.student_id === s.id)
            if (generated) {
              return { ...s, remark: generated.remark, isDirty: true }
            }
            return s
          })
          return next
        })
        setNotification({ type: 'success', message: `Magic! AI generated remarks for ${aiRemarks.length} students.` })
      } else {
        setNotification({ type: 'error', message: 'AI generation failed or returned no results.' })
      }
    } catch (_err) {
      setNotification({ type: 'error', message: _err?.message || 'Failed to generate AI remarks.' })
    } finally {
      setIsGeneratingAI(false)
    }
  }

  if (loading) {
    return (
      <div className="remarks-loading">
        <Loader2 className="spinner" />
        <p>Preparing remarks roster...</p>
      </div>
    )
  }

  // Handle case where no form is selected yet (e.g. from Sidebar)
  if (!formId) {
    return (
      <div className="remarks-selection">
        <div className="selection-header">
          <h1>Student Remarks</h1>
          <p>Please select a class to begin narrative grading for this term.</p>
        </div>
        <div className="selection-grid">
          {assignments.length > 0 ? assignments.map(fa => (
            <div key={fa.id} className="selection-card" onClick={() => navigate(PATHS.STAFF.REMARKS(fa.id))}>
              <div className="card-icon"><Users size={32} /></div>
              <h3>{fa.name}</h3>
              <p>{fa.department}</p>
              <button className="btn-select">Enter Remarks</button>
            </div>
          )) : (
            <div className="empty-selection">
              <AlertCircle size={48} />
              <p>No form tutor assignments found for the current term.</p>
              <button className="btn-premium-secondary" onClick={() => navigate(PATHS.COMMON.DASHBOARD)}>Back to Dashboard</button>
            </div>
          )}
        </div>
      </div>
    )
  }

  const filteredStudents = data.students.filter(s =>
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.admission_number.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const dirtyCount = data.students.filter(s => s.isDirty).length
  const conductOptions = data.conduct_options.length > 0 ? data.conduct_options : fallbackConductRatings

  return (
    <div className="premium-remarks">
      {notification && (
        <div className={`notification ${notification.type} slide-in`}>
          <div className="notification-content">
            {notification.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{notification.message}</span>
          </div>
          <button 
            type="button" 
            className="btn-notification-close" 
            onClick={() => setNotification(null)}
            title="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <PremiumModal
        isOpen={promotionBlockedModalOpen}
        onClose={() => setPromotionBlockedModalOpen(false)}
        title="Promotion can’t be saved yet"
        size="medium"
        closeOnOverlayClick={true}
        footer={(
          <div className="u-flex u-justify-end u-gap-2">
            <button
              className="btn-premium"
              onClick={() => {
                setPromotionBlockedModalOpen(false)
                navigate(PATHS.COMMON.DASHBOARD)
              }}
              type="button"
            >
              Go to Dashboard
            </button>
          </div>
        )}
      >
        <div className="u-flex u-flex-col u-gap-2">
          <p>
            Your school needs to create the next Academic Year before promotions can be applied.
            Please contact your school admin.
          </p>
          <small style={{ opacity: 0.85 }}>
            Tip: Ask your admin to activate the next AcademicYear in the rollover workflow.
          </small>
        </div>
      </PremiumModal>

      <PremiumModal
        isOpen={premiumUpsellModalOpen}
        onClose={() => setPremiumUpsellModalOpen(false)}
        title={upsellFeature === 'ai_remarks' ? "Upgrade to Super Intelligence" : "Upgrade to Convenience Plan"}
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
          {upsellFeature === 'ai_remarks' ? (
            <>
              <p>
                The <strong>AI Remarks Auto-Fill</strong> feature is not included in your current subscription plan.
              </p>
              <div style={{ padding: '12px', backgroundColor: 'var(--surface-2)', borderRadius: '8px', borderLeft: '3px solid #10b981', margin: '8px 0' }}>
                <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  <em>💡 Sneak Peek: With AI Remarks, you can instantly generate personalized, context-aware narrative comments for every student with one click.</em>
                </p>
              </div>
              <p>
                Please contact your school administrator to upgrade to the <strong>Super Intelligence</strong> package to unlock one-click AI narrative grading.
              </p>
            </>
          ) : (
            <>
              <p>
                The <strong>Excel Remarks Upload</strong> feature is not included in your current subscription plan.
              </p>
              <div style={{ padding: '12px', backgroundColor: 'var(--surface-2)', borderRadius: '8px', borderLeft: '3px solid #3b82f6', margin: '8px 0' }}>
                <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  <em>💡 Sneak Peek: With Excel Remarks Upload, you can download a template and quickly paste in remarks offline before uploading to instantly update the whole class.</em>
                </p>
              </div>
              <p>
                Please contact your school administrator to upgrade to the <strong>Convenience</strong> or <strong>Super Intelligence</strong> package to unlock bulk offline updates.
              </p>
            </>
          )}
        </div>
      </PremiumModal>

      <PremiumModal
        isOpen={isGeneratingAI}
        onClose={() => {}}
        title="AI Remarks Generation"
        size="medium"
        closeOnOverlayClick={false}
      >
        <AILoadingProgress 
          title="Preparing student remarks"
          subtitle="Reviewing the available student records."
        />
      </PremiumModal>

      <header className="remarks-header">
        <div className="header-left">
          <button className="btn-back-circle" onClick={() => navigate(PATHS.COMMON.DASHBOARD)}>
            <ChevronLeft size={24} />
          </button>
          <div className="title-group">
            <h1>Student Remarks</h1>
            <p>Narrative assessments & conduct tracking</p>
          </div>
        </div>

        <div className="header-actions">
          <button
            className="btn-template-action"
            onClick={handleDownloadTemplate}
            disabled={isExporting || isImporting}
            title="Download remarks template"
          >
            {isExporting ? <Loader2 className="spinner-small" /> : <FileDown size={16} />}
            <span className="btn-text-desktop">Template</span>
          </button>
          <div className="remarks-upload-wrapper">
            <input
              type="file"
              id="remarks-template-upload"
              accept=".xlsx"
              hidden
              disabled={isImporting || data.is_locked || !hasSubscriptionFeature('grade_entry_excel')}
              onChange={handleImportTemplate}
            />
            <label
              htmlFor={hasSubscriptionFeature('grade_entry_excel') ? "remarks-template-upload" : undefined}
              className={`btn-template-action ${(isImporting || data.is_locked) ? 'importing' : ''}`}
              title={hasSubscriptionFeature('grade_entry_excel') ? "Upload remarks template" : "Upload Remarks (Premium Required)"}
              onClick={() => {
                if (!hasSubscriptionFeature('grade_entry_excel')) {
                  setUpsellFeature('grade_entry_excel');
                  setPremiumUpsellModalOpen(true);
                }
              }}
              style={!hasSubscriptionFeature('grade_entry_excel') ? { filter: 'grayscale(0.8)', opacity: 0.8, cursor: 'pointer' } : {}}
            >
              {isImporting ? <Loader2 className="spinner-small" /> : <Upload size={16} />}
              <span className="btn-text-desktop">
                {isImporting ? 'Importing...' : 'Import'}
              </span>
              {!hasSubscriptionFeature('grade_entry_excel') && <span style={{ fontSize: '10px', marginLeft: '4px' }}>🔒</span>}
            </label>
          </div>
          <button
            className="btn-magic-fill"
            onClick={() => {
              if (!hasSubscriptionFeature('ai_remarks')) {
                setUpsellFeature('ai_remarks');
                setPremiumUpsellModalOpen(true);
                return;
              }
              handleMagicFill();
            }}
            disabled={saving || data.is_locked || isGeneratingAI}
            title={hasSubscriptionFeature('ai_remarks') ? "Auto-generate AI remarks for all pending students" : "AI Remarks (Premium Required)"}
            style={!hasSubscriptionFeature('ai_remarks') ? { filter: 'grayscale(0.8)', opacity: 0.8 } : {}}
          >
            {isGeneratingAI ? <Loader2 className="spinner-small" /> : <Star size={16} />}
            <span className="btn-text-desktop">
              {isGeneratingAI ? 'Generating...' : 'AI Auto-Fill'}
              {!hasSubscriptionFeature('ai_remarks') && ' 🔒'}
            </span>
          </button>
          <button
            className="btn-save-premium"
            onClick={handleSave}
            disabled={saving || dirtyCount === 0 || data.is_locked}
          >
            {saving ? <Loader2 className="spinner-small" /> : <Save size={16} />}
            <span className="btn-text-desktop">{saving ? 'Saving...' : 'Save All'}</span>
          </button>
        </div>
      </header>

      <NeedHelpPanel
        purpose="AI Auto-Fill helps you write a personalised comment for each student. It looks at the student information already recorded and gives you an editable draft. Nothing is saved automatically."
        commonTasks={[
          'Generate comments for students who do not have one yet.',
          'Read and edit each suggested comment.',
          'Complete the conduct rating and interests.',
          'Save the comments after you are satisfied with them.'
        ]}
        helpfulTip="The AI is an assistant, not the final decision-maker. Please make sure every comment accurately reflects the student before saving."
        helpContent={(
          <div className="remarks-help-method">
            <h3>How remarks are generated</h3>
            <p><strong>School work:</strong> the AI looks at how the student performed across the subjects and class activities recorded for the term. It may recognise areas where the student is doing well and areas where more support is needed.</p>
            <p><strong>Attendance:</strong> the AI considers how regularly the student attended compared with the school days available during the term. It does not treat holidays or closed school days as missed attendance.</p>
            <p><strong>Progress:</strong> when an earlier term is available, the AI compares the student&apos;s current performance and attendance with that earlier term. It may describe the student as improving, staying steady, or needing additional support.</p>
            <p><strong>Conduct and interests:</strong> the AI uses the conduct rating and interests entered by the class teacher to make the wording more personal. Conduct is based on the teacher&apos;s observations, not on marks or attendance alone.</p>
            <p><strong>The final comment:</strong> the AI brings these observations together into a short, encouraging comment with a useful next step. If any data source is unavailable (e.g. no attendance records yet), the AI focuses on what is available.</p>
            <p><strong>Your review matters:</strong> every AI comment is only a suggestion. Read it carefully, correct anything that is not accurate, and save it only when it represents the student fairly.</p>
          </div>
        )}
      />

      {importResult && (
        <div className={`remarks-import-banner ${importResult.success ? 'success' : 'error'}`}>
          <div className="remarks-import-message">
            {importResult.success ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <div>
              <p>{importResult.message}</p>
              {importResult.errors?.length > 0 && (
                <small>{importResult.errors.slice(0, 3).join(' | ')}</small>
              )}
            </div>
          </div>
          <button className="close-feedback" onClick={() => setImportResult(null)} title="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      <section className="remarks-tools">
        <div className="search-box-premium">
          <Search size={18} />
          <input
            type="text"
            placeholder="Search students by name or admission number..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="tool-stats">
          <span>Total: <strong>{data.students.length}</strong></span>
          <span>Drafted: <strong>{data.students.filter(s => s.remark).length}</strong></span>
        </div>
      </section>

      <div className="remarks-grid-premium">
        {filteredStudents.length > 0 ? filteredStudents.map((s, idx) => (
          <div
            key={s.id}
            className={`premium-remark-card ${s.isDirty ? 'dirty' : ''} ${data.is_locked ? 'locked' : ''}`}
            style={{ animationDelay: `${idx * 0.05}s` }}
          >
            <div className="card-top">
              <div className="student-profile-mini">
                <div className="avatar-letter">{s.name.charAt(0)}</div>
                <div className="names">
                  <h3>{s.name}</h3>
                  <code>{s.admission_number}</code>
                </div>
              </div>
              <div className="card-badge">
                {s.remark ? <div className="badge success">Complete</div> : <div className="badge neutral">Pending</div>}
              </div>
            </div>

            <div className="card-body">
              <div className="input-row">
                <div className="input-group">
                  <label><Star size={14} /> Conduct Rating</label>
                  <select
                    value={s.conduct || ''}
                    disabled={data.is_locked}
                    onChange={(e) => handleChange(s.id, 'conduct', e.target.value)}
                  >
                    <option value="">Select conduct...</option>
                    {conductOptions.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div className="input-group">
                  <label><Heart size={14} /> Student Interests</label>
                  <input
                    type="text"
                    placeholder="e.g. Football, Music"
                    value={s.interest || ''}
                    disabled={data.is_locked}
                    onChange={(e) => handleChange(s.id, 'interest', e.target.value)}
                  />
                </div>
              </div>

              <div className="input-row">
                <div className="input-group">
                  <label>Promotion Decision</label>
                  <select
                    value={s.promotion_decision || ''}
                    disabled={data.is_locked}
                    onChange={(e) => handleChange(s.id, 'promotion_decision', e.target.value)}
                  >
                    <option value="">Select decision...</option>
                    <option value="PROMOTE">PROMOTE</option>
                    <option value="REPEAT">REPEAT</option>
                    <option value="COMPLETE">COMPLETE</option>
                    <option value="WITHDRAW">WITHDRAW</option>
                    <option value="TRANSFER_OUT">TRANSFER_OUT</option>
                  </select>
                </div>

                <div className="input-group">
                  <label>Destination Form</label>
                  {(s.promotion_decision === 'PROMOTE') ? (
                    <select
                      value={s.promotion_to_form || ''}
                      disabled={data.is_locked}
                      onChange={(e) => handleChange(s.id, 'promotion_to_form', e.target.value ? Number(e.target.value) : null)}
                    >
                      <option value="">Select destination...</option>
                      {Array.isArray(s.to_form_options) && s.to_form_options.length > 0 ? (
                        s.to_form_options.map(f => (
                          <option key={f.id} value={f.id}>{f.name}</option>
                        ))
                      ) : (
                        <option value="">No destination forms available</option>
                      )}
                    </select>
                  ) : (
                    <select value="" disabled>
                      <option value="">—</option>
                    </select>
                  )}
                </div>
              </div>

              <div className="input-group full">
                <label><MessageSquare size={14} /> Narrative Remarks</label>
                <textarea
                  placeholder="Enter a descriptive narrative about the student's academic and behavioral progress..."
                  value={s.remark || ''}
                  disabled={data.is_locked}
                  rows="3"
                  onChange={(e) => handleChange(s.id, 'remark', e.target.value)}
                />
                <div className="textarea-footer">
                  <span className="char-count">{s.remark?.length || 0} characters</span>
                  {s.isDirty && <span className="dirty-indicator">Unsaved changes</span>}
                </div>
              </div>
            </div>
          </div>
        )) : (
          <div className="no-students">
            <p>No students match your search criteria.</p>
          </div>
        )}
      </div>

      {isMobile && (
        <div className="sticky-action-bar-mobile">
          <div className="bar-info">
            {dirtyCount > 0 ? (
              <span className="unsaved-badge-bar">{dirtyCount} change{dirtyCount !== 1 ? 's' : ''}</span>
            ) : (
              <span className="safe-badge">All synced</span>
            )}
          </div>
          <div className="bar-actions">
            {/* <button className="btn-magic-fill" 
            onClick={handleMagicFill} disabled={data.is_locked}>
              <Star size={18} />
            </button> */}
            <button
              className="btn-save-premium"
              onClick={handleSave}
              disabled={saving || dirtyCount === 0 || data.is_locked}
            >
              {saving ? <Loader2 className="spinner" size={18} /> : <Save size={18} />}

            </button>
          </div>
        </div>
      )}

    </div>
  )
}
