import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, BookOpen, Calendar, ChevronRight, FileText, ShieldCheck } from 'lucide-react';
import { studentGetResults } from '../../api/student/student';
import { PATHS } from '../../routes/paths';
import AccessRestrictedCard from '../../components/Common/AccessRestrictedCard';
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

function gradeBadgeVariant(grade) {
  const g = String(grade || '').charAt(0).toUpperCase();
  if (g === 'A' || g === '1') return 'success';
  if (g === 'B' || g === '2' || g === '3') return 'accent';
  if (g === 'C' || g === '4' || g === '5' || g === '6') return 'warning';
  if (g === 'D' || g === 'E' || g === 'F' || g === '7' || g === '8' || g === '9') return 'danger';
  return 'default';
}

export default function StudentResults() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [withheldData, setWithheldData] = useState(null);

  useEffect(() => {
    const fetchResults = async () => {
      try {
        setLoading(true);
        const response = await studentGetResults();
        setData(response);
      } catch (err) {
        if (err.status === 403 && err.data?.withheld) {
          setWithheldData(err.data);
        } else {
          setError(err.message);
        }
      } finally {
        setLoading(false);
      }
    };
    fetchResults();
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || withheldData) {
    return (
      <div className="mx-auto max-w-3xl py-6">
        {withheldData ? (
          <AccessRestrictedCard
            title="Access Restricted"
            message={
              withheldData.message ||
              'Your results are withheld due to outstanding fee arrears. Please settle your account to view your report card.'
            }
            balance={withheldData.balance}
            financePath={PATHS.STUDENT.FINANCE}
            onBack={() => navigate(-1)}
          />
        ) : (
          <EmptyState
            icon={AlertCircle}
            title="Archive Access"
            description={
              error.includes('restricted')
                ? 'The portal is currently in rollover mode, but you can still view your historical archives.'
                : error
            }
            action={
              <Button variant="secondary" onClick={() => window.location.reload()}>
                Retry Load
              </Button>
            }
          />
        )}
      </div>
    );
  }

  const academicYears = data?.years || [];
  const summary = data?.summary || { total_subjects: 0, years_on_record: 0 };

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-6"
    >
      <PageHeader
        eyebrow="Academic Summary"
        title="Results Archive"
        description="Consolidated results for every term with completed scores."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-lg)] bg-accent-soft text-accent">
              <BookOpen className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                Total Subjects Taken
              </p>
              <p className="font-display text-2xl font-bold text-fg-primary">
                {summary.total_subjects}
              </p>
              <p className="text-xs text-fg-muted">Unique subjects studied across all years.</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-lg)] bg-gold-soft text-gold">
              <Calendar className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                Years on Record
              </p>
              <p className="font-display text-2xl font-bold text-fg-primary">
                {summary.years_on_record}
              </p>
              <p className="text-xs text-fg-muted">Academic history from enrollment to date.</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {academicYears.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No archived results yet"
          description="Completed term results will appear here once your teachers and administration publish them."
        />
      ) : (
        <motion.div
          variants={staggerContainer}
          initial="initial"
          animate="animate"
          className="space-y-8"
        >
          {academicYears.map((yearGroup, yIdx) => (
            <motion.section key={yIdx} variants={staggerItem} className="space-y-4">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-fg-primary">
                <span className="h-2.5 w-2.5 rounded-full bg-accent" aria-hidden="true" />
                <span>{yearGroup.year} Academic Year</span>
              </h2>

              <div className="space-y-4">
                {yearGroup.terms.map((termGroup, tIdx) => (
                  <Card key={tIdx}>
                    <CardContent className="space-y-4 p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1">
                          <h3 className="font-display text-base font-semibold text-fg-primary">
                            {termGroup.term_name}
                          </h3>
                          <Badge
                            variant={
                              termGroup.completion_status === 'ongoing' ? 'warning' : 'success'
                            }
                          >
                            {termGroup.completion_status === 'ongoing'
                              ? 'Session Ongoing'
                              : 'Completed Archive'}
                          </Badge>
                        </div>

                        <Button
                          variant="soft"
                          size="sm"
                          onClick={() => navigate(PATHS.STUDENT.REPORT_CARD(termGroup.term_id))}
                        >
                          <FileText className="h-4 w-4" aria-hidden="true" />
                          <span>Official Report Card</span>
                        </Button>
                      </div>

                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Subject</TableHead>
                            <TableHead className="text-center">Score</TableHead>
                            <TableHead className="text-center">Grade</TableHead>
                            <TableHead className="text-right">Details</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {termGroup.results.map((res, rIdx) => (
                            <TableRow key={rIdx}>
                              <TableCell className="font-medium text-fg-primary">
                                {res.subject}
                              </TableCell>
                              <TableCell className="text-center font-mono">
                                {res.total != null ? res.total.toFixed(1) : '—'}
                              </TableCell>
                              <TableCell className="text-center">
                                <Badge variant={gradeBadgeVariant(res.grade)}>{res.grade}</Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                <ChevronRight
                                  className="ml-auto h-4 w-4 text-fg-muted"
                                  aria-hidden="true"
                                />
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </motion.section>
          ))}
        </motion.div>
      )}
    </motion.div>
  );
}
