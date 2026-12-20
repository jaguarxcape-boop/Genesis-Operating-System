import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  KeyRound,
  Lightbulb,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import {
  fetchStudentProfile,
  updateGuardianEmail,
  requestGuardianEmailVerification,
  verifyGuardianEmailOTP,
} from '../../api/student/profile';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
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
import { fadeSlideUp } from '../../motion/presets';

function ProfileRow({ label, value, highlight = false }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
      <span className="text-fg-muted">{label}</span>
      <span className={highlight ? 'font-semibold text-accent' : 'font-medium text-fg-primary'}>
        {value}
      </span>
    </div>
  );
}

export default function StudentProfile() {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [newGuardianEmail, setNewGuardianEmail] = useState('');
  const [isSavingEmail, setIsSavingEmail] = useState(false);
  const { notify } = usePremiumNotification();

  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [verificationOtp, setVerificationOtp] = useState('');
  const [isRequestingOtp, setIsRequestingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);

  useEffect(() => {
    if (resendCountdown <= 0) return undefined;
    const timer = setTimeout(() => setResendCountdown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCountdown]);

  useEffect(() => {
    fetchStudentProfile()
      .then((data) => setProfile(data))
      .catch(() => setError('Could not load profile data. Please try again later.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={AlertCircle}
          title="Could not load profile"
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

  const { student, current_enrollment, form_teacher, attendance_summary } = profile || {};

  const handleEditEmailClick = () => {
    setNewGuardianEmail(student?.guardian_email || '');
    setIsEditingEmail(true);
  };

  const handleSaveEmail = async () => {
    try {
      setIsSavingEmail(true);
      await updateGuardianEmail(newGuardianEmail);
      setProfile((prev) => ({
        ...prev,
        student: {
          ...prev.student,
          guardian_email: newGuardianEmail,
          is_guardian_email_verified: false,
        },
      }));
      setIsEditingEmail(false);
      notify('Guardian email updated. Please verify the new address.', 'success');
    } catch (err) {
      notify(err.response?.data?.detail || 'Failed to update email.', 'error');
    } finally {
      setIsSavingEmail(false);
    }
  };

  const handleStartVerification = async () => {
    if (!student?.guardian_email) {
      notify('Please enter a guardian email first.', 'error');
      return;
    }
    setIsRequestingOtp(true);
    try {
      await requestGuardianEmailVerification();
      setShowVerifyModal(true);
      setVerificationOtp('');
      setResendCountdown(60);
      notify(`Verification code sent to ${student.guardian_email}`, 'success');
    } catch (err) {
      notify(err?.data?.detail || err?.message || 'Failed to send verification email.', 'error');
    } finally {
      setIsRequestingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCountdown > 0 || isRequestingOtp) return;
    setIsRequestingOtp(true);
    try {
      await requestGuardianEmailVerification();
      setResendCountdown(60);
      notify('A new verification code has been dispatched.', 'success');
    } catch (err) {
      notify(err?.data?.detail || err?.message || 'Failed to resend code.', 'error');
    } finally {
      setIsRequestingOtp(false);
    }
  };

  const handleConfirmOtp = async () => {
    const cleanOtp = verificationOtp.trim();
    if (cleanOtp.length !== 6) {
      notify('Please enter a valid 6-digit code.', 'error');
      return;
    }
    setIsVerifyingOtp(true);
    try {
      await verifyGuardianEmailOTP(cleanOtp);
      setProfile((prev) => ({
        ...prev,
        student: {
          ...prev.student,
          is_guardian_email_verified: true,
        },
      }));
      setShowVerifyModal(false);
      notify('Guardian email verified successfully!', 'success');
    } catch (err) {
      notify(err?.data?.detail || err?.message || 'Invalid or expired verification code.', 'error');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-6"
    >
      <PageHeader
        eyebrow="My Profile"
        title={student?.full_name || 'Student Profile'}
        description={`Admission number: ${student?.admission_number || '—'}`}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Academic Placement */}
        <Card>
          <CardContent className="space-y-3 p-5">
            <div>
              <h2 className="font-display text-base font-semibold text-fg-primary">
                Academic Placement
              </h2>
              <p className="text-xs text-fg-muted">
                Your current official academic positioning in the school.
              </p>
            </div>
            <div className="divide-y divide-border-subtle">
              <ProfileRow
                label="Current Class / Form"
                value={current_enrollment?.form || 'Unassigned'}
                highlight
              />
              <ProfileRow
                label="Academic Program"
                value={current_enrollment?.department || 'General'}
              />
              <ProfileRow
                label="Form Master / Class Tutor"
                value={form_teacher?.name || 'Unassigned'}
              />
              <ProfileRow
                label="Current Term"
                value={`${profile?.active_term || 'Term 1'} (${
                  profile?.active_year || 'Current Academic Year'
                })`}
              />
            </div>
          </CardContent>
        </Card>

        {/* Contact & Guardian Info */}
        <Card>
          <CardContent className="space-y-3 p-5">
            <div>
              <h2 className="font-display text-base font-semibold text-fg-primary">
                Contact &amp; Guardian Info
              </h2>
              <p className="text-xs text-fg-muted">Registered contact and emergency details.</p>
            </div>
            <div className="divide-y divide-border-subtle">
              <ProfileRow
                label="Institutional Handle (@)"
                value={`@${student?.username_handle || '—'}`}
              />
              <ProfileRow label="Email" value={student?.email || 'Not provided'} />
              <ProfileRow
                label="Residential Address"
                value={student?.residential_address || 'Not provided'}
              />
              <ProfileRow label="Guardian" value={student?.guardian_name || '—'} />
              <ProfileRow label="Guardian Phone" value={student?.guardian_phone || '—'} />

              <div className="space-y-2 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-fg-muted">Guardian Email</span>
                  {!isEditingEmail && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-fg-primary">
                        {student?.guardian_email || 'Not provided'}
                      </span>
                      {student?.guardian_email &&
                        (student?.is_guardian_email_verified ? (
                          <Badge variant="success">
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            <span>Verified</span>
                          </Badge>
                        ) : (
                          <>
                            <Badge variant="warning">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              <span>Unverified</span>
                            </Badge>
                            <Button
                              variant="soft"
                              size="sm"
                              onClick={handleStartVerification}
                              loading={isRequestingOtp}
                            >
                              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{isRequestingOtp ? 'Sending...' : 'Verify Now'}</span>
                            </Button>
                          </>
                        ))}
                      <Button variant="ghost" size="sm" onClick={handleEditEmailClick}>
                        Edit
                      </Button>
                    </div>
                  )}
                </div>

                {isEditingEmail && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        type="email"
                        value={newGuardianEmail}
                        onChange={(e) => setNewGuardianEmail(e.target.value)}
                        placeholder="Enter parent email"
                        disabled={isSavingEmail}
                        className="min-w-[200px] flex-1"
                      />
                      <Button size="sm" onClick={handleSaveEmail} loading={isSavingEmail}>
                        Save
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsEditingEmail(false)}
                        disabled={isSavingEmail}
                      >
                        Cancel
                      </Button>
                    </div>
                    <p className="flex items-center gap-1.5 text-xs text-warning">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Changing this address will require verification before attendance alerts can
                        be sent.
                      </span>
                    </p>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Personal Details */}
        <Card>
          <CardContent className="space-y-3 p-5">
            <div>
              <h2 className="font-display text-base font-semibold text-fg-primary">
                Personal Details
              </h2>
              <p className="text-xs text-fg-muted">
                Key personal information for your school record.
              </p>
            </div>
            <div className="divide-y divide-border-subtle">
              <ProfileRow label="Gender" value={student?.gender || 'N/A'} />
              <ProfileRow label="Nationality" value={student?.nationality || 'N/A'} />
              <ProfileRow label="Religion" value={student?.religion || 'N/A'} />
              <ProfileRow label="Admission Date" value={student?.admission_date || 'N/A'} />
            </div>
          </CardContent>
        </Card>

        {/* Attendance Overview */}
        <Card>
          <CardContent className="space-y-3 p-5">
            <div>
              <h2 className="font-display text-base font-semibold text-fg-primary">
                Attendance Overview
              </h2>
              <p className="text-xs text-fg-muted">Your attendance metrics for this term.</p>
            </div>
            <div className="divide-y divide-border-subtle">
              <ProfileRow label="Days Present" value={attendance_summary?.present || 0} />
              <ProfileRow label="Days Absent" value={attendance_summary?.absent || 0} />
              <ProfileRow label="Days Late" value={attendance_summary?.late || 0} />
              <ProfileRow
                label="Overall Attendance Rate"
                value={attendance_summary?.rate ? `${attendance_summary.rate}%` : '100%'}
                highlight
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Guardian Email Verification Dialog */}
      <Dialog
        open={showVerifyModal}
        onOpenChange={(open) => {
          if (!isVerifyingOtp) setShowVerifyModal(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <div className="mb-1 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] bg-accent-soft text-accent">
                <KeyRound className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <DialogTitle>Verify Guardian Email</DialogTitle>
                <DialogDescription>Securing automated attendance updates</DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-4 text-sm">
            <p className="text-fg-secondary">
              A 6-digit confirmation code and a 1-click verification link were sent to{' '}
              <strong className="text-accent">{student?.guardian_email}</strong>.
            </p>

            <div className="space-y-1.5">
              <label
                htmlFor="guardian-otp-input"
                className="block text-xs font-bold uppercase tracking-wider text-fg-muted"
              >
                Enter 6-Digit Code
              </label>
              <Input
                id="guardian-otp-input"
                type="text"
                maxLength={6}
                value={verificationOtp}
                onChange={(e) => setVerificationOtp(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="••••••"
                className="text-center font-mono text-lg tracking-[0.4em]"
                autoFocus
              />
            </div>

            <div className="flex items-center justify-between text-xs text-fg-muted">
              <span>
                {resendCountdown > 0 ? (
                  `Resend code in ${resendCountdown}s`
                ) : (
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={isRequestingOtp}
                    className="font-semibold text-accent underline-offset-4 hover:underline"
                  >
                    Resend Code
                  </button>
                )}
              </span>
              <span>Valid for 30 minutes</span>
            </div>

            <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--accent-primary-border)] bg-accent-soft p-3 text-xs text-fg-secondary">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>
                Your guardian can also click the direct confirmation button sent to their email
                inbox.
              </span>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowVerifyModal(false)}
              disabled={isVerifyingOtp}
            >
              Close
            </Button>
            <Button
              onClick={handleConfirmOtp}
              loading={isVerifyingOtp}
              disabled={isVerifyingOtp || verificationOtp.trim().length !== 6}
            >
              {isVerifyingOtp ? 'Verifying...' : 'Verify Code'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
