import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, BookOpen, Inbox, Users, Zap } from 'lucide-react';
import { teacherGetAssignments } from '../../api/staff/teacher';
import { PATHS } from '../../routes/paths';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { fadeSlideUp, staggerContainer, staggerItem } from '../../motion/presets';

export default function StaffAssignments() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchAssignments = async () => {
      try {
        setLoading(true);
        const response = await teacherGetAssignments();
        setData(response);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchAssignments();
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-36 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={AlertCircle}
          title="Error loading assignments"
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

  const hasSubjects = data?.subjects && data.subjects.length > 0;
  const hasForms = data?.forms && data.forms.length > 0;

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-8"
    >
      <PageHeader
        eyebrow={`${data?.term || 'Current Term'} · ${data?.academic_year || ''}`}
        title="My Assignments"
        description="Manage subject grades, daily assessments, class attendance, and terminal remarks."
      />

      {!hasSubjects && !hasForms ? (
        <EmptyState
          icon={Inbox}
          title="No Active Assignments Found"
          description="You haven't been assigned any subjects or form tutor roles for the current term yet. Contact the school administration for updates."
          action={
            <Button onClick={() => navigate(PATHS.COMMON.DASHBOARD)}>Return to Dashboard</Button>
          }
        />
      ) : (
        <div className="space-y-8">
          {hasSubjects && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold text-fg-primary">
                  <BookOpen className="h-5 w-5 text-accent" aria-hidden="true" />
                  <span>Subject Allocations</span>
                </h2>
                <Badge variant="accent">
                  {data.subjects.length} Assignment{data.subjects.length !== 1 ? 's' : ''}
                </Badge>
              </div>

              <motion.div
                variants={staggerContainer}
                initial="initial"
                animate="animate"
                className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
              >
                {data.subjects.map((s) => (
                  <motion.div key={s.id} variants={staggerItem}>
                    <Card interactive className="h-full">
                      <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
                        <div className="space-y-1">
                          <h3 className="font-display text-base font-semibold text-fg-primary">
                            {s.subject_name}
                          </h3>
                          <p className="text-xs text-fg-muted">
                            {s.form_name} · {s.student_count} Student
                            {s.student_count !== 1 ? 's' : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2 pt-2">
                          <Button
                            size="sm"
                            onClick={() => navigate(PATHS.STAFF.GRADES(s.id))}
                          >
                            Manage Grades
                          </Button>
                          <Button
                            variant="soft"
                            size="sm"
                            onClick={() => navigate(`${PATHS.STAFF.GRADES(s.id)}?tab=daily`)}
                          >
                            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Daily Tests</span>
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </motion.div>
            </section>
          )}

          {hasForms && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold text-fg-primary">
                  <Users className="h-5 w-5 text-gold" aria-hidden="true" />
                  <span>Form Tutor Roles</span>
                </h2>
                <Badge variant="gold">
                  {data.forms.length} Class{data.forms.length !== 1 ? 'es' : ''}
                </Badge>
              </div>

              <motion.div
                variants={staggerContainer}
                initial="initial"
                animate="animate"
                className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
              >
                {data.forms.map((f) => (
                  <motion.div key={f.id} variants={staggerItem}>
                    <Card interactive className="h-full border-gold/25">
                      <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
                        <div className="space-y-1">
                          <h3 className="font-display text-base font-semibold text-fg-primary">
                            {f.form_name}
                          </h3>
                          <p className="text-xs text-fg-muted">
                            {f.student_count} Student{f.student_count !== 1 ? 's' : ''} · Form Tutor
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2 pt-2">
                          <Button
                            size="sm"
                            onClick={() => navigate(PATHS.STAFF.ATTENDANCE(f.id))}
                          >
                            Attendance
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => navigate(PATHS.STAFF.REMARKS(f.id))}
                          >
                            Remarks
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </motion.div>
            </section>
          )}
        </div>
      )}
    </motion.div>
  );
}
