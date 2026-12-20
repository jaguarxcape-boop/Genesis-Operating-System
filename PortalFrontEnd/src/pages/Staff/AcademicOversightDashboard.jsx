import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Building2,
  GraduationCap,
  Shield,
  Users,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useTitle } from '../../hooks/useTitle';
import { apiGet } from '../../api/auth/client';
import { PATHS } from '../../routes/paths';
import { useAuthStore } from '../../store/authStore';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { fadeSlideUp, staggerContainer, staggerItem } from '../../motion/presets';
import { cn } from '../../lib/utils';

const COLORS = ['#38bdf8', '#fbbf24', '#10b981', '#f59e0b', '#ef4444', '#a855f7'];

export default function AcademicOversightDashboard() {
  useTitle('Academic Oversight Center');
  const { user } = useAuthStore();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await apiGet('/staff/vp-dashboard/');
        setData(res);
      } catch (e) {
        setError(e.message || 'Failed to load academic oversight center');
      } finally {
        setLoading(false);
      }
    };
    run();
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={AlertCircle}
          title="Unable to load Academic Oversight Center"
          description={error || 'No data received.'}
          action={
            <Button variant="secondary" onClick={() => window.location.reload()}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  const {
    institution_summary = {},
    institution_health = {},
    analytics = {},
    trends = {},
    operational_governance = {},
  } = data;

  const renderTrend = (trendData) => {
    if (!trendData) return null;
    const Icon =
      trendData.dir === 'up'
        ? ArrowUpRight
        : trendData.dir === 'down'
        ? ArrowDownRight
        : Activity;
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1 text-xs font-medium',
          trendData.dir === 'up'
            ? 'text-success'
            : trendData.dir === 'down'
            ? 'text-danger'
            : 'text-fg-muted'
        )}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{trendData.text}</span>
      </span>
    );
  };

  const renderGovCheck = ({
    icon: Icon,
    title,
    items = [],
    successText,
    warningText,
    getItemText,
  }) => {
    const isComplete = items.length === 0;
    const count = items.length;

    return (
      <Card className={isComplete ? 'border-success/25' : 'border-warning/30'}>
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className={cn(
                  'flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)]',
                  isComplete ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
              <h4 className="font-display text-sm font-semibold text-fg-primary">{title}</h4>
            </div>
            <Badge variant={isComplete ? 'success' : 'warning'}>
              {isComplete ? 'COMPLETE' : `${count} ISSUES`}
            </Badge>
          </div>

          <p className="text-xs text-fg-secondary">
            {isComplete ? successText : warningText(count)}
          </p>

          {!isComplete && (
            <ul className="space-y-1.5 border-t border-border-subtle pt-2.5 text-xs text-fg-muted">
              {items.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <AlertCircle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                  <span>{getItemText(item)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    );
  };

  const displayName = user?.first_name
    ? `${user.first_name} ${user.last_name || ''}`.trim()
    : user?.username || 'Administrator';

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-6"
    >
      <PageHeader
        eyebrow="Academic Executive Oversight"
        title={`Welcome back, ${displayName}`}
        description="Real-time validation of academic assignments, grading completeness, and curriculum integrity."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link to={PATHS.STAFF.ASSIGNMENT_DEFICITS}>
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
                <span>Assignment Deficits</span>
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link to={PATHS.STAFF.VP_GRADING}>
                <BarChart3 className="h-4 w-4" aria-hidden="true" />
                <span>Grading Oversight</span>
              </Link>
            </Button>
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
          <Card>
            <CardContent className="space-y-2 p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                  Active Students
                </span>
                <GraduationCap className="h-4 w-4 text-accent" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-bold text-fg-primary">
                {institution_summary.students ?? 0}
              </p>
              {renderTrend(trends.students)}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={staggerItem}>
          <Card>
            <CardContent className="space-y-2 p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                  Faculty Staff
                </span>
                <Users className="h-4 w-4 text-warning" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-bold text-fg-primary">
                {institution_summary.teachers ?? 0}
              </p>
              {renderTrend(trends.teachers)}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={staggerItem}>
          <Card>
            <CardContent className="space-y-2 p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                  Class Forms
                </span>
                <Building2 className="h-4 w-4 text-success" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-bold text-fg-primary">
                {institution_summary.forms ?? 0}
              </p>
              {renderTrend(trends.forms)}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={staggerItem}>
          <Card>
            <CardContent className="space-y-2 p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                  Academic Health
                </span>
                <Shield className="h-4 w-4 text-gold" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-bold text-fg-primary">
                {institution_health.score ?? 100}%
              </p>
              {renderTrend(trends.health)}
            </CardContent>
          </Card>
        </motion.div>
      </motion.div>

      {/* Operational Governance */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-base font-semibold text-fg-primary">
            Academic Operational Governance
          </h2>
          <p className="text-xs text-fg-muted">
            Real-time validation of academic assignments and curriculum integrity
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {renderGovCheck({
            icon: Users,
            title: 'Form Tutor Placements',
            items: operational_governance.unassigned_forms || [],
            successText: 'All class forms have designated form tutors assigned.',
            warningText: (c) => `${c} form(s) currently lack a form tutor.`,
            getItemText: (f) => `${f.name} (Form ID: ${f.id}) — Form tutor unassigned`,
          })}

          {renderGovCheck({
            icon: BookOpen,
            title: 'Subject Staffing Deficits',
            items: operational_governance.unassigned_subjects || [],
            successText: 'All registered subjects have assigned teachers this term.',
            warningText: (c) => `${c} subject assignment deficit(s) detected.`,
            getItemText: (s) => `${s.subject_name} (${s.form_name}) — Unassigned teacher`,
          })}
        </div>
      </section>

      {/* Charts */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-4 p-5">
            <h3 className="font-display text-base font-semibold text-fg-primary">
              Enrollment Distribution
            </h3>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.enrollment_by_form || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="form_name" stroke="var(--text-muted)" fontSize={12} />
                  <YAxis stroke="var(--text-muted)" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface-raised)',
                      borderColor: 'var(--border-subtle)',
                      borderRadius: '10px',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <Bar dataKey="students" fill="var(--accent-primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-4 p-5">
            <h3 className="font-display text-base font-semibold text-fg-primary">
              Grading Completeness Progress
            </h3>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={
                      analytics.grading_progress || [
                        { name: 'Complete', value: 75 },
                        { name: 'Pending', value: 25 },
                      ]
                    }
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={90}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {COLORS.map((color, index) => (
                      <Cell key={`cell-${index}`} fill={color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface-raised)',
                      borderColor: 'var(--border-subtle)',
                      borderRadius: '10px',
                      color: 'var(--text-primary)',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </section>
    </motion.div>
  );
}
