import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  CheckCircle2,
  Lightbulb,
} from 'lucide-react';
import { publicVerifyGuardianEmail } from '../../api/student/profile';
import { PATHS } from '../../routes/paths';
import useTenantStore from '../../store/tenantStore';
import { fadeSlideUp } from '../../motion/presets';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';

export default function VerifyGuardianEmail() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');
  const schoolName = useTenantStore((state) => state.schoolName);

  const [loading, setLoading] = useState(() => Boolean(token));
  const [success, setSuccess] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState(() =>
    token ? null : 'No verification token provided. Please check the link in your email.'
  );

  useEffect(() => {
    if (!token) return;

    publicVerifyGuardianEmail(token)
      .then((res) => {
        setData(res);
        setSuccess(true);
      })
      .catch((err) => {
        setError(
          err?.data?.detail || err?.message || 'Verification link is invalid or has expired.'
        );
      })
      .finally(() => setLoading(false));
  }, [token]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12">
      <motion.div
        variants={fadeSlideUp}
        initial="initial"
        animate="animate"
        className="w-full max-w-md"
      >
        <Card className="border-border-subtle bg-surface shadow-overlay">
          <CardContent className="p-8 text-center">
            {loading ? (
              <div className="flex flex-col items-center gap-4 py-8">
                <RefreshCw
                  className="h-9 w-9 animate-spin text-accent"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <h1 className="font-display text-lg font-bold text-fg-primary">
                    Verifying Guardian Email...
                  </h1>
                  <p className="text-sm text-fg-muted">
                    Please wait while we confirm your email address with the school registry.
                  </p>
                </div>
              </div>
            ) : success ? (
              <div className="flex flex-col items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success-soft text-success">
                  <ShieldCheck className="h-8 w-8" strokeWidth={1.75} aria-hidden="true" />
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-success">
                    Official Confirmation
                  </span>
                  <h1 className="font-display text-2xl font-bold text-fg-primary">
                    Email Verified Successfully
                  </h1>
                </div>

                <p className="text-sm leading-relaxed text-fg-secondary">
                  Thank you! The email address{' '}
                  <strong className="font-semibold text-accent">{data?.guardian_email}</strong> is
                  now verified for{' '}
                  <strong className="font-semibold text-fg-primary">{data?.student_name}</strong>{' '}
                  at{' '}
                  <strong className="font-semibold text-fg-primary">
                    {data?.school_name || schoolName || 'Genesis OS'}
                  </strong>
                  .
                </p>

                <div className="w-full rounded-[var(--radius-md)] border border-success/25 bg-success-soft p-4 text-left text-xs leading-relaxed text-fg-secondary">
                  <div className="mb-1 flex items-center gap-2 font-semibold text-success">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Active Alerts Enabled</span>
                  </div>
                  You will automatically receive daily attendance updates, emergency notices, and
                  term academic reports directly in your inbox.
                </div>

                <Button
                  size="lg"
                  className="mt-2 w-full"
                  onClick={() => navigate(PATHS.AUTH.LOGIN)}
                >
                  <span>Go to Portal Login</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-danger-soft text-danger">
                  <AlertTriangle className="h-8 w-8" strokeWidth={1.75} aria-hidden="true" />
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-danger">
                    Link Invalid or Expired
                  </span>
                  <h1 className="font-display text-2xl font-bold text-fg-primary">
                    Verification Failed
                  </h1>
                </div>

                <p className="text-sm leading-relaxed text-fg-secondary">{error}</p>

                <div className="w-full rounded-[var(--radius-md)] border border-danger/25 bg-danger-soft p-4 text-left text-xs leading-relaxed text-fg-secondary">
                  <div className="mb-1 flex items-center gap-2 font-semibold text-fg-primary">
                    <Lightbulb className="h-4 w-4 text-warning" aria-hidden="true" />
                    <span>How to resolve</span>
                  </div>
                  Log in to your ward&apos;s student portal and click{' '}
                  <strong className="text-fg-primary">Verify Now</strong> under Profile to request
                  a fresh confirmation link or enter a 6-digit code.
                </div>

                <Button
                  variant="secondary"
                  size="lg"
                  className="mt-2 w-full"
                  onClick={() => navigate(PATHS.AUTH.LOGIN)}
                >
                  Return to Login
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
