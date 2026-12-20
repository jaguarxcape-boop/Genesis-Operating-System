import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  ChevronLeft,
  PieChart as PieChartIcon,
  Search,
  Target,
  TrendingUp,
} from 'lucide-react';
import { teacherGetAssignmentDetail } from '../../api/staff/teacher';
import { PATHS } from '../../routes/paths';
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

const GRADE_COLORS = {
  A1: '#22c55e',
  B2: '#4ade80',
  B3: '#86efac',
  C4: '#fcd34d',
  C5: '#fbbf24',
  C6: '#f59e0b',
  D7: '#fb923c',
  E8: '#f97316',
  F9: '#ef4444',
};

export default function StaffAssignmentAnalytics() {
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    async function loadData() {
      try {
        const response = await teacherGetAssignmentDetail(assignmentId);
        setData(response);
      } catch (error) {
        console.error('Failed to load analytics:', error);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [assignmentId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={AlertCircle}
          title="Error loading analytics"
          description="Could not retrieve assignment analytics."
          action={
            <Button variant="secondary" onClick={() => navigate(PATHS.STAFF.ASSIGNMENTS)}>
              Back to Assignments
            </Button>
          }
        />
      </div>
    );
  }

  const chartData = Object.keys(data.analytics.grade_distribution)
    .sort()
    .map((key) => ({
      name: key,
      students: data.analytics.grade_distribution[key],
      fill: GRADE_COLORS[key] || '#94a3b8',
    }));

  const filteredStudents = data.students.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.admission_number.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-6"
    >
      <PageHeader
        eyebrow={`${data.form} · ${data.term}`}
        title={`${data.subject} Analytics`}
        description="Class performance distribution, CA vs Exam averages, and individual student standings."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(PATHS.STAFF.ASSIGNMENTS)}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Assignments</span>
            </Button>
            <Button size="sm" onClick={() => navigate(PATHS.STAFF.GRADES(assignmentId))}>
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
              <span>Update Marks</span>
            </Button>
          </div>
        }
      />

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="space-y-2 p-5">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
              Class Average
            </span>
            <p className="font-display text-3xl font-bold text-fg-primary">
              {data.analytics.overall_average}%
            </p>
            <Badge variant={data.analytics.overall_average >= 50 ? 'success' : 'danger'}>
              {data.analytics.overall_average >= 50 ? (
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>vs target</span>
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                CA Average
              </span>
              <Award className="h-4 w-4 text-accent" aria-hidden="true" />
            </div>
            <p className="font-display text-3xl font-bold text-fg-primary">
              {data.analytics.ca_average}
            </p>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken">
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${Math.min(100, data.analytics.ca_average)}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                Exam Average
              </span>
              <Target className="h-4 w-4 text-gold" aria-hidden="true" />
            </div>
            <p className="font-display text-3xl font-bold text-fg-primary">
              {data.analytics.exam_average}
            </p>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken">
              <div
                className="h-full rounded-full bg-gold"
                style={{ width: `${Math.min(100, data.analytics.exam_average)}%` }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Chart & Student Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-4 p-5">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-semibold text-fg-primary">
                <PieChartIcon className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>Grade Distribution</span>
              </h2>
              <p className="text-xs text-fg-muted">Number of students per grade bracket</p>
            </div>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--border-subtle)"
                  />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--accent-primary-soft)' }}
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface-raised)',
                      borderColor: 'var(--border-subtle)',
                      borderRadius: '12px',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <Bar dataKey="students" radius={[6, 6, 0, 0]}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-fg-primary">
                Student Performance
              </h2>
              <div className="relative w-full max-w-[200px]">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-muted"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  placeholder="Filter name..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Filter student performance"
                  className="min-h-9 pl-8 text-xs"
                />
              </div>
            </div>

            <div className="max-h-[300px] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Grade</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredStudents.map((student) => (
                    <TableRow key={student.admission_number}>
                      <TableCell>
                        <div>
                          <span className="block font-medium text-fg-primary">{student.name}</span>
                          <span className="font-mono text-[11px] text-fg-muted">
                            {student.admission_number}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono font-semibold text-fg-primary">
                        {student.total_score || '—'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            ['A1', 'B2', 'B3'].includes(student.grade)
                              ? 'success'
                              : ['C4', 'C5', 'C6'].includes(student.grade)
                              ? 'warning'
                              : student.grade
                              ? 'danger'
                              : 'default'
                          }
                        >
                          {student.grade || 'N/A'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-fg-secondary">{student.status}</span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
}
