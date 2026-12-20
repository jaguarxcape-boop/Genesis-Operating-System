import React, { useEffect, useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowUpDown, Calendar, Filter } from 'lucide-react';
import { studentGetAttendance } from '../../api/student/student';
import Pagination from '../../components/Common/Pagination';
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
import { fadeSlideUp } from '../../motion/presets';
import { cn } from '../../lib/utils';

function getStatusClass(status) {
  if (!status) return 'unknown';
  const s = status.toLowerCase();
  if (s.includes('present')) return 'present';
  if (s.includes('absent')) return 'absent';
  if (s.includes('late')) return 'late';
  return 'unknown';
}

function getMondayTimestamp(dateString) {
  const d = new Date(dateString);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(new Date(d).setDate(diff));
  monday.setHours(0, 0, 0, 0);
  return monday.getTime();
}

export default function StudentAttendance() {
  const [attendance, setAttendance] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [filterStatus, setFilterStatus] = useState('All');
  const [filterTerm, setFilterTerm] = useState('All');
  const [filterWeek, setFilterWeek] = useState('All');
  const [showAbsencesOnly, setShowAbsencesOnly] = useState(false);

  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  useEffect(() => {
    studentGetAttendance()
      .then((data) => setAttendance(data.attendance || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const terms = useMemo(() => {
    const uniqueTerms = new Set(attendance.map((a) => a.term).filter(Boolean));
    return Array.from(uniqueTerms);
  }, [attendance]);

  const { weekMap, weeksForTerm } = useMemo(() => {
    if (filterTerm === 'All') return { weekMap: new Map(), weeksForTerm: [] };

    const dates = attendance
      .filter((a) => a.term === filterTerm && a.date)
      .map((a) => new Date(a.date).getTime())
      .sort((a, b) => a - b);

    if (dates.length === 0) return { weekMap: new Map(), weeksForTerm: [] };

    const map = new Map();
    let weekCounter = 1;
    dates.forEach((ts) => {
      const mondayTime = getMondayTimestamp(ts);
      if (!map.has(mondayTime)) {
        map.set(mondayTime, weekCounter++);
      }
    });

    return {
      weekMap: map,
      weeksForTerm: Array.from(map.values()).sort((a, b) => a - b),
    };
  }, [attendance, filterTerm]);

  const summaryStats = useMemo(() => {
    const relevantData =
      filterTerm === 'All' ? attendance : attendance.filter((a) => a.term === filterTerm);

    let present = 0;
    let absent = 0;
    let late = 0;
    relevantData.forEach((item) => {
      const s = getStatusClass(item.status);
      if (s === 'present') present++;
      else if (s === 'absent') absent++;
      else if (s === 'late') late++;
    });

    const total = present + absent + late;
    const percentage = total > 0 ? Math.round((present / total) * 100) : 0;

    return { total, present, absent, late, percentage };
  }, [attendance, filterTerm]);

  const processedData = useMemo(() => {
    let result = attendance.map((item) => ({
      ...item,
      week_number:
        filterTerm !== 'All' && item.term === filterTerm && item.date
          ? weekMap.get(getMondayTimestamp(item.date)) || null
          : null,
    }));

    if (filterStatus !== 'All') {
      result = result.filter(
        (item) => item.status && item.status.toLowerCase() === filterStatus.toLowerCase()
      );
    }

    if (filterTerm !== 'All') {
      result = result.filter((item) => item.term === filterTerm);
    }

    if (filterWeek !== 'All' && filterTerm !== 'All') {
      result = result.filter((item) => item.week_number === parseInt(filterWeek, 10));
    }

    if (showAbsencesOnly) {
      result = result.filter((item) => getStatusClass(item.status) !== 'present');
    }

    result.sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
    });

    return result;
  }, [attendance, filterStatus, filterTerm, filterWeek, showAbsencesOnly, sortOrder, weekMap]);

  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return processedData.slice(startIndex, startIndex + itemsPerPage);
  }, [processedData, currentPage]);

  const getOrdinalNum = (n) =>
    n + (n > 0 ? ['th', 'st', 'nd', 'rd'][(n > 3 && n < 21) || n % 10 > 3 ? 0 : n % 10] : '');

  const formatDate = (dateString) => {
    if (!dateString) return 'Unknown Date';
    try {
      const date = new Date(dateString);
      const dayName = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(date);
      const dayNum = date.getDate();
      const monthName = new Intl.DateTimeFormat('en-US', { month: 'long' }).format(date);
      const year = date.getFullYear();
      return `${dayName}, ${getOrdinalNum(dayNum)} ${monthName} ${year}`;
    } catch {
      return dateString;
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-4xl">
        <EmptyState
          icon={AlertCircle}
          title="Failed to load attendance"
          description={error}
          action={
            <Button variant="secondary" onClick={() => window.location.reload()}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-6"
    >
      <PageHeader
        eyebrow="Daily Register"
        title="My Attendance"
        description="View your daily attendance and check-in records."
      />

      {attendance.length > 0 && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                Attendance Score
              </p>
              <p
                className={cn(
                  'mt-1 font-display text-2xl font-bold',
                  summaryStats.percentage < 90 ? 'text-warning' : 'text-success'
                )}
              >
                {summaryStats.percentage}%
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                Days Present
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-success">
                {summaryStats.present}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                Days Absent
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-danger">
                {summaryStats.absent}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                Days Late
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-warning">
                {summaryStats.late}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardContent className="space-y-5 p-5">
          {attendance.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex items-center">
                  <Filter
                    className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-fg-muted"
                    aria-hidden="true"
                  />
                  <select
                    aria-label="Filter by status"
                    value={filterStatus}
                    onChange={(e) => {
                      setFilterStatus(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="min-h-10 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken pl-8 pr-3 text-xs font-medium text-fg-primary focus-visible:border-accent focus-visible:outline-none"
                  >
                    <option value="All">All Statuses</option>
                    <option value="Present">Present</option>
                    <option value="Absent">Absent</option>
                    <option value="Late">Late</option>
                  </select>
                </div>

                {terms.length > 0 && (
                  <select
                    aria-label="Filter by term"
                    value={filterTerm}
                    onChange={(e) => {
                      setFilterTerm(e.target.value);
                      setFilterWeek('All');
                      setCurrentPage(1);
                    }}
                    className="min-h-10 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs font-medium text-fg-primary focus-visible:border-accent focus-visible:outline-none"
                  >
                    <option value="All">All Terms</option>
                    {terms.map((term) => (
                      <option key={term} value={term}>
                        {term}
                      </option>
                    ))}
                  </select>
                )}

                {filterTerm !== 'All' && weeksForTerm.length > 0 && (
                  <select
                    aria-label="Filter by week"
                    value={filterWeek}
                    onChange={(e) => {
                      setFilterWeek(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="min-h-10 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 text-xs font-medium text-fg-primary focus-visible:border-accent focus-visible:outline-none"
                  >
                    <option value="All">All Weeks</option>
                    {weeksForTerm.map((w) => (
                      <option key={w} value={w}>
                        Week {w}
                      </option>
                    ))}
                  </select>
                )}

                <Button
                  variant={showAbsencesOnly ? 'danger' : 'outline'}
                  size="sm"
                  onClick={() => {
                    setShowAbsencesOnly((prev) => !prev);
                    setCurrentPage(1);
                  }}
                >
                  {showAbsencesOnly ? 'Clear Absent Filter' : 'Show Absences Only'}
                </Button>
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
                  setCurrentPage(1);
                }}
              >
                <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
                <span>Sort: {sortOrder === 'desc' ? 'Newest' : 'Oldest'}</span>
              </Button>
            </div>
          )}

          {processedData.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="No attendance records found"
              description="Try adjusting your term, week, or status filters."
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-center">Term</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedData.map((rec, idx) => {
                    const cls = getStatusClass(rec.status);
                    const variant =
                      cls === 'present' ? 'success' : cls === 'late' ? 'warning' : 'danger';
                    return (
                      <TableRow key={rec.id || idx}>
                        <TableCell className="font-medium text-fg-primary">
                          <span className="inline-flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-accent" aria-hidden="true" />
                            <span>
                              {formatDate(rec.date)}{' '}
                              {rec.week_number ? `(Week ${rec.week_number})` : ''}
                            </span>
                          </span>
                        </TableCell>
                        <TableCell className="text-center">{rec.term || 'N/A'}</TableCell>
                        <TableCell className="text-right">
                          <Badge variant={variant}>{rec.status || 'Unknown'}</Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              <Pagination
                currentPage={currentPage}
                totalItems={processedData.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
              />
            </>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
