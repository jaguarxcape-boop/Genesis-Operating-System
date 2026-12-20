import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, BookOpen, Globe, Hash, Shapes, User } from 'lucide-react';
import { studentGetSubjects } from '../../api/student/student';
import { useAuth } from '../../hooks/useAuth';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { fadeSlideUp, staggerContainer, staggerItem } from '../../motion/presets';

export default function StudentSubjects() {
  const { user } = useAuth();
  const firstName = user?.first_name || 'Student';
  const [data, setData] = useState({ subjects: [], form: '', term: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    studentGetSubjects()
      .then((res) => setData(res))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const getSubjectIcon = (name) => {
    const n = String(name || '').toLowerCase();
    if (n.includes('math') || n.includes('numeracy')) {
      return <Hash className="h-5 w-5 text-accent" strokeWidth={1.75} aria-hidden="true" />;
    }
    if (n.includes('science') || n.includes('integrated')) {
      return <Shapes className="h-5 w-5 text-success" strokeWidth={1.75} aria-hidden="true" />;
    }
    if (n.includes('english') || n.includes('language') || n.includes('literacy')) {
      return <BookOpen className="h-5 w-5 text-warning" strokeWidth={1.75} aria-hidden="true" />;
    }
    if (n.includes('creative') || n.includes('arts')) {
      return <Shapes className="h-5 w-5 text-gold" strokeWidth={1.75} aria-hidden="true" />;
    }
    if (n.includes('owop') || n.includes('world')) {
      return <Globe className="h-5 w-5 text-accent" strokeWidth={1.75} aria-hidden="true" />;
    }
    return <BookOpen className="h-5 w-5 text-accent" strokeWidth={1.75} aria-hidden="true" />;
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-36 w-full" />
          ))}
        </div>
      </div>
    );
  }

  const uniqueTeachers = new Set(data.subjects.filter((s) => s.teacher).map((s) => s.teacher)).size;

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-6"
    >
      <PageHeader
        eyebrow={`Welcome back, ${firstName}`}
        title="Your Learning Journey"
        description={`${data.form || 'Class N/A'} · ${data.term || 'Term N/A'}`}
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="accent">{data.subjects.length} Subjects</Badge>
            <Badge variant="default">{uniqueTeachers} Teachers</Badge>
          </div>
        }
      />

      {error ? (
        <EmptyState
          icon={AlertCircle}
          title="Error loading academic records"
          description={error}
          action={
            <Button variant="secondary" onClick={() => window.location.reload()}>
              Retry Connection
            </Button>
          }
        />
      ) : data.subjects.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No Subjects Found"
          description={`Your academic portfolio for ${
            data.term || 'the current term'
          } hasn't been finalized yet. Assignments will appear here once your Class Teacher completes registration.`}
          action={<Badge variant="default">Awaiting Finalization</Badge>}
        />
      ) : (
        <motion.div
          variants={staggerContainer}
          initial="initial"
          animate="animate"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {data.subjects.map((subj) => (
            <motion.div key={subj.id} variants={staggerItem}>
              <Card interactive className="h-full">
                <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-accent-soft">
                      {getSubjectIcon(subj.name)}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h2 className="font-display text-base font-semibold leading-snug text-fg-primary">
                        {subj.name}
                      </h2>
                      {subj.teacher ? (
                        <p className="flex items-center gap-1.5 text-xs text-fg-muted">
                          <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{subj.teacher}</span>
                        </p>
                      ) : (
                        <p className="flex items-center gap-1.5 text-xs text-warning">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Teacher Not Assigned</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {subj.category && (
                    <div className="border-t border-border-subtle pt-3">
                      <Badge variant="default">{subj.category}</Badge>
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </motion.div>
      )}
    </motion.div>
  );
}
