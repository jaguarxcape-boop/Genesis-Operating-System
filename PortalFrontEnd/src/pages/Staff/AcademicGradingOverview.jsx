import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, CalendarDays, Inbox, Layers, RefreshCw, Search } from 'lucide-react';
import { useTitle } from '../../hooks/useTitle';
import { apiGet } from '../../api/auth/client';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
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
import { fadeSlideUp } from '../../motion/presets';

const EMPTY_DATA = {
  active_year: 'N/A',
  active_term: 'N/A',
  summary: {
    total: 0,
    complete: 0,
    in_progress: 0,
    empty: 0,
    completion_pct: 0,
  },
  teachers: [],
  departments: [],
  forms: [],
};

const DEPT_LABELS = {
  JHS: 'JHS',
  LOWER_PRIMARY: 'Lower Primary',
  UPPER_PRIMARY: 'Upper Primary',
};

function getStatusLabel(status) {
  switch (status) {
    case 'COMPLETE':
      return 'Complete';
    case 'IN_PROGRESS':
      return 'In Progress';
    case 'EMPTY':
      return 'Not Started';
    default:
      return status || 'Pending';
  }
}

function getStatusVariant(status) {
  if (status === 'COMPLETE') return 'success';
  if (status === 'IN_PROGRESS') return 'warning';
  return 'danger';
}

export default function AcademicGradingOverview() {
  useTitle('Academic Grading Oversight');

  const [selectedDepartment, setSelectedDepartment] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedForm, setSelectedForm] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [data, setData] = useState(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadData = useCallback(async ({ showRefresh = false } = {}) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const response = await apiGet('/admin/grading-overview/');
      setData({
        active_year: response.active_year || 'N/A',
        active_term: response.active_term || 'N/A',
        summary: response.summary || EMPTY_DATA.summary,
        teachers: response.teachers || [],
        departments: response.departments || [],
        forms: response.forms || [],
      });
    } catch (err) {
      setError(err?.data?.detail || err?.message || 'Failed to load grading overview.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRefresh = () => {
    loadData({ showRefresh: true });
  };

  const departments = useMemo(
    () => [...new Set(data.teachers.map((teacher) => teacher.department))],
    [data]
  );

  const forms = useMemo(
    () => [...new Set(data.teachers.map((teacher) => teacher.form))],
    [data]
  );

  const filteredTeachers = useMemo(() => {
    return data.teachers.filter((teacher) => {
      const query = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !query ||
        teacher.name.toLowerCase().includes(query) ||
        teacher.subject.toLowerCase().includes(query) ||
        teacher.form.toLowerCase().includes(query);

      const matchesDept =
        selectedDepartment === 'ALL' || teacher.department === selectedDepartment;
      const matchesStatus = selectedStatus === 'ALL' || teacher.status === selectedStatus;
      const matchesForm = selectedForm === 'ALL' || teacher.form === selectedForm;

      return matchesSearch && matchesDept && matchesStatus && matchesForm;
    });
  }, [data, searchQuery, selectedDepartment, selectedStatus, selectedForm]);

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-6"
    >
      <PageHeader
        eyebrow="Executive Academic Oversight"
        title="School-wide Grading Completeness"
        description="Real-time term grade entry progress, teacher markbook submissions, and completion tracking."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{data.active_year}</span>
            </Badge>
            <Badge variant="accent">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{data.active_term}</span>
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleRefresh}
              disabled={loading || refreshing}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </Button>
          </div>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
              Total Assignments
            </span>
            <p className="mt-1 font-display text-2xl font-bold text-fg-primary">
              {data.summary.total}
            </p>
            <span className="text-xs text-fg-muted">Subject-class pairings</span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
              Fully Completed
            </span>
            <p className="mt-1 font-display text-2xl font-bold text-success">
              {data.summary.complete}
            </p>
            <span className="text-xs text-fg-muted">
              {data.summary.completion_pct}% completion
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
              In Progress
            </span>
            <p className="mt-1 font-display text-2xl font-bold text-warning">
              {data.summary.in_progress}
            </p>
            <span className="text-xs text-fg-muted">Draft markbooks</span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
              Not Started
            </span>
            <p className="mt-1 font-display text-2xl font-bold text-danger">
              {data.summary.empty}
            </p>
            <span className="text-xs text-fg-muted">Pending entry</span>
          </CardContent>
        </Card>
      </div>

      {/* Filters & Table */}
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full max-w-sm">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
                aria-hidden="true"
              />
              <Input
                type="search"
                placeholder="Search by teacher name, subject, or class form..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search grading overview"
                className="pl-10"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by department"
                value={selectedDepartment}
                onChange={(e) => setSelectedDepartment(e.target.value)}
                className="min-h-10 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs font-medium text-fg-primary focus-visible:border-accent focus-visible:outline-none"
              >
                <option value="ALL">All Departments</option>
                {departments.map((dept) => (
                  <option key={dept} value={dept}>
                    {DEPT_LABELS[dept] || dept}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by class"
                value={selectedForm}
                onChange={(e) => setSelectedForm(e.target.value)}
                className="min-h-10 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs font-medium text-fg-primary focus-visible:border-accent focus-visible:outline-none"
              >
                <option value="ALL">All Classes</option>
                {forms.map((form) => (
                  <option key={form} value={form}>
                    {form}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by status"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="min-h-10 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs font-medium text-fg-primary focus-visible:border-accent focus-visible:outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="COMPLETE">Complete</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="EMPTY">Not Started</option>
              </select>
            </div>
          </div>

          {loading ? (
            <Skeleton className="h-64 w-full" />
          ) : error ? (
            <EmptyState
              icon={AlertCircle}
              title="Unable to load grading overview"
              description={error}
              action={
                <Button variant="secondary" onClick={handleRefresh}>
                  Retry
                </Button>
              }
            />
          ) : filteredTeachers.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="No Records Found"
              description="No teacher markbook entries matching your filter criteria."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Teacher</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead>Class Form</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Completion Progress</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTeachers.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-semibold text-fg-primary">{t.name}</TableCell>
                    <TableCell>{t.subject}</TableCell>
                    <TableCell>{t.form}</TableCell>
                    <TableCell>
                      <Badge variant="default">{DEPT_LABELS[t.department] || t.department}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={getStatusVariant(t.status)}>
                        {getStatusLabel(t.status)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-sunken">
                          <div
                            className="h-full rounded-full bg-accent"
                            style={{ width: `${t.completion_pct || 0}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs text-fg-muted">
                          {t.completion_pct || 0}%
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
