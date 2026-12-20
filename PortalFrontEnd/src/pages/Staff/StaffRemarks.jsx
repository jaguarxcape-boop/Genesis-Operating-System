import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  FileDown,
  Heart,
  Lightbulb,
  Loader2,
  Lock,
  MessageSquare,
  Save,
  Search,
  Star,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  teacherGetAssessmentTemplate,
  teacherGetClassStudents,
  teacherGetAssignments,
  teacherImportRemarksChunked,
  teacherSubmitRemarks,
  teacherGenerateAIRemarks,
} from '../../api/staff/teacher';
import { PATHS } from '../../routes/paths';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import AILoadingProgress from '../../components/Common/AILoadingProgress';
import NeedHelpPanel from '../Admin/Finance/components/NeedHelpPanel';
import { useAuthStore } from '../../store/authStore';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';
import { fadeSlideUp } from '../../motion/presets';
import { cn } from '../../lib/utils';

const fallbackConductRatings = [
  'EXCELLENT',
  'VERY GOOD',
  'GOOD',
  'FAIR',
  'NEEDS IMPROVEMENT',
];

export default function StaffRemarks() {
  const { formId } = useParams();
  const navigate = useNavigate();
  const { notify } = usePremiumNotification();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ students: [], is_locked: false, conduct_options: [] });
  const [assignments, setAssignments] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [saving, setSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [promotionBlockedModalOpen, setPromotionBlockedModalOpen] = useState(false);
  const promotionBlockedModalShownRef = useRef(false);

  const [premiumUpsellModalOpen, setPremiumUpsellModalOpen] = useState(false);
  const [upsellFeature, setUpsellFeature] = useState('ai_remarks');

  const hasSubscriptionFeature = useAuthStore((state) => state.hasSubscriptionFeature);

  const loadRemarks = async () => {
    const res = await teacherGetClassStudents(formId, 'FORM');
    setData({
      students: res.students.map((s) => ({
        ...s,
        isDirty: false,
        promotion_decision: s.promotion_decision || '',
        promotion_to_form: s.promotion_to_form || null,
      })),
      is_locked: res.is_locked,
      conduct_options: res.conduct_options || [],
    });
  };

  useEffect(() => {
    async function init() {
      try {
        setLoading(true);
        if (!formId) {
          const res = await teacherGetAssignments();
          setAssignments(res.forms || []);
        } else {
          await loadRemarks();
        }
      } catch (err) {
        notify(err?.message || 'Failed to load data.', 'error');
      } finally {
        setLoading(false);
      }
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId]);

  const handleChange = (studentId, field, value) => {
    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) => {
        if (s.id !== studentId) return s;

        if (field === 'promotion_decision') {
          const newDecision = value || '';
          if (newDecision !== 'PROMOTE' && newDecision !== 'REPEAT') {
            return {
              ...s,
              promotion_decision: newDecision,
              promotion_to_form: null,
              isDirty: true,
            };
          }
          return { ...s, promotion_decision: newDecision, isDirty: true };
        }

        return { ...s, [field]: value, isDirty: true };
      }),
    }));
  };

  const handleDownloadTemplate = async () => {
    if (!formId) return;
    try {
      setIsExporting(true);
      const filename = `Class_Remarks_${new Date().toISOString().split('T')[0]}.xlsx`;
      await teacherGetAssessmentTemplate(formId, filename, 'remarks');
    } catch {
      notify('Failed to generate remarks template.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportTemplate = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setIsImporting(true);
      setImportResult(null);
      const response = await teacherImportRemarksChunked(file, () => {}, formId);

      let totalUpdated = 0;
      let totalErrors = 0;
      let allErrors = [];

      response.forEach((res) => {
        if (res.updated_count) totalUpdated += res.updated_count;
        if (res.error_count !== undefined) totalErrors += res.error_count;
        else if (res.errors) totalErrors += res.errors.length;
        if (res.errors) allErrors = allErrors.concat(res.errors);
      });

      setImportResult({
        success: totalErrors === 0,
        message: `Successfully processed ${totalUpdated} student remark${
          totalUpdated === 1 ? '' : 's'
        }.${totalErrors > 0 ? ` ${totalErrors} row issue${totalErrors === 1 ? '' : 's'} found.` : ''}`,
        errors: allErrors,
      });
      await loadRemarks();
    } catch (err) {
      setImportResult({
        success: false,
        message: err.message || 'Failed to import remarks template.',
        errors: [],
      });
    } finally {
      setIsImporting(false);
      event.target.value = '';
    }
  };

  const handleSave = async () => {
    const dirtyStudents = data.students.filter((s) => s.isDirty);
    if (dirtyStudents.length === 0) return;

    const hasPromoteOrRepeatInPayload = dirtyStudents.some(
      (s) =>
        (s.promotion_decision || '').toUpperCase() === 'PROMOTE' ||
        (s.promotion_decision || '').toUpperCase() === 'REPEAT'
    );

    try {
      setSaving(true);
      const payload = dirtyStudents.map((s) => ({
        remark_id: s.remark_id,
        remark: s.remark,
        conduct: s.conduct,
        interest: s.interest,
        promotion_decision: s.promotion_decision || '',
        to_form: s.promotion_to_form || null,
      }));

      const res = await teacherSubmitRemarks(payload);

      if (
        hasPromoteOrRepeatInPayload &&
        res?.promotion_blocked === true &&
        !promotionBlockedModalShownRef.current
      ) {
        promotionBlockedModalShownRef.current = true;
        setPromotionBlockedModalOpen(true);
      }

      setData((prev) => ({
        ...prev,
        students: prev.students.map((s) => ({ ...s, isDirty: false })),
      }));

      notify(`Saved remarks & promotions for ${dirtyStudents.length} students.`, 'success');
    } catch (err) {
      notify(err?.message || 'Save failed. Please try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMagicFill = async () => {
    if (data.is_locked || !formId) return;

    if (!hasSubscriptionFeature('ai_remarks')) {
      setUpsellFeature('ai_remarks');
      setPremiumUpsellModalOpen(true);
      return;
    }

    const pendingStudents = data.students.filter((s) => !s.remark || s.remark.trim() === '');
    if (pendingStudents.length === 0) {
      notify('All students already have remarks.', 'info');
      return;
    }

    const studentsMissingConduct = pendingStudents.filter(
      (s) => !s.conduct || s.conduct.trim() === ''
    );
    if (studentsMissingConduct.length > 0) {
      notify(
        `Enter a conduct rating for ${studentsMissingConduct.length} student${
          studentsMissingConduct.length === 1 ? '' : 's'
        } before generating remarks.`,
        'warning'
      );
      return;
    }

    try {
      setIsGeneratingAI(true);
      const payload = pendingStudents.map((s) => ({
        id: s.id,
        name: s.name,
        conduct: s.conduct,
        interest: s.interest,
      }));
      const res = await teacherGenerateAIRemarks(formId, payload);
      const aiRemarks = res.remarks || [];

      if (aiRemarks.length > 0) {
        setData((prev) => ({
          ...prev,
          students: prev.students.map((s) => {
            const generated = aiRemarks.find((ar) => ar.student_id === s.id);
            return generated ? { ...s, remark: generated.remark, isDirty: true } : s;
          }),
        }));
        notify(`AI generated remarks for ${aiRemarks.length} students.`, 'success');
      } else {
        notify('AI generation failed or returned no results.', 'error');
      }
    } catch (err) {
      notify(err?.message || 'Failed to generate AI remarks.', 'error');
    } finally {
      setIsGeneratingAI(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!formId) {
    return (
      <motion.div
        variants={fadeSlideUp}
        initial="initial"
        animate="animate"
        className="mx-auto max-w-5xl space-y-6"
      >
        <PageHeader
          eyebrow="Form Tutor Workspace"
          title="Student Remarks"
          description="Select a class to begin narrative grading for this term."
        />
        {assignments.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {assignments.map((fa) => (
              <Card
                key={fa.id}
                interactive
                className="cursor-pointer"
                onClick={() => navigate(PATHS.STAFF.REMARKS(fa.id))}
              >
                <CardContent className="flex flex-col items-start gap-3 p-5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] bg-accent-soft text-accent">
                    <Users className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-fg-primary">
                      {fa.name}
                    </h3>
                    <p className="text-xs text-fg-muted">{fa.department}</p>
                  </div>
                  <Button size="sm" className="mt-1">
                    Enter Remarks
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={AlertCircle}
            title="No form tutor assignments found"
            description="No form tutor assignments found for the current term."
            action={
              <Button variant="secondary" onClick={() => navigate(PATHS.COMMON.DASHBOARD)}>
                Back to Dashboard
              </Button>
            }
          />
        )}
      </motion.div>
    );
  }

  const filteredStudents = data.students.filter(
    (s) =>
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.admission_number.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const dirtyCount = data.students.filter((s) => s.isDirty).length;
  const conductOptions =
    data.conduct_options.length > 0 ? data.conduct_options : fallbackConductRatings;
  const hasExcelPerm = hasSubscriptionFeature('grade_entry_excel');
  const hasAiPerm = hasSubscriptionFeature('ai_remarks');

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-6 pb-20 md:pb-6"
    >
      <PageHeader
        eyebrow="Form Tutor Workspace"
        title="Student Remarks"
        description="Narrative assessments, conduct ratings, and promotion decisions."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(PATHS.COMMON.DASHBOARD)}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Dashboard</span>
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={handleDownloadTemplate}
              disabled={isExporting || isImporting}
              title="Download remarks template"
            >
              {isExporting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <FileDown className="h-4 w-4" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Template</span>
            </Button>

            <div>
              <input
                type="file"
                id="remarks-template-upload"
                accept=".xlsx"
                hidden
                disabled={isImporting || data.is_locked || !hasExcelPerm}
                onChange={handleImportTemplate}
              />
              {hasExcelPerm ? (
                <Button asChild variant="secondary" size="sm" disabled={isImporting || data.is_locked}>
                  <label htmlFor="remarks-template-upload" className="cursor-pointer">
                    {isImporting ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">
                      {isImporting ? 'Importing...' : 'Import'}
                    </span>
                  </label>
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setUpsellFeature('grade_entry_excel');
                    setPremiumUpsellModalOpen(true);
                  }}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Import</span>
                  <Lock className="h-3 w-3 text-warning" aria-hidden="true" />
                </Button>
              )}
            </div>

            <Button
              variant="soft"
              size="sm"
              onClick={handleMagicFill}
              disabled={saving || data.is_locked || isGeneratingAI}
            >
              {isGeneratingAI ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Star className="h-4 w-4" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {isGeneratingAI ? 'Generating...' : 'AI Auto-Fill'}
              </span>
              {!hasAiPerm && <Lock className="h-3 w-3 text-warning" aria-hidden="true" />}
            </Button>

            <Button
              size="sm"
              onClick={handleSave}
              loading={saving}
              disabled={saving || dirtyCount === 0 || data.is_locked}
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'Saving...' : `Save All${dirtyCount ? ` (${dirtyCount})` : ''}`}</span>
            </Button>
          </div>
        }
      />

      <NeedHelpPanel
        purpose="AI Auto-Fill helps you write a personalised comment for each student. It looks at the student information already recorded and gives you an editable draft. Nothing is saved automatically."
        commonTasks={[
          'Generate comments for students who do not have one yet.',
          'Read and edit each suggested comment.',
          'Complete the conduct rating and interests.',
          'Save the comments after you are satisfied with them.',
        ]}
        helpfulTip="The AI is an assistant, not the final decision-maker. Please make sure every comment accurately reflects the student before saving."
        helpContent={
          <div className="space-y-2 text-xs leading-relaxed">
            <h3 className="font-semibold">How remarks are generated</h3>
            <p>
              <strong>School work:</strong> evaluates performance across subjects and class
              activities recorded for the term.
            </p>
            <p>
              <strong>Attendance &amp; progress:</strong> considers attendance regularity and
              progress relative to earlier terms.
            </p>
            <p>
              <strong>Conduct and interests:</strong> personalises wording using the conduct rating
              and interests entered by the class teacher.
            </p>
          </div>
        }
      />

      {importResult && (
        <div
          role="status"
          className={cn(
            'flex items-start justify-between gap-3 rounded-[var(--radius-lg)] border p-4 text-xs',
            importResult.success
              ? 'border-success/30 bg-success-soft text-success'
              : 'border-danger/30 bg-danger-soft text-danger'
          )}
        >
          <div className="flex items-start gap-2.5">
            {importResult.success ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <div>
              <p className="font-medium">{importResult.message}</p>
              {importResult.errors?.length > 0 && (
                <small className="block opacity-90">
                  {importResult.errors.slice(0, 3).join(' | ')}
                </small>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setImportResult(null)}
            aria-label="Dismiss"
            className="rounded p-1 hover:bg-surface-raised"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Search & Stats */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
            aria-hidden="true"
          />
          <Input
            type="search"
            placeholder="Search students by name or admission number..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Search students"
            className="pl-10"
          />
        </div>
        <div className="flex items-center gap-3 text-xs text-fg-muted">
          <span>
            Total: <strong className="text-fg-primary">{data.students.length}</strong>
          </span>
          <span>
            Drafted:{' '}
            <strong className="text-accent">
              {data.students.filter((s) => s.remark).length}
            </strong>
          </span>
        </div>
      </div>

      {/* Student Cards */}
      {filteredStudents.length === 0 ? (
        <EmptyState
          title="No matching students"
          description="No students match your search criteria."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredStudents.map((s) => (
            <Card
              key={s.id}
              className={cn(
                s.isDirty && 'border-accent/60',
                data.is_locked && 'opacity-75'
              )}
            >
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft font-display text-sm font-bold text-accent">
                      {s.name.charAt(0)}
                    </div>
                    <div>
                      <h3 className="font-display text-sm font-semibold text-fg-primary">
                        {s.name}
                      </h3>
                      <code className="font-mono text-xs text-fg-muted">{s.admission_number}</code>
                    </div>
                  </div>
                  <Badge variant={s.remark ? 'success' : 'default'}>
                    {s.remark ? 'Complete' : 'Pending'}
                  </Badge>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-fg-secondary">
                      <Star className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                      <span>Conduct Rating</span>
                    </label>
                    <select
                      value={s.conduct || ''}
                      disabled={data.is_locked}
                      onChange={(e) => handleChange(s.id, 'conduct', e.target.value)}
                      className="flex min-h-10 w-full rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs text-fg-primary focus-visible:border-accent focus-visible:outline-none disabled:opacity-50"
                    >
                      <option value="">Select conduct...</option>
                      {conductOptions.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-fg-secondary">
                      <Heart className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                      <span>Student Interests</span>
                    </label>
                    <Input
                      type="text"
                      placeholder="e.g. Football, Music"
                      value={s.interest || ''}
                      disabled={data.is_locked}
                      onChange={(e) => handleChange(s.id, 'interest', e.target.value)}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-fg-secondary">
                      Promotion Decision
                    </label>
                    <select
                      value={s.promotion_decision || ''}
                      disabled={data.is_locked}
                      onChange={(e) => handleChange(s.id, 'promotion_decision', e.target.value)}
                      className="flex min-h-10 w-full rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs text-fg-primary focus-visible:border-accent focus-visible:outline-none disabled:opacity-50"
                    >
                      <option value="">Select decision...</option>
                      <option value="PROMOTE">PROMOTE</option>
                      <option value="REPEAT">REPEAT</option>
                      <option value="COMPLETE">COMPLETE</option>
                      <option value="WITHDRAW">WITHDRAW</option>
                      <option value="TRANSFER_OUT">TRANSFER_OUT</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-fg-secondary">
                      Destination Form
                    </label>
                    {s.promotion_decision === 'PROMOTE' ? (
                      <select
                        value={s.promotion_to_form || ''}
                        disabled={data.is_locked}
                        onChange={(e) =>
                          handleChange(
                            s.id,
                            'promotion_to_form',
                            e.target.value ? Number(e.target.value) : null
                          )
                        }
                        className="flex min-h-10 w-full rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs text-fg-primary focus-visible:border-accent focus-visible:outline-none disabled:opacity-50"
                      >
                        <option value="">Select destination...</option>
                        {Array.isArray(s.to_form_options) && s.to_form_options.length > 0 ? (
                          s.to_form_options.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))
                        ) : (
                          <option value="">No destination forms available</option>
                        )}
                      </select>
                    ) : (
                      <select
                        value=""
                        disabled
                        className="flex min-h-10 w-full rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs text-fg-muted opacity-50"
                      >
                        <option value="">—</option>
                      </select>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-fg-secondary">
                    <MessageSquare className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    <span>Narrative Remarks</span>
                  </label>
                  <Textarea
                    placeholder="Enter a descriptive narrative about the student's academic and behavioral progress..."
                    value={s.remark || ''}
                    disabled={data.is_locked}
                    rows={3}
                    onChange={(e) => handleChange(s.id, 'remark', e.target.value)}
                  />
                  <div className="flex items-center justify-between text-[11px] text-fg-muted">
                    <span>{s.remark?.length || 0} characters</span>
                    {s.isDirty && <Badge variant="warning">Unsaved changes</Badge>}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Mobile Sticky Save Bar */}
      <div className="fixed inset-x-0 bottom-16 z-30 flex items-center justify-between gap-3 border-t border-border-subtle bg-surface-raised/95 px-4 py-3 backdrop-blur-md md:hidden">
        <div>
          {dirtyCount > 0 ? (
            <Badge variant="warning">
              {dirtyCount} change{dirtyCount !== 1 ? 's' : ''}
            </Badge>
          ) : (
            <Badge variant="success">All synced</Badge>
          )}
        </div>
        <Button
          size="sm"
          onClick={handleSave}
          loading={saving}
          disabled={saving || dirtyCount === 0 || data.is_locked}
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          <span>Save All</span>
        </Button>
      </div>

      {/* Promotion Blocked Dialog */}
      <Dialog open={promotionBlockedModalOpen} onOpenChange={setPromotionBlockedModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Promotion can’t be saved yet</DialogTitle>
            <DialogDescription>
              Your school needs to create the next Academic Year before promotions can be applied.
              Please contact your school admin.
            </DialogDescription>
          </DialogHeader>
          <p className="text-xs text-fg-muted">
            Tip: Ask your admin to activate the next Academic Year in the rollover workflow.
          </p>
          <DialogFooter>
            <Button
              onClick={() => {
                setPromotionBlockedModalOpen(false);
                navigate(PATHS.COMMON.DASHBOARD);
              }}
            >
              Go to Dashboard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Upsell Dialog */}
      <Dialog open={premiumUpsellModalOpen} onOpenChange={setPremiumUpsellModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {upsellFeature === 'ai_remarks'
                ? 'Upgrade to Super Intelligence'
                : 'Upgrade to Convenience Plan'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm text-fg-secondary">
            {upsellFeature === 'ai_remarks' ? (
              <>
                <p>
                  The <strong className="text-fg-primary">AI Remarks Auto-Fill</strong> feature is
                  not included in your current subscription plan.
                </p>
                <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-success/30 bg-success-soft p-3 text-xs text-fg-primary">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  <span>
                    With AI Remarks, you can instantly generate personalized, context-aware
                    narrative comments for every student with one click.
                  </span>
                </div>
                <p>
                  Contact your school administrator to upgrade to{' '}
                  <strong className="text-fg-primary">Super Intelligence</strong>.
                </p>
              </>
            ) : (
              <>
                <p>
                  The <strong className="text-fg-primary">Excel Remarks Upload</strong> feature is
                  not included in your current subscription plan.
                </p>
                <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--accent-primary-border)] bg-accent-soft p-3 text-xs text-fg-primary">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  <span>
                    Download a template and paste remarks offline before uploading to update the
                    whole class at once.
                  </span>
                </div>
                <p>
                  Contact your school administrator to upgrade to{' '}
                  <strong className="text-fg-primary">Convenience</strong> or{' '}
                  <strong className="text-fg-primary">Super Intelligence</strong>.
                </p>
              </>
            )}
          </div>
          <DialogFooter>
            <Button onClick={() => setPremiumUpsellModalOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* AI Generating Dialog */}
      <Dialog open={isGeneratingAI} onOpenChange={() => {}}>
        <DialogContent showClose={false}>
          <DialogHeader>
            <DialogTitle>AI Remarks Generation</DialogTitle>
          </DialogHeader>
          <AILoadingProgress
            title="Preparing student remarks"
            subtitle="Reviewing the available student records."
          />
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
