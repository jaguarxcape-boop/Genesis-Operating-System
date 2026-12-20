import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Eye,
  EyeOff,
  User,
  Lock,
  LogIn,
  ShieldCheck,
  RefreshCcw,
  ArrowLeft,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTitle } from '../../hooks/useTitle';
import { useSound } from '../../hooks/useSound';
import useTenantStore from '../../store/tenantStore';
import { PATHS } from '../../routes/paths';
import { getInstitutionalUrl } from '../../api/config';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { sanitizeNextPath } from '../../utils/authRedirect';
import { fadeSlideUp } from '../../motion/presets';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Card, CardContent } from '../../components/ui/Card';
import OtpInput from '../../components/Common/OtpInput';
import GenesisLogo from '../../components/GenesisLogo';

const OTP_EXPIRY_SECONDS = 5 * 60;
const RESEND_COOLDOWN_SEC = 60;

/**
 * Login Page
 * Handles user authentication with email/username handle and password, then SMS OTP verification.
 */
export default function Login() {
  useTitle('Portal Login');
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { notify } = usePremiumNotification();
  const { playSuccess, playError, playClick } = useSound();
  const { login, verifyOtp, resendOtp, isLoading, error, clearError } = useAuth();
  const schoolName = useTenantStore((state) => state.schoolName);
  const schoolId = useTenantStore((state) => state.schoolId);
  const logoUrl = useTenantStore((state) => state.logoUrl);

  const [formData, setFormData] = useState({ username: '', password: '' });
  const [localError, setLocalError] = useState(null);
  const [localSuccess, setLocalSuccess] = useState(null);
  const [showPassword, setShowPassword] = useState(false);

  const [showOtp, setShowOtp] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [phoneHint, setPhoneHint] = useState('');
  const [usernameHandle, setUsernameHandle] = useState('');

  const [otpSecondsLeft, setOtpSecondsLeft] = useState(OTP_EXPIRY_SECONDS);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);

  const otpTimerRef = useRef(null);
  const resendTimerRef = useRef(null);

  const getPostLoginPath = () => {
    const fromState = location.state?.from;
    if (typeof fromState === 'string' && fromState) {
      const safe = sanitizeNextPath(fromState);
      if (safe) return safe;
    }
    return sanitizeNextPath(searchParams.get('next'));
  };

  const navigateAfterLogin = () => {
    playSuccess();
    const pendingPath = getPostLoginPath();
    if (pendingPath) navigate(pendingPath, { replace: true });
    else navigate(PATHS.COMMON.DASHBOARD, { replace: true });
  };

  const formatCountdown = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const startOtpCountdown = () => {
    if (otpTimerRef.current) clearInterval(otpTimerRef.current);
    setOtpSecondsLeft(OTP_EXPIRY_SECONDS);
    otpTimerRef.current = setInterval(() => {
      setOtpSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(otpTimerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const startResendCooldown = () => {
    if (resendTimerRef.current) clearInterval(resendTimerRef.current);
    setResendCooldown(RESEND_COOLDOWN_SEC);
    resendTimerRef.current = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(resendTimerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (otpTimerRef.current) clearInterval(otpTimerRef.current);
      if (resendTimerRef.current) clearInterval(resendTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (searchParams.get('expired')) {
      notify('Your session has expired. Please login again to continue.', 'warning');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setLocalError(null);
    setLocalSuccess(null);
    clearError();
  };

  const goBackToLogin = () => {
    playClick();
    setShowOtp(false);
    setOtpCode('');
    setLocalError(null);
    setLocalSuccess(null);
    clearError();
    if (otpTimerRef.current) clearInterval(otpTimerRef.current);
    if (resendTimerRef.current) clearInterval(resendTimerRef.current);
  };

  const enterOtpMode = (result) => {
    setShowOtp(true);
    const usernameH = Array.isArray(result.username_handle)
      ? result.username_handle[0]
      : result.username_handle;
    const hint = Array.isArray(result.phone_hint) ? result.phone_hint[0] : result.phone_hint;
    const detailMsg = Array.isArray(result.detail) ? result.detail[0] : result.detail;
    setUsernameHandle(usernameH);
    setPhoneHint(hint);
    setLocalError(null);
    setLocalSuccess(detailMsg || 'OTP sent to your phone via SMS.');
    startOtpCountdown();
    startResendCooldown();
    setTimeout(() => setLocalSuccess(null), 4000);
  };

  const handleOtpSubmit = async (e, autoValue) => {
    if (e) e.preventDefault();
    const code = autoValue || otpCode;
    if (!code.trim() || code.length !== 4) {
      setLocalError('Please enter the complete 4-digit code.');
      return;
    }
    const result = await verifyOtp(usernameHandle, code);
    if (result.success) {
      navigateAfterLogin();
    } else {
      playError();
      const errMsg =
        typeof result.error === 'string'
          ? result.error
          : result.error?.detail || 'Invalid or expired OTP code.';
      setLocalError(errMsg);
      setLocalSuccess(null);
    }
  };

  const handleOtpComplete = (value) => {
    if (value.length === 4 && !isLoading) {
      handleOtpSubmit(null, value);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || isResending) return;
    setIsResending(true);
    setLocalError(null);
    setLocalSuccess(null);
    setOtpCode('');
    try {
      const result = await resendOtp(formData.username, formData.password);
      if (result.success) {
        playSuccess();
        setLocalSuccess('A new code has been sent to your phone.');
        startOtpCountdown();
        startResendCooldown();
        setTimeout(() => setLocalSuccess(null), 4000);
      } else {
        playError();
        setLocalError(result.error || 'Failed to resend the code. Please try again.');
      }
    } finally {
      setIsResending(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.username.trim()) {
      setLocalError('Please enter your email or username');
      return;
    }
    if (!formData.password) {
      setLocalError('Please enter your password');
      return;
    }

    if (formData.username.includes('@')) {
      const targetSubdomain = formData.username.split('@').pop();
      const currentSubdomain = useTenantStore.getState().subdomain;

      if (!targetSubdomain.includes('.') && currentSubdomain && targetSubdomain !== currentSubdomain) {
        const msg = `Redirecting to ${targetSubdomain.replace(/-/g, ' ').toUpperCase()} portal…`;
        setLocalError(msg);
        notify(msg, 'warning');
        const pendingPath = getPostLoginPath();
        const targetPath = pendingPath ? `/login?next=${encodeURIComponent(pendingPath)}` : '/login';
        setTimeout(() => {
          window.location.href = getInstitutionalUrl(targetSubdomain, targetPath);
        }, 2000);
        return;
      }
    }

    const result = await login(formData.username, formData.password, undefined, 'SMS');

    if (result.success) {
      navigateAfterLogin();
    } else if (
      result.requiresOtp ||
      (Array.isArray(result.requires_otp) && result.requires_otp[0] === 'True')
    ) {
      enterOtpMode(result);
    } else {
      playError();
      let errMsg = 'Invalid credentials. Please check your username and password.';
      if (typeof result.error === 'string') {
        errMsg = result.error;
      } else if (result.error) {
        if (Array.isArray(result.error.detail)) errMsg = result.error.detail[0];
        else if (result.error.detail) errMsg = result.error.detail;
        else if (Array.isArray(result.error.message)) errMsg = result.error.message[0];
        else if (result.error.message) errMsg = result.error.message;
        else if (Array.isArray(result.error)) errMsg = result.error[0];
      }
      setLocalError(errMsg);
    }
  };

  const displayError = localError || error;
  const resolvedErrorText =
    typeof displayError === 'string'
      ? displayError
      : displayError?.detail || displayError?.message || 'Verification failed';

  const brandName = schoolId ? schoolName : 'Genesis OS';

  return (
    <div className="relative flex min-h-dvh flex-col bg-canvas text-fg-primary">
      {/* Main Split Layout */}
      <div className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-10">
        {/* Left: Brand & Form Card */}
        <motion.div
          variants={fadeSlideUp}
          initial="initial"
          animate="animate"
          className="mx-auto w-full max-w-md"
        >
          <div className="mb-6 flex items-center gap-3">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={`${brandName} logo`}
                className="h-10 w-10 rounded-[var(--radius-md)] border border-border-subtle object-contain bg-surface p-1"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] bg-accent-soft text-accent">
                <GenesisLogo height="24px" />
              </div>
            )}
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-accent">
                Institutional Portal
              </p>
              <p className="font-display text-sm font-semibold text-fg-primary">{brandName}</p>
            </div>
          </div>

          <Card className="border-border-subtle bg-surface shadow-overlay">
            <CardContent className="p-6 sm:p-8">
              <AnimatePresence mode="wait">
                {showOtp ? (
                  <motion.div
                    key="otp-form"
                    variants={fadeSlideUp}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                  >
                    <div className="mb-6 space-y-1.5">
                      <h2 className="font-display text-2xl font-bold tracking-tight text-fg-primary">
                        Verify Your Identity
                      </h2>
                      <p className="text-sm text-fg-muted">
                        Enter the 4-digit code sent to{' '}
                        <span className="font-medium text-fg-secondary">
                          {phoneHint || 'your registered number'}
                        </span>
                        .
                      </p>
                    </div>

                    <form className="space-y-4" onSubmit={handleOtpSubmit}>
                      {displayError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-danger/30 bg-danger-soft px-3.5 py-3 text-sm text-danger"
                        >
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{resolvedErrorText}</span>
                        </div>
                      )}

                      {localSuccess && (
                        <div
                          role="status"
                          className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-success/30 bg-success-soft px-3.5 py-3 text-sm text-success"
                        >
                          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{localSuccess}</span>
                        </div>
                      )}

                      <div className="py-2">
                        <OtpInput
                          length={4}
                          value={otpCode}
                          onChange={setOtpCode}
                          onComplete={handleOtpComplete}
                          disabled={isLoading}
                          autoFocus
                        />
                      </div>

                      <div className="text-center text-xs">
                        {otpSecondsLeft > 0 ? (
                          <span
                            className={
                              otpSecondsLeft < 60 ? 'font-medium text-warning' : 'text-fg-muted'
                            }
                          >
                            Code expires in{' '}
                            <strong className="font-mono text-fg-primary">
                              {formatCountdown(otpSecondsLeft)}
                            </strong>
                          </span>
                        ) : (
                          <span className="font-medium text-danger">
                            Code has expired — please resend.
                          </span>
                        )}
                      </div>

                      <Button
                        type="submit"
                        size="lg"
                        className="w-full"
                        loading={isLoading}
                        disabled={otpCode.length < 4}
                      >
                        <LogIn className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        {isLoading ? 'Verifying…' : 'Verify & Sign In'}
                      </Button>

                      <div className="flex items-center justify-between gap-2 pt-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleResend}
                          disabled={resendCooldown > 0 || isResending || isLoading}
                        >
                          <RefreshCcw
                            className={`h-3.5 w-3.5 ${isResending ? 'animate-spin' : ''}`}
                            aria-hidden="true"
                          />
                          {isResending
                            ? 'Sending…'
                            : resendCooldown > 0
                            ? `Resend in ${resendCooldown}s`
                            : 'Resend Code'}
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={goBackToLogin}
                          disabled={isLoading}
                        >
                          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          Back to Sign In
                        </Button>
                      </div>
                    </form>
                  </motion.div>
                ) : (
                  <motion.div
                    key="credentials-form"
                    variants={fadeSlideUp}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                  >
                    <div className="mb-6 space-y-1.5">
                      <h2 className="font-display text-2xl font-bold tracking-tight text-fg-primary">
                        Sign In
                      </h2>
                      <p className="text-sm text-fg-muted">
                        Welcome back! Please sign in to your account.
                      </p>
                    </div>

                    <form className="space-y-4" onSubmit={handleSubmit}>
                      {displayError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-danger/30 bg-danger-soft px-3.5 py-3 text-sm text-danger"
                        >
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{resolvedErrorText}</span>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label
                          htmlFor="username"
                          className="block text-xs font-semibold uppercase tracking-wider text-fg-secondary"
                        >
                          Email or Username
                        </label>
                        <div className="relative">
                          <User
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <Input
                            type="text"
                            id="username"
                            name="username"
                            value={formData.username}
                            onChange={handleInputChange}
                            placeholder="user@school"
                            autoComplete="username"
                            disabled={isLoading}
                            className="pl-10"
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="password"
                          className="block text-xs font-semibold uppercase tracking-wider text-fg-secondary"
                        >
                          Password
                        </label>
                        <div className="relative">
                          <Lock
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <Input
                            type={showPassword ? 'text' : 'password'}
                            id="password"
                            name="password"
                            value={formData.password}
                            onChange={handleInputChange}
                            placeholder="Enter password"
                            autoComplete="current-password"
                            disabled={isLoading}
                            className="pl-10 pr-11"
                            required
                          />
                          <button
                            type="button"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            onClick={() => setShowPassword((prev) => !prev)}
                            className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[var(--radius-sm)] text-fg-muted transition-colors hover:bg-surface-raised hover:text-fg-primary focus-visible:outline-2 focus-visible:outline-accent"
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                            ) : (
                              <Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>

                      <Button
                        type="submit"
                        size="lg"
                        className="mt-2 w-full"
                        loading={isLoading}
                      >
                        <LogIn className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        {isLoading ? 'Signing in…' : 'Sign In'}
                      </Button>
                    </form>
                  </motion.div>
                )}
              </AnimatePresence>
            </CardContent>
          </Card>
        </motion.div>

        {/* Right: Calm Editorial Welcome */}
        <motion.div
          variants={fadeSlideUp}
          initial="initial"
          animate="animate"
          className="hidden flex-col justify-center space-y-5 lg:flex"
        >
          <span className="inline-flex w-fit items-center rounded-full border border-[var(--accent-primary-border)] bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
            Genesis OS · Academic &amp; Financial Platform
          </span>
          <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-fg-primary xl:text-5xl">
            Welcome to <span className="text-accent">{brandName}</span>.
          </h1>
          <p className="max-w-md text-base leading-relaxed text-fg-muted">
            {schoolId
              ? 'Sign in to access academics, attendance, report cards, and financial records for your institution.'
              : 'Access your institutional dashboard for dynamic insights and seamless school workflows.'}
          </p>
        </motion.div>
      </div>

      {/* Footer */}
      <footer className="border-t border-border-subtle px-6 py-4 text-xs text-fg-muted">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 sm:flex-row">
          <span>
            &copy; {new Date().getFullYear()} {brandName}. All rights reserved.
          </span>
          <div className="flex items-center gap-4">
            <a
              href={PATHS.AMBASSADOR.APPLY}
              className="font-medium text-fg-secondary underline-offset-4 hover:text-accent hover:underline"
            >
              Ambassador Program
            </a>
            <span>Powered by {brandName}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
