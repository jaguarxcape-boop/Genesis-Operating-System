import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Award,
  BookOpen,
  Calendar,
  ChevronRight,
  Clock,
  Gavel,
  Lightbulb,
  MessagesSquare,
  Minus,
  Scale,
  TrendingDown,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTitle } from '../../hooks/useTitle';
import { getDashboard } from '../../api/common/dashboard';
import { apiPost } from '../../api/auth/client';
import { PATHS } from '../../routes/paths';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Textarea } from '../../components/ui/Textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/Table';
import { fadeSlideUp, staggerContainer, staggerItem } from '../../motion/presets';
import { cn } from '../../lib/utils';

export default function StudentDashboard() {
  useTitle('Student Portal');
  const { user } = useAuth();
  const navigate = useNavigate();
  const { notify } = usePremiumNotification();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showConductModal, setShowConductModal] = useState(false);
  const [appealIncidentId, setAppealIncidentId] = useState(null);
  const [appealReason, setAppealReason] = useState('');
  const [appealing, setAppealing] = useState(false);

  const handleAppealSubmit = async (e) => {
    e.preventDefault();
    if (!appealReason.trim()) return;
    try {
      setAppealing(true);
      await apiPost(`/admin/students/disciplinary/${appealIncidentId}/appeal/`, {
        appeal_reason: appealReason,
      });
      const response = await getDashboard();
      setData(response);
      setAppealIncidentId(null);
      setAppealReason('');
      notify('Appeal submitted successfully to the disciplinary committee.', 'success');
    } catch (err) {
      notify(err.message || 'Failed to submit appeal.', 'error');
    } finally {
      setAppealing(false);
    }
  };

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        setLoading(true);
        const response = await getDashboard();
        setData(response);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchDashboard();
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-32 w-full" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    const errorMessage = error || "We couldn't retrieve your dashboard data right now.";
    const isLifecycleClosed =
      errorMessage.toLowerCase().includes('term') ||
      errorMessage.toLowerCase().includes('year is inactive') ||
      errorMessage.toLowerCase().includes('restricted');

    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={isLifecycleClosed ? Clock : AlertCircle}
          title={isLifecycleClosed ? 'Session Transition' : 'System Error'}
          description={
            isLifecycleClosed
              ? 'The academic session is currently sealed for term-end processing. Your dashboard will automatically unlock once administration initializes the next cycle.'
              : errorMessage
          }
          action={
            <Button variant="secondary" onClick={() => window.location.reload()}>
              {isLifecycleClosed ? 'Refresh Status' : 'Try Again'}
            </Button>
          }
        />
      </div>
    );
  }

  const {
    active_year,
    active_term,
    current_form,
    academic_level,
    form_teacher,
    avg_grade,
    attendance_percentage,
    subjects_completed,
    subjects_total,
    recent_grades,
    term_remark,
    performance_trend,
    is_term_locked,
    attendance_summary,
    session_status,
    results_released,
    conduct,
  } = data;

  const isArchived = session_status === 'TERM_INACTIVE';
  const firstName = user?.full_name?.split(' ')[0] || 'Student';

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-6"
    >
      {isArchived && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-[var(--radius-lg)] border border-warning/30 bg-warning-soft px-4 py-3 text-xs font-medium text-warning"
        >
          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Institutional Archive View: No active term detected. You are viewing historical
            records.
          </span>
        </div>
      )}

      <PageHeader
        eyebrow={`${active_term} · Academic Session ${active_year}`}
        title={`Welcome back, ${firstName}`}
        description={`${current_form || 'Unassigned Form'} · ${academic_level || 'Basic/SHS'}`}
        actions={
          <div className="flex items-center gap-3 rounded-[var(--radius-lg)] border border-border-subtle bg-surface px-3.5 py-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft text-sm font-bold text-accent">
              {form_teacher?.avatar ? (
                <img
                  src={form_teacher.avatar}
                  alt={form_teacher.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                form_teacher?.name?.charAt(0) || 'T'
              )}
            </div>
            <div className="text-left text-xs">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-fg-muted">
                Class Teacher
              </span>
              <span className="font-semibold text-fg-primary">
                {form_teacher?.name || 'Not Assigned'}
              </span>
            </div>
          </div>
        }
      />

      {/* KPI Grid */}
      <motion.div
        variants={staggerContainer}
        initial="initial"
        animate="animate"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <motion.div variants={staggerItem}>
          <Card
            interactive
            onClick={() => navigate(PATHS.STUDENT.SUBJECTS)}
            className="h-full cursor-pointer"
          >
            <CardContent className="flex h-full flex-col justify-between gap-3 p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                  Academic Subjects
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-accent-soft text-accent">
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <div className="space-y-2">
                <p className="font-display text-2xl font-bold text-fg-primary">
                  {results_released
                    ? `${subjects_completed || 0} / ${subjects_total || 0}`
                    : 'Auditing...'}
                </p>
                {results_released && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken">
                    <div
                      className="h-full rounded-full bg-accent transition-all"
                      style={{
                        width: `${
                          subjects_total > 0 ? (subjects_completed / subjects_total) * 100 : 0
                        }%`,
                      }}
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={staggerItem}>
          <Card
            interactive
            onClick={() => navigate(PATHS.STUDENT.GRADES)}
            className="h-full cursor-pointer"
          >
            <CardContent className="flex h-full flex-col justify-between gap-3 p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                  Current Average
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-success-soft text-success">
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <div className="space-y-1">
                <div className="font-display text-2xl font-bold text-fg-primary">
                  {results_released ? (
                    avg_grade !== null && avg_grade !== undefined ? (
                      avg_grade.toFixed(1)
                    ) : (
                      '—'
                    )
                  ) : (
                    <Badge variant="warning">Pending Release</Badge>
                  )}
                </div>
                {results_released ? (
                  performance_trend !== null && performance_trend !== undefined ? (
                    <p
                      className={cn(
                        'inline-flex items-center gap-1 text-xs font-medium',
                        performance_trend >= 0 ? 'text-success' : 'text-danger'
                      )}
                    >
                      {performance_trend >= 0 ? (
                        <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{Math.abs(performance_trend).toFixed(1)}% vs last term</span>
                    </p>
                  ) : (
                    <p className="inline-flex items-center gap-1 text-xs text-fg-muted">
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Stable vs last term</span>
                    </p>
                  )
                ) : (
                  <p className="text-xs text-fg-muted">Vetting in progress...</p>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={staggerItem}>
          <Card
            interactive
            onClick={() => navigate(PATHS.STUDENT.ATTENDANCE)}
            className="h-full cursor-pointer"
          >
            <CardContent className="flex h-full flex-col justify-between gap-3 p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                  Attendance Rate
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-accent-soft text-accent">
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <div className="space-y-1">
                <p className="font-display text-2xl font-bold text-fg-primary">
                  {attendance_percentage !== undefined
                    ? `${attendance_percentage.toFixed(0)}%`
                    : '—'}
                </p>
                <p className="text-xs text-fg-muted">
                  {attendance_summary?.present || 0} Days Present
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={staggerItem}>
          <Card
            interactive
            onClick={() => setShowConductModal(true)}
            className="h-full cursor-pointer"
          >
            <CardContent className="flex h-full flex-col justify-between gap-3 p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                  Conduct {conduct?.grade?.split(' ')[1] || '(A)'}
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-gold-soft text-gold">
                  <Gavel className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <div className="space-y-1">
                <p
                  className={cn(
                    'font-display text-2xl font-bold',
                    conduct?.score < 0 ? 'text-danger' : 'text-success'
                  )}
                >
                  {conduct?.score >= 0 ? `+${conduct?.score}` : conduct?.score}
                </p>
                <p className="text-xs text-fg-muted">
                  Eligibility: {conduct?.promotion_status || 'Promoted'}
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </motion.div>

      {/* Logistics & Narrative */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-gold" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-fg-primary">
                Term Logistics
              </h2>
            </div>

            <dl className="divide-y divide-border-subtle text-sm">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-fg-muted">Term Status</dt>
                <dd>
                  <Badge
                    variant={
                      is_term_locked ? 'default' : results_released ? 'success' : 'warning'
                    }
                  >
                    {is_term_locked
                      ? 'Term Finalized'
                      : results_released
                      ? 'Active Session'
                      : 'Auditing Results'}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-fg-muted">Release Phase</dt>
                <dd>
                  <Badge variant={results_released ? 'success' : 'default'}>
                    {results_released ? 'Published' : 'Confidential'}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-fg-muted">Current Form</dt>
                <dd className="font-semibold text-fg-primary">{current_form}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-fg-muted">Academic Category</dt>
                <dd className="font-semibold text-fg-primary">{academic_level}</dd>
              </div>
            </dl>

            <Button
              className="w-full"
              disabled={isArchived}
              onClick={() => !isArchived && navigate(PATHS.STUDENT.REPORT_CARD_ACTIVE)}
            >
              <span>{isArchived ? 'Terminal Locked' : 'Access Assessment Terminal'}</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
            <div className="flex items-center gap-2">
              <MessagesSquare className="h-4 w-4 text-accent" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-fg-primary">
                Teacher&apos;s Narrative
              </h2>
            </div>

            <blockquote className="flex-1 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-sunken/60 p-4 text-sm leading-relaxed text-fg-secondary">
              &ldquo;
              {term_remark ||
                'Official terminal remarks are currently pending final verification by your Class Teacher. Please check back during the examination finalization period.'}
              &rdquo;
            </blockquote>

            <p className="text-right text-xs font-semibold text-fg-muted">
              — {form_teacher?.name || 'Class Teacher'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Recent Performance */}
      {recent_grades && recent_grades.length > 0 && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-success" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-fg-primary">
                Snapshot of Performance
              </h2>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Subject Module</TableHead>
                  <TableHead>Released Score</TableHead>
                  <TableHead>Term Reference</TableHead>
                  <TableHead className="text-right">Status Verification</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recent_grades.map((grade, idx) => (
                  <TableRow key={idx}>
                    <TableCell className="font-medium text-fg-primary">{grade.subject}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-semibold text-fg-primary">
                          {grade.score}
                        </span>
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-sunken">
                          <div
                            className="h-full rounded-full bg-accent"
                            style={{ width: `${Math.min(100, Math.max(0, grade.score))}%` }}
                          />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{grade.term}</TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant={
                          grade.score >= 50 ? 'success' : is_term_locked ? 'default' : 'warning'
                        }
                      >
                        {grade.score >= 50 ? 'Released' : is_term_locked ? 'Verified' : 'Pending'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Conduct & Disciplinary Portfolio Dialog */}
      <Dialog open={showConductModal} onOpenChange={setShowConductModal}>
        <DialogContent className="flex max-h-[88dvh] max-w-3xl flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Conduct &amp; Disciplinary Portfolio</DialogTitle>
            <DialogDescription>
              Track your behavior status, merits, demerits, and promotion standing.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 space-y-6 overflow-y-auto pr-1 text-sm">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken/70 p-3.5">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-fg-muted">
                  Active Conduct Score
                </span>
                <span
                  className={cn(
                    'mt-1 block font-display text-xl font-bold',
                    conduct?.score < 0 ? 'text-danger' : 'text-success'
                  )}
                >
                  {conduct?.score >= 0 ? `+${conduct?.score}` : conduct?.score} pts
                </span>
              </div>
              <div className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken/70 p-3.5">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-fg-muted">
                  Conduct Grade
                </span>
                <span className="mt-1 block font-display text-xl font-bold text-fg-primary">
                  {conduct?.grade}
                </span>
              </div>
              <div className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken/70 p-3.5">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-fg-muted">
                  Promotion Eligibility
                </span>
                <Badge
                  className="mt-1.5"
                  variant={conduct?.promotion_status === 'Held for Conduct' ? 'danger' : 'success'}
                >
                  {conduct?.promotion_status}
                </Badge>
              </div>
            </div>

            {conduct?.remark && (
              <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--accent-primary-border)] bg-accent-soft px-3.5 py-2.5 text-xs text-fg-secondary">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <em>&ldquo;{conduct.remark}&rdquo;</em>
              </div>
            )}

            <section className="space-y-2.5">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-fg-primary">
                <Award className="h-4 w-4 text-success" aria-hidden="true" />
                <span>Positive Behavior &amp; Merit History</span>
              </h3>
              {conduct?.merits?.length === 0 ? (
                <p className="text-xs text-fg-muted">
                  No merit points logged yet for this term. Excel in academics, community service,
                  or leadership to earn merit points!
                </p>
              ) : (
                <div className="space-y-2">
                  {conduct?.merits?.map((merit) => (
                    <div
                      key={merit.id}
                      className="flex items-start gap-3 rounded-[var(--radius-md)] border border-border-subtle bg-surface p-3"
                    >
                      <Badge variant="success" className="font-mono">
                        +{merit.points}
                      </Badge>
                      <div className="min-w-0 text-xs">
                        <p className="font-semibold text-fg-primary">{merit.reason}</p>
                        <p className="text-fg-muted">
                          {new Date(merit.created_at).toLocaleDateString()} · Recorded by{' '}
                          {merit.recorded_by_name}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2.5">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-fg-primary">
                <Scale className="h-4 w-4 text-warning" aria-hidden="true" />
                <span>Disciplinary &amp; Infractions History</span>
              </h3>
              {conduct?.incidents?.length === 0 ? (
                <p className="text-xs text-fg-muted">
                  No disciplinary incidents registered this term. Excellent job maintaining good
                  standing!
                </p>
              ) : (
                <div className="space-y-2.5">
                  {conduct?.incidents?.map((inc) => (
                    <div
                      key={inc.id}
                      className="space-y-2 rounded-[var(--radius-md)] border border-border-subtle bg-surface p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="warning">{inc.severity_display}</Badge>
                          <strong className="text-sm font-semibold text-fg-primary">
                            {inc.title}
                          </strong>
                        </div>
                        <span className="text-fg-muted">{inc.incident_date}</span>
                      </div>
                      <p className="text-fg-secondary">{inc.description}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-fg-muted">
                        <span>
                          <strong className="text-fg-primary">Sanction:</strong>{' '}
                          {inc.sanction_type_display} ({inc.is_served ? 'Served' : 'Pending'})
                        </span>
                        {inc.surcharge_amount > 0 && (
                          <Badge variant="danger">Surcharge: GH₵{inc.surcharge_amount}</Badge>
                        )}
                      </div>
                      {inc.override_justification && (
                        <p className="text-warning">
                          <strong>Justification Note:</strong> {inc.override_justification}
                        </p>
                      )}
                      <div className="pt-1">
                        {inc.appeal_status ? (
                          <Badge variant="accent">
                            Appeal:{' '}
                            {inc.appeal_status === 'PENDING'
                              ? 'Pending Review'
                              : inc.appeal_status === 'APPROVED'
                              ? 'Approved'
                              : 'Rejected'}
                          </Badge>
                        ) : (
                          inc.status === 'RESOLVED' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setAppealIncidentId(inc.id)}
                            >
                              Contest / Appeal
                            </Button>
                          )
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <DialogFooter>
            <Button variant="secondary" onClick={() => setShowConductModal(false)}>
              Close Portfolio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Appeal Dialog */}
      <Dialog
        open={Boolean(appealIncidentId)}
        onOpenChange={(open) => {
          if (!open) setAppealIncidentId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Contest / Appeal Disciplinary Incident</DialogTitle>
            <DialogDescription>
              Provide your explanation or evidence for the disciplinary committee to review.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAppealSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="appeal-reason"
                className="block text-xs font-semibold text-fg-secondary"
              >
                Explain your appeal or justification *
              </label>
              <Textarea
                id="appeal-reason"
                rows={4}
                required
                placeholder="Explain why you are contesting this incident..."
                value={appealReason}
                onChange={(e) => setAppealReason(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAppealIncidentId(null)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={appealing} disabled={appealing}>
                {appealing ? 'Submitting Appeal...' : 'Submit Appeal'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
