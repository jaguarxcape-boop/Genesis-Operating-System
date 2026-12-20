import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Calendar,
  ChevronLeft,
  ExternalLink,
  MessageSquare,
  Phone,
  Search,
  ShieldAlert,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { teacherGetClassStudents } from '../../api/staff/teacher';
import { PATHS } from '../../routes/paths';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/Table';
import { fadeSlideUp } from '../../motion/presets';

export default function StaffClassOverview() {
  const { faId } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ students: [] });
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);

  useEffect(() => {
    async function loadData() {
      try {
        const response = await teacherGetClassStudents(faId, 'FORM');
        setData(response);
      } catch (error) {
        console.error('Failed to load class overview:', error);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [faId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (!data || !data.students) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={ShieldAlert}
          title="Class Not Found"
          description="We couldn't find the roster for this class assignment."
          action={
            <Button variant="secondary" onClick={() => navigate(PATHS.COMMON.DASHBOARD)}>
              Back to Dashboard
            </Button>
          }
        />
      </div>
    );
  }

  const filteredStudents = data.students.filter(
    (s) =>
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.admission_number.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const pendingRemarks = data.students.filter((s) => !s.remark).length;

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-6"
    >
      <PageHeader
        eyebrow="Form Tutor Workspace"
        title="Class Roster Overview"
        description={`Managing ${data.students.length} students in your form class.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={data.is_locked ? 'warning' : 'success'}>
              {data.is_locked ? (
                <>
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Term Locked</span>
                </>
              ) : (
                <span>Term Active</span>
              )}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(PATHS.COMMON.DASHBOARD)}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Dashboard</span>
            </Button>
          </div>
        }
      />

      {/* Quick Actions & Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => navigate(PATHS.STAFF.ATTENDANCE(faId))}>
            <Calendar className="h-4 w-4" aria-hidden="true" />
            <span>Mark Register</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(PATHS.STAFF.REMARKS(faId))}
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            <span>Input Remarks</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Enrolled: {data.students.length}</span>
          </Badge>
          <Badge variant={pendingRemarks > 0 ? 'warning' : 'success'}>
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Remarks: {pendingRemarks} Pending</span>
          </Badge>
          {pendingRemarks > 0 && (
            <Button
              variant="soft"
              size="sm"
              onClick={() => navigate(PATHS.STAFF.REMARKS(faId))}
            >
              Finish Remarks
            </Button>
          )}
        </div>
      </div>

      {/* Roster */}
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="relative max-w-sm">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
              aria-hidden="true"
            />
            <Input
              type="search"
              placeholder="Search by name or admission number..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Search class roster"
              className="pl-10"
            />
          </div>

          {filteredStudents.length === 0 ? (
            <EmptyState
              title="No matching students"
              description={`No students found matching "${searchTerm}".`}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Admission #</TableHead>
                  <TableHead>Guardian Contact</TableHead>
                  <TableHead>Remark Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStudents.map((student) => (
                  <TableRow key={student.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent">
                          {student.name.charAt(0)}
                        </div>
                        <div>
                          <span className="block font-semibold text-fg-primary">
                            {student.name}
                          </span>
                          <span className="text-xs text-fg-muted">Student</span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-fg-primary">
                      {student.admission_number}
                    </TableCell>
                    <TableCell>
                      {student.guardian_name ? (
                        <div className="space-y-0.5 text-xs">
                          <span className="flex items-center gap-1.5 font-medium text-fg-primary">
                            <User className="h-3.5 w-3.5 text-fg-muted" aria-hidden="true" />
                            <span>{student.guardian_name}</span>
                          </span>
                          <span className="flex items-center gap-1.5 text-fg-muted">
                            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{student.guardian_phone}</span>
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-fg-muted">No contact info</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={student.remark ? 'success' : 'warning'}>
                        {student.remark ? 'Drafted' : 'Required'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`View profile for ${student.name}`}
                        title="View Profile"
                        onClick={() => setSelectedStudent(student)}
                      >
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Student Profile Dialog */}
      <Dialog
        open={Boolean(selectedStudent)}
        onOpenChange={(open) => {
          if (!open) setSelectedStudent(null);
        }}
      >
        <DialogContent className="max-w-lg">
          {selectedStudent && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-lg font-bold text-accent">
                    {selectedStudent.name.charAt(0)}
                  </div>
                  <div>
                    <DialogTitle>{selectedStudent.name}</DialogTitle>
                    <DialogDescription className="font-mono text-xs">
                      Student · {selectedStudent.admission_number}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <div className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken/60 p-3.5 space-y-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-fg-muted">
                    <User className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    <span>Personal Information</span>
                  </h3>
                  <div className="flex justify-between text-xs">
                    <span className="text-fg-muted">Status</span>
                    <Badge variant="success">Active Enrollment</Badge>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-fg-muted">Admission Number</span>
                    <span className="font-mono font-semibold text-fg-primary">
                      {selectedStudent.admission_number}
                    </span>
                  </div>
                </div>

                <div className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken/60 p-3.5 space-y-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-fg-muted">
                    <Phone className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    <span>Emergency Contact</span>
                  </h3>
                  <div className="flex justify-between text-xs">
                    <span className="text-fg-muted">Guardian</span>
                    <span className="font-medium text-fg-primary">
                      {selectedStudent.guardian_name || 'Not Provided'}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-fg-muted">Phone</span>
                    <span className="font-mono text-fg-primary">
                      {selectedStudent.guardian_phone || 'Not Provided'}
                    </span>
                  </div>
                </div>

                <div className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken/60 p-3.5 space-y-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-fg-muted">
                    <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                    <span>Academic Standing</span>
                  </h3>
                  <div className="flex justify-between text-xs">
                    <span className="text-fg-muted">Remark Status</span>
                    <Badge variant={selectedStudent.remark ? 'success' : 'warning'}>
                      {selectedStudent.remark ? 'Drafted' : 'Pending Review'}
                    </Badge>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-fg-muted">Conduct</span>
                    <span className="font-medium text-fg-primary">
                      {selectedStudent.conduct || 'N/A'}
                    </span>
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button variant="secondary" onClick={() => setSelectedStudent(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
