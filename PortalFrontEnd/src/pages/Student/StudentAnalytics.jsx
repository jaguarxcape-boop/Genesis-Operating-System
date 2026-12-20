import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Bot,
  CheckCircle2,
  Compass,
  Info,
  Minus,
  Pin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { studentGetAnalytics } from '../../api/student/student';
import AccessRestrictedCard from '../../components/Common/AccessRestrictedCard';
import AIRotatingPulseLoader from '../../components/Common/AIRotatingPulseLoader';
import { PATHS } from '../../routes/paths';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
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

function getStatusBadgeVariant(status) {
  switch (status) {
    case 'Distinction':
      return 'success';
    case 'Credit':
      return 'accent';
    case 'Pass':
      return 'warning';
    default:
      return 'danger';
  }
}

export default function StudentAnalytics() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [withheldData, setWithheldData] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      setError(null);
      setWithheldData(null);
      const response = await studentGetAnalytics(false);
      setData(response);
    } catch (err) {
      if (err.status === 403 && err.data?.withheld) {
        setWithheldData(err.data);
      } else {
        setError(err.message || 'Failed to load diagnostic analytics.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const loadPersonalGuidance = async () => {
    if (data?.ai_coach && data?.has_changed === false) {
      return;
    }
    try {
      setAiLoading(true);
      setAiError(null);
      const response = await studentGetAnalytics(true);
      setData((current) => ({
        ...current,
        ai_coach: response.ai_coach,
        ai_cached: response.ai_cached,
        has_changed: response.has_changed,
        cache_message: response.cache_message,
      }));
    } catch (err) {
      setAiError(err.message || 'Unable to load personal guidance.');
    } finally {
      setAiLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-28 w-full" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (withheldData) {
    return (
      <div className="mx-auto max-w-3xl py-8">
        <AccessRestrictedCard
          title="Analytics Access Restricted"
          message={
            withheldData.message ||
            'Your diagnostic analytics are withheld due to outstanding school fee arrears. Please clear your balance to unlock academic insights.'
          }
          balance={withheldData.balance}
          financePath={PATHS.STUDENT.FINANCE}
          onBack={() => navigate(-1)}
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl py-8">
        <EmptyState
          icon={AlertTriangle}
          title="Unable to Load Diagnostics"
          description={error}
          action={
            <Button variant="secondary" onClick={fetchAnalytics}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Retry</span>
            </Button>
          }
        />
      </div>
    );
  }

  const hasAssessments =
    data && (data.total_assessments > 0 || (data.subjects && data.subjects.length > 0));

  if (!hasAssessments) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <PageHeader
          eyebrow="Performance Insights"
          title="Examination Analytics"
          description="Personalized Best-6 Stanine analysis, syllabus mastery tracking, and targeted revision guidance."
        />
        <EmptyState
          icon={BookOpen}
          title="No Assessment Records Yet"
          description="Diagnostic analysis requires examination records. Once your mock exam scores or terminal grades are entered by your subject teachers, this dashboard will automatically generate your stanine breakdown, core qualifying status, and revision prescriptions."
        />
      </div>
    );
  }

  const {
    aggregate_best6,
    readiness_tier,
    overall_average,
    total_assessments,
    assessment_type,
    core_gatekeeper = {},
    velocity_indicators = {},
    interventions = [],
    performance = {},
    ai_coach,
    has_changed,
  } = data;

  const renderVelocityBadge = (status, delta) => {
    if (status === 'Surging') {
      return (
        <Badge variant="success">
          <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Surging (+{delta})</span>
        </Badge>
      );
    }
    if (status === 'Backsliding') {
      return (
        <Badge variant="danger">
          <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Backsliding ({delta})</span>
        </Badge>
      );
    }
    if (status === 'Steady') {
      return (
        <Badge variant="accent">
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Steady ({delta >= 0 ? `+${delta}` : delta})</span>
        </Badge>
      );
    }
    return <Badge variant="default">Baseline</Badge>;
  };

  const getExecutiveDiagnosis = () => {
    if (ai_coach && typeof ai_coach === 'object' && ai_coach.summary) {
      return ai_coach.summary;
    }

    let topSubject = null;
    let topDelta = -Infinity;
    Object.entries(velocity_indicators).forEach(([sub, vel]) => {
      if (vel && typeof vel.delta === 'number' && vel.delta > topDelta) {
        topDelta = vel.delta;
        topSubject = sub;
      }
    });

    let vulnerableCore = null;
    let maxStanine = -1;
    Object.entries(core_gatekeeper).forEach(([sub, info]) => {
      if (info && typeof info.stanine === 'number' && info.stanine > maxStanine) {
        maxStanine = info.stanine;
        vulnerableCore = sub;
      }
    });

    const aggFormatted =
      aggregate_best6 !== null && aggregate_best6 !== undefined
        ? `Aggregate ${String(aggregate_best6).padStart(2, '0')}`
        : 'current standing';

    if (vulnerableCore && maxStanine >= 5) {
      const topNote =
        topSubject && topDelta > 0
          ? `${topSubject} is improving nicely (+${topDelta}%)`
          : 'several subjects are making steady progress';
      return `Your practice tests currently place you at ${aggFormatted} (${
        readiness_tier || 'Qualifying Range'
      }). While ${topNote}, ${vulnerableCore} needs some extra practice. Giving more of your study time to ${vulnerableCore} will give you the biggest boost toward your dream senior high school.`;
    }

    if (vulnerableCore) {
      return `You are in a promising position with ${aggFormatted} (${
        readiness_tier || 'Competitive Standing'
      })! All 4 core subjects are on track. Spending 15 minutes each day reviewing ${vulnerableCore} will help keep your grades high.`;
    }

    return `Your overall average is ${
      overall_average || 0
    }% across your recorded exams. Practicing past questions each week will help you stay sharp.`;
  };

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-6"
    >
      <PageHeader
        eyebrow="Genesis AI Diagnostic Engine"
        title="Diagnostic & Examination Analytics"
        description="Personalized Best-6 Stanine simulation, core qualifying benchmarks, and AI-synthesized revision prescriptions."
      />

      {/* Disclaimer */}
      <div
        role="alert"
        className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-[var(--accent-primary-border)] bg-accent-soft p-4 text-xs leading-relaxed text-fg-secondary"
      >
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
        <div className="space-y-1">
          <strong className="block font-semibold text-fg-primary">
            Notice: Indicative Preparatory Diagnostics
          </strong>
          <p>
            This analysis is an indicative practice simulation designed to identify academic
            strengths and remedial targets. It is not an official final certificate or placement
            award and{' '}
            <strong className="text-fg-primary">
              does not constitute a guarantee of senior high school placement or grade attainment
            </strong>
            .
          </p>
        </div>
      </div>

      {/* KPI Metrics Grid */}
      <motion.div
        variants={staggerContainer}
        initial="initial"
        animate="animate"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <motion.div variants={staggerItem}>
          <Card className="h-full">
            <CardContent className="space-y-2 p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                  Best-6 Stanine Aggregate
                </span>
                <Award className="h-4 w-4 text-accent" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-bold text-fg-primary">
                {aggregate_best6 !== null && aggregate_best6 !== undefined
                  ? String(aggregate_best6).padStart(2, '0')
                  : 'N/A'}
              </p>
              <p className="text-xs text-fg-muted">
                Computed from 4 Core Subjects + Top 2 Electives (lowest is best).
              </p>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={staggerItem}>
          <Card className="h-full">
            <CardContent className="space-y-2 p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                  Diagnostic Benchmark
                </span>
                <Compass className="h-4 w-4 text-warning" aria-hidden="true" />
              </div>
              <p className="font-display text-lg font-bold text-fg-primary">
                {readiness_tier || 'Pending Data'}
              </p>
              <p className="text-xs text-fg-muted">
                Simulated performance bracket based on preparatory scores.
              </p>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={staggerItem}>
          <Card className="h-full">
            <CardContent className="space-y-2 p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                  Assessment Baseline
                </span>
                <BookOpen className="h-4 w-4 text-accent" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-bold text-fg-primary">
                {total_assessments} {total_assessments === 1 ? 'Exam' : 'Exams'}
              </p>
              <p className="text-xs text-fg-muted">
                Source: {assessment_type || 'Internal Assessments'}
              </p>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={staggerItem}>
          <Card className="h-full">
            <CardContent className="space-y-2 p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                  Cumulative Average
                </span>
                <Target className="h-4 w-4 text-success" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-bold text-fg-primary">
                {overall_average !== null && overall_average !== undefined
                  ? `${overall_average}%`
                  : 'N/A'}
              </p>
              <p className="text-xs text-fg-muted">
                Average across all recorded examinable subjects.
              </p>
            </CardContent>
          </Card>
        </motion.div>
      </motion.div>

      {/* Core Gatekeeper Qualifying Subjects */}
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-semibold text-fg-primary">
                <ShieldCheck className="h-5 w-5 text-success" aria-hidden="true" />
                <span>Core Gatekeeper Qualifying Benchmarks</span>
              </h2>
              <p className="text-xs text-fg-muted">
                Placement into competitive senior high school programmes requires passing all four
                core foundation subjects.
              </p>
            </div>
            <Badge variant="accent">Mandatory 4 Cores</Badge>
          </div>

          {Object.keys(core_gatekeeper).length === 0 ? (
            <p className="text-sm text-fg-muted">No core subject scores recorded yet.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(core_gatekeeper).map(([subName, info]) => (
                <div
                  key={subName}
                  className="space-y-2 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken/60 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="truncate text-sm font-semibold text-fg-primary"
                      title={subName}
                    >
                      {subName}
                    </span>
                    <Badge variant={getStatusBadgeVariant(info.status)}>{info.status}</Badge>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-fg-muted">
                    <span className="font-mono text-base font-bold text-fg-primary">
                      {info.score}%
                    </span>
                    <span>Grade: {info.grade || '—'}</span>
                    <span>Stanine: {info.stanine}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Subject Trajectory & Velocity */}
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-fg-primary">
              <TrendingUp className="h-5 w-5 text-accent" aria-hidden="true" />
              <span>Subject Performance Trajectory &amp; Velocity</span>
            </h2>
            <Badge variant="default">Trend Analysis</Badge>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Subject</TableHead>
                <TableHead>Latest Score</TableHead>
                <TableHead>Performance Level</TableHead>
                <TableHead>Velocity / Trend</TableHead>
                <TableHead>AI Diagnostic Flag</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {Object.keys(performance).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-fg-muted">
                    No subject examination records found.
                  </TableCell>
                </TableRow>
              ) : (
                Object.entries(performance).map(([subName, records]) => {
                  const latestRecord = records[records.length - 1] || {};
                  const latestScore = latestRecord.score ?? '—';
                  const vel = velocity_indicators[subName] || { status: 'Baseline', delta: 0 };
                  const scoreNum = typeof latestScore === 'number' ? latestScore : 0;

                  return (
                    <TableRow key={subName}>
                      <TableCell className="font-semibold text-fg-primary">{subName}</TableCell>
                      <TableCell>
                        <span className="font-mono font-bold text-fg-primary">{latestScore}%</span>
                        {latestRecord.grade && (
                          <span className="ml-1.5 text-xs text-fg-muted">
                            ({latestRecord.grade})
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-sunken">
                            <div
                              className={cn(
                                'h-full rounded-full',
                                scoreNum >= 75
                                  ? 'bg-success'
                                  : scoreNum >= 50
                                  ? 'bg-accent'
                                  : 'bg-danger'
                              )}
                              style={{ width: `${Math.min(Math.max(scoreNum, 0), 100)}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs text-fg-muted">{scoreNum}%</span>
                        </div>
                      </TableCell>
                      <TableCell>{renderVelocityBadge(vel.status, vel.delta)}</TableCell>
                      <TableCell>
                        {vel.status === 'Surging' ? (
                          <Badge variant="success">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            <span>Grade Accelerator</span>
                          </Badge>
                        ) : vel.status === 'Backsliding' ? (
                          <Badge variant="danger">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            <span>Stanine Drag Risk</span>
                          </Badge>
                        ) : (
                          <Badge variant="default">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            <span>Stable Trajectory</span>
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* AI CTA / Loading / Executive Card */}
      {!ai_coach && !aiLoading && (
        <Card className="border-[var(--accent-primary-border)] bg-accent-soft/30">
          <CardContent className="space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="accent">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Genesis AI Diagnostic Engine</span>
              </Badge>
              <Badge variant="default">
                <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Model: Gemini 3.7 Flash</span>
              </Badge>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-lg font-bold text-fg-primary">
                Generate AI Preparatory Diagnostic &amp; Revision Strategy
              </h3>
              <p className="text-sm text-fg-secondary">
                Activate Genesis AI to evaluate your WAEC Best-6 stanines, analyze core gatekeeper
                vulnerabilities, and synthesize a personalized revision roadmap.
              </p>
            </div>
            {aiError && (
              <p role="alert" className="text-xs font-medium text-danger">
                {aiError}
              </p>
            )}
            <Button onClick={loadPersonalGuidance} disabled={aiLoading}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Generate AI Diagnostic &amp; Study Plan</span>
            </Button>
          </CardContent>
        </Card>
      )}

      {aiLoading && (
        <AIRotatingPulseLoader
          title="Genesis AI Diagnostic Engine"
          subtitle="Analyzing assessment baseline and formulating revision strategy"
          modelName="Gemini 3.7 Flash"
          steps={[
            'Scanning assessment records & WAEC Best-6 stanines...',
            'Evaluating core gatekeeper mastery & trajectory velocity...',
            'Synthesizing personalized revision strategy via Gemini 3.7 Flash...',
          ]}
        />
      )}

      {ai_coach && (
        <Card className="border-[var(--accent-primary-border)] bg-surface">
          <CardContent className="space-y-3 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="accent">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Genesis AI Academic Diagnostic</span>
              </Badge>
              <div className="flex items-center gap-2">
                {has_changed === false ? (
                  <Badge variant="success">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    <span>Saved Analysis Up-to-Date</span>
                  </Badge>
                ) : (
                  <Badge variant="warning">
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    <span>Grade Records Updated</span>
                  </Badge>
                )}
                <Badge variant="default">Gemini 3.7 Flash</Badge>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-fg-primary">
              &ldquo;{getExecutiveDiagnosis()}&rdquo;
            </p>
            <p className="flex items-center gap-2 text-xs text-fg-muted">
              <Bot className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>
                {has_changed === false
                  ? `Saved analysis for ${total_assessments} assessment records (WAEC Best-6 predictive stanines).`
                  : `Synthesized by Google Gemini 3.7 Flash from ${total_assessments} assessment records.`}
              </span>
            </p>
          </CardContent>
        </Card>
      )}

      {/* Actionable Revision Prescriptions */}
      {interventions && interventions.length > 0 && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-base font-semibold text-fg-primary">
                <Sparkles className="h-5 w-5 text-accent" aria-hidden="true" />
                <span>Recommended Study Targets &amp; Plan</span>
              </h2>
              <Badge variant="accent">Step-by-Step Plan</Badge>
            </div>

            <div className="space-y-2.5">
              {interventions.map((action, idx) => {
                const isObj = typeof action === 'object' && action !== null;
                const title = isObj ? action.title : null;
                const desc = isObj ? action.description || action.title || '' : String(action);
                const severity = isObj ? action.severity : 'info';

                return (
                  <div
                    key={idx}
                    className={cn(
                      'flex items-start gap-3 rounded-[var(--radius-md)] border p-3.5 text-xs',
                      severity === 'high'
                        ? 'border-danger/30 bg-danger-soft text-fg-primary'
                        : severity === 'medium'
                        ? 'border-warning/30 bg-warning-soft text-fg-primary'
                        : 'border-[var(--accent-primary-border)] bg-accent-soft text-fg-primary'
                    )}
                  >
                    {severity === 'high' ? (
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0 text-danger"
                        aria-hidden="true"
                      />
                    ) : severity === 'medium' ? (
                      <Pin
                        className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                        aria-hidden="true"
                      />
                    ) : (
                      <Target
                        className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      {title && <strong className="block font-semibold">{title}</strong>}
                      <p className="leading-relaxed text-fg-secondary">{desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </motion.div>
  );
}
