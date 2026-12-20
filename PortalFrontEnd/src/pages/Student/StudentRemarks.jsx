import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, MessageSquareText } from 'lucide-react';
import { studentGetRemarks } from '../../api/student/student';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { fadeSlideUp, staggerContainer, staggerItem } from '../../motion/presets';

export default function StudentRemarks() {
  const [remarks, setRemarks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    studentGetRemarks()
      .then((data) => setRemarks(data.remarks || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <Skeleton className="h-16 w-64" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-4xl">
        <EmptyState
          icon={AlertCircle}
          title="Unable to load remarks"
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
      className="mx-auto max-w-4xl space-y-6"
    >
      <PageHeader
        eyebrow="Academic Conduct"
        title="Teacher Remarks"
        description="Feedback and observations recorded by your teachers and form master."
      />

      {remarks.length === 0 ? (
        <EmptyState
          icon={MessageSquareText}
          title="No remarks recorded yet"
          description="Teacher remarks and conduct observations for the active term will appear here."
        />
      ) : (
        <motion.ul
          variants={staggerContainer}
          initial="initial"
          animate="animate"
          className="space-y-3"
        >
          {remarks.map((remark, idx) => {
            const isObject = typeof remark === 'object' && remark !== null;
            const title = isObject
              ? remark.term_name || remark.term || remark.category || `Remark #${idx + 1}`
              : `Remark #${idx + 1}`;
            const text = isObject
              ? remark.remark || remark.comment || remark.text || JSON.stringify(remark)
              : String(remark);
            const author = isObject ? remark.teacher || remark.author : null;

            return (
              <motion.li key={remark?.id || idx} variants={staggerItem}>
                <Card>
                  <CardContent className="space-y-2 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="accent">{title}</Badge>
                      {author && <span className="text-xs text-fg-muted">By {author}</span>}
                    </div>
                    <p className="text-sm leading-relaxed text-fg-secondary">{text}</p>
                  </CardContent>
                </Card>
              </motion.li>
            );
          })}
        </motion.ul>
      )}
    </motion.div>
  );
}
