import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Activity, ChevronLeft, Clock, Search } from 'lucide-react';
import { teacherGetAuditLog } from '../../api/staff/teacher';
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

export default function StaffAuditLog() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    async function fetchLogs() {
      try {
        const response = await teacherGetAuditLog();
        const logData = response?.logs || (Array.isArray(response) ? response : []);
        setLogs(logData);
      } catch (error) {
        console.error('Failed to fetch audit logs:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchLogs();
  }, []);

  const filteredLogs = logs.filter((log) => {
    const studentName = String(log?.student_name ?? '').toLowerCase();
    const subject = String(log?.subject ?? '').toLowerCase();
    const field = String(log?.field ?? '').toLowerCase();
    const term = String(searchTerm ?? '').toLowerCase();

    return studentName.includes(term) || subject.includes(term) || field.includes(term);
  });

  const formatDate = (dateStr) => {
    const d = new Date(dateStr);
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-80 w-full" />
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
        eyebrow="Activity & Accountability"
        title="Grade Audit Log"
        description="Transparency and tracking for every grade change you make."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(PATHS.COMMON.DASHBOARD)}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Button>
        }
      />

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
                placeholder="Search students or subjects..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Search audit logs"
                className="pl-10"
              />
            </div>
            <span className="text-xs font-medium text-fg-muted">
              Showing {filteredLogs.length} recent change{filteredLogs.length === 1 ? '' : 's'}
            </span>
          </div>

          {filteredLogs.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No activity records found"
              description="No grade changes match your current search filter."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Activity</TableHead>
                  <TableHead className="text-right">IP Address</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="whitespace-nowrap text-xs text-fg-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{formatDate(log.changed_at)}</span>
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-0.5">
                        <span className="block font-medium text-fg-primary">
                          {log.student_name}
                        </span>
                        <Badge variant="default">{log.subject}</Badge>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1 text-xs">
                        <span className="text-fg-secondary">
                          Updated{' '}
                          <strong className="font-semibold text-fg-primary">
                            {String(log.field || '').replace('_', ' ')}
                          </strong>
                        </span>
                        <div className="flex items-center gap-1.5 font-mono">
                          <span className="rounded bg-danger-soft px-1.5 py-0.5 text-danger">
                            {log.old_value ?? 'None'}
                          </span>
                          <span className="text-fg-muted">→</span>
                          <span className="rounded bg-success-soft px-1.5 py-0.5 text-success">
                            {log.new_value}
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-fg-muted">
                      {log.ip}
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
