import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Inbox,
  Layers,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { apiGet } from '../../api/auth/client';
import { useTitle } from '../../hooks/useTitle';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Tabs, TabsList, TabsTrigger } from '../../components/ui/Tabs';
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
    expected: 0,
    assigned: 0,
    deficit: 0,
    missing: 0,
    inactive_teacher: 0,
    coverage_pct: 0,
    affected_students: 0,
  },
  form_tutor_summary: {
    expected: 0,
    assigned: 0,
    deficit: 0,
    missing: 0,
    inactive_teacher: 0,
    coverage_pct: 0,
    affected_students: 0,
  },
  deficits: [],
  form_tutor_deficits: [],
  departments: [],
  forms: [],
  filter_options: {
    departments: [],
    forms: [],
  },
};

function StatusBadge({ status }) {
  if (status === 'STAFFED') {
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        <span>Staffed &amp; Active</span>
      </Badge>
    );
  }
  return (
    <Badge variant="danger">
      <AlertCircle className="h-3 w-3" aria-hidden="true" />
      <span>Unassigned (Deficit)</span>
    </Badge>
  );
}

export default function AssignmentDeficitMonitor() {
  useTitle('Assignment Deficit Monitor');

  const [activeTab, setActiveTab] = useState('subject');
  const [selectedDepartment, setSelectedDepartment] = useState('ALL');
  const [selectedForm, setSelectedForm] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [data, setData] = useState(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadDeficits = useCallback(async ({ showRefresh = false } = {}) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const response = await apiGet('/admin/assignment-deficits/');
      setData(response || EMPTY_DATA);
    } catch (err) {
      setError(err?.data?.detail || err?.message || 'Unable to load assignment deficits.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDeficits();
  }, [loadDeficits]);

  const handleRefresh = () => {
    loadDeficits({ showRefresh: true });
  };

  const isSubjectTab = activeTab === 'subject';
  const summary = isSubjectTab ? data.summary : data.form_tutor_summary;
  const rawList = isSubjectTab ? data.deficits : data.form_tutor_deficits;

  const filterableForms = useMemo(() => {
    const options = data.filter_options?.forms || [];
    if (selectedDepartment === 'ALL') return options;
    return options.filter((form) => String(form.department_id || '') === selectedDepartment);
  }, [data, selectedDepartment]);

  const filteredRows = useMemo(() => {
    return (rawList || []).filter((row) => {
      const query = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !query ||
        row.form_name?.toLowerCase().includes(query) ||
        row.subject_name?.toLowerCase().includes(query) ||
        row.assigned_teacher_name?.toLowerCase().includes(query);

      const matchesDept =
        selectedDepartment === 'ALL' || String(row.department_id || '') === selectedDepartment;
      const matchesForm = selectedForm === 'ALL' || String(row.form_id || '') === selectedForm;
      const matchesStatus = selectedStatus === 'ALL' || row.status === selectedStatus;

      return matchesSearch && matchesDept && matchesForm && matchesStatus;
    });
  }, [rawList, searchQuery, selectedDepartment, selectedForm, selectedStatus]);

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-6"
    >
      <PageHeader
        eyebrow="Executive Academic Oversight"
        title="Staff Assignment Deficits"
        description={
          isSubjectTab
            ? 'Track subject-teacher allocations and clear unstaffed subject deficits across all classes.'
            : 'Monitor form tutor placements and resolve unassigned form masters across the institution.'
        }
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

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="subject">
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            <span>Subject Teachers ({data.summary?.deficit || 0} Deficits)</span>
          </TabsTrigger>
          <TabsTrigger value="form">
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>Form Tutors ({data.form_tutor_summary?.deficit || 0} Deficits)</span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
              Total Required
            </span>
            <p className="mt-1 font-display text-2xl font-bold text-fg-primary">
              {summary?.expected || 0}
            </p>
            <span className="text-xs text-fg-muted">Mandatory positions</span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
              Fully Staffed
            </span>
            <p className="mt-1 font-display text-2xl font-bold text-success">
              {summary?.assigned || 0}
            </p>
            <span className="text-xs text-fg-muted">{summary?.coverage_pct || 0}% coverage</span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
              Unassigned Deficits
            </span>
            <p className="mt-1 font-display text-2xl font-bold text-warning">
              {summary?.deficit || 0}
            </p>
            <span className="text-xs text-fg-muted">Positions requiring teachers</span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
              Impacted Students
            </span>
            <p className="mt-1 font-display text-2xl font-bold text-danger">
              {summary?.affected_students || 0}
            </p>
            <span className="text-xs text-fg-muted">Students without teacher</span>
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
                placeholder="Search by class form, subject name, or teacher..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search assignment deficits"
                className="pl-10"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by department"
                value={selectedDepartment}
                onChange={(e) => {
                  setSelectedDepartment(e.target.value);
                  setSelectedForm('ALL');
                }}
                className="min-h-10 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs font-medium text-fg-primary focus-visible:border-accent focus-visible:outline-none"
              >
                <option value="ALL">All Departments</option>
                {(data.filter_options?.departments || []).map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by class form"
                value={selectedForm}
                onChange={(e) => setSelectedForm(e.target.value)}
                className="min-h-10 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs font-medium text-fg-primary focus-visible:border-accent focus-visible:outline-none"
              >
                <option value="ALL">All Class Forms</option>
                {filterableForms.map((f) => (
                  <option key={f.id} value={String(f.id)}>
                    {f.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by placement status"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="min-h-10 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs font-medium text-fg-primary focus-visible:border-accent focus-visible:outline-none"
              >
                <option value="ALL">All Placement Statuses</option>
                <option value="DEFICIT">Unassigned Deficits</option>
                <option value="STAFFED">Staffed &amp; Active</option>
              </select>
            </div>
          </div>

          {loading ? (
            <Skeleton className="h-64 w-full" />
          ) : error ? (
            <EmptyState
              icon={AlertCircle}
              title="Unable to load assignment deficits"
              description={error}
              action={
                <Button variant="secondary" onClick={handleRefresh}>
                  Retry Audit
                </Button>
              }
            />
          ) : filteredRows.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="No Assignment Deficits Found"
              description="All positions matching your filter criteria are fully staffed and assigned."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Class Form</TableHead>
                  {isSubjectTab && <TableHead>Subject</TableHead>}
                  <TableHead>Department</TableHead>
                  <TableHead>Placement Status</TableHead>
                  <TableHead>Assigned Teacher</TableHead>
                  <TableHead>Students Impacted</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-semibold text-fg-primary">{row.form_name}</TableCell>
                    {isSubjectTab && <TableCell>{row.subject_name}</TableCell>}
                    <TableCell>{row.department_name}</TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell>
                      {row.assigned_teacher_name ? (
                        <span className="font-medium text-fg-primary">
                          {row.assigned_teacher_name}
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-danger">Unassigned Teacher</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <strong className="font-mono text-fg-primary">
                        {row.affected_students || 0}
                      </strong>{' '}
                      students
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
