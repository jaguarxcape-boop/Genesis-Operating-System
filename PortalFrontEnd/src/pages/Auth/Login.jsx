import React, { useState, useEffect, useRef } from 'react'
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { Crown, AlertCircle, Eye, EyeOff, User, Lock, LogIn, ShieldCheck, RefreshCcw, ArrowLeft } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { useTitle } from '../../hooks/useTitle'
import useTenantStore from '../../store/tenantStore'
import { PATHS } from '../../routes/paths'
import './Login.css'
import { getInstitutionalUrl } from '../../api/config'
import { usePremiumNotification } from '../../context/PremiumNotificationProvider'
import { sanitizeNextPath } from '../../utils/authRedirect'
import OtpInput from '../../components/Common/OtpInput'

// OTP is valid for 5 minutes server-side; resend cooldown is 60 seconds.
const OTP_EXPIRY_SECONDS  = 5 * 60   // 5:00 countdown
const RESEND_COOLDOWN_SEC = 60        // must wait 60s before resending

/**
 * Login Page
 * Handles user authentication with email and password, then SMS OTP verification.
 */
export default function Login() {
  useTitle('Portal Login')
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { notify } = usePremiumNotification()
  const { login, verifyOtp, resendOtp, isLoading, error, clearError } = useAuth()
  const schoolName = useTenantStore(state => state.schoolName)
  const schoolId   = useTenantStore(state => state.schoolId)
  const logoUrl    = useTenantStore(state => state.logoUrl)

  const [formData, setFormData] = useState({ username: '', password: '' })
  const [localError, setLocalError]     = useState(null)
  const [localSuccess, setLocalSuccess] = useState(null)
  const [showPassword, setShowPassword] = useState(false)

  // OTP states
  const [showOtp, setShowOtp]               = useState(false)
  const [otpCode, setOtpCode]               = useState('')
  const [phoneHint, setPhoneHint]           = useState('')
  const [usernameHandle, setUsernameHandle] = useState('')

  // Countdown timer: tracks seconds remaining in the OTP validity window
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(OTP_EXPIRY_SECONDS)
  // Resend cooldown: user must wait 60s before resending
  const [resendCooldown, setResendCooldown] = useState(0)
  const [isResending, setIsResending]       = useState(false)

  const otpTimerRef    = useRef(null)
  const resendTimerRef = useRef(null)

  // ── Helpers ────────────────────────────────────────────────────────────────

  const getPostLoginPath = () => {
    const fromState = location.state?.from
    if (typeof fromState === 'string' && fromState) {
      const safe = sanitizeNextPath(fromState)
      if (safe) return safe
    }
    return sanitizeNextPath(searchParams.get('next'))
  }

  const navigateAfterLogin = () => {
    const pendingPath = getPostLoginPath()
    if (pendingPath) navigate(pendingPath, { replace: true })
    else             navigate(PATHS.COMMON.DASHBOARD, { replace: true })
  }

  const formatCountdown = (secs) => {
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${m}:${String(s).padStart(2, '0')}`
  }

  // ── Timer management ───────────────────────────────────────────────────────

  const startOtpCountdown = () => {
    if (otpTimerRef.current) clearInterval(otpTimerRef.current)
    setOtpSecondsLeft(OTP_EXPIRY_SECONDS)
    otpTimerRef.current = setInterval(() => {
      setOtpSecondsLeft(prev => {
        if (prev <= 1) {
          clearInterval(otpTimerRef.current)
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }

  const startResendCooldown = () => {
    if (resendTimerRef.current) clearInterval(resendTimerRef.current)
    setResendCooldown(RESEND_COOLDOWN_SEC)
    resendTimerRef.current = setInterval(() => {
      setResendCooldown(prev => {
        if (prev <= 1) {
          clearInterval(resendTimerRef.current)
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (otpTimerRef.current)    clearInterval(otpTimerRef.current)
      if (resendTimerRef.current) clearInterval(resendTimerRef.current)
    }
  }, [])

  // ── Effects ────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (searchParams.get('expired')) {
      notify('Your session has expired. Please login again to continue.', 'warning')
    }
  }, [])

  // ── Handlers ───────────────────────────────────────────────────────────────

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
    setLocalError(null)
    setLocalSuccess(null)
    clearError()
  }

  const goBackToLogin = () => {
    // Clear OTP state and return to credential form
    setShowOtp(false)
    setOtpCode('')
    setLocalError(null)
    setLocalSuccess(null)
    clearError()
    if (otpTimerRef.current)    clearInterval(otpTimerRef.current)
    if (resendTimerRef.current) clearInterval(resendTimerRef.current)
  }

  const enterOtpMode = (result) => {
    setShowOtp(true)
    const usernameH = Array.isArray(result.username_handle) ? result.username_handle[0] : result.username_handle
    const hint      = Array.isArray(result.phone_hint)      ? result.phone_hint[0]      : result.phone_hint
    const detailMsg = Array.isArray(result.detail)          ? result.detail[0]          : result.detail
    setUsernameHandle(usernameH)
    setPhoneHint(hint)
    setLocalError(null)
    setLocalSuccess(detailMsg || 'OTP sent to your phone via SMS.')
    startOtpCountdown()
    startResendCooldown()
    // Auto-dismiss the success banner after 4 seconds
    setTimeout(() => setLocalSuccess(null), 4000)
  }

  const handleOtpComplete = (value) => {
    // Triggered automatically when all 4 digits are filled
    if (value.length === 4 && !isLoading) {
      handleOtpSubmit(null, value)
    }
  }

  const handleOtpSubmit = async (e, autoValue) => {
    if (e) e.preventDefault()
    const code = autoValue || otpCode
    if (!code.trim() || code.length !== 4) {
      setLocalError('Please enter the complete 4-digit code.')
      return
    }
    const result = await verifyOtp(usernameHandle, code)
    if (result.success) {
      navigateAfterLogin()
    } else {
      const errMsg = typeof result.error === 'string'
        ? result.error
        : result.error?.detail || 'Invalid or expired OTP code.'
      // Only use the inline banner — no toast toast to avoid duplication
      setLocalError(errMsg)
      setLocalSuccess(null)
    }
  }

  const handleResend = async () => {
    if (resendCooldown > 0 || isResending) return
    setIsResending(true)
    setLocalError(null)
    setLocalSuccess(null)
    setOtpCode('')
    try {
      const result = await resendOtp(formData.username, formData.password)
      if (result.success) {
        setLocalSuccess('A new code has been sent to your phone.')
        startOtpCountdown()
        startResendCooldown()
        setTimeout(() => setLocalSuccess(null), 4000)
      } else {
        setLocalError(result.error || 'Failed to resend the code. Please try again.')
      }
    } finally {
      setIsResending(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!formData.username.trim()) {
      const msg = 'Please enter your email or username'
      setLocalError(msg)
      return
    }
    if (!formData.password) {
      const msg = 'Please enter your password'
      setLocalError(msg)
      return
    }

    // Smart Institutional Redirection Check
    if (formData.username.includes('@')) {
      const targetSubdomain = formData.username.split('@').pop()
      const currentSubdomain = useTenantStore.getState().subdomain

      if (!targetSubdomain.includes('.') && currentSubdomain && targetSubdomain !== currentSubdomain) {
        const msg = `Redirecting to ${targetSubdomain.replace(/-/g, ' ').toUpperCase()} portal…`
        setLocalError(msg)
        notify(msg, 'warning')
        const pendingPath = getPostLoginPath()
        const targetPath  = pendingPath ? `/login?next=${encodeURIComponent(pendingPath)}` : '/login'
        setTimeout(() => {
          window.location.href = getInstitutionalUrl(targetSubdomain, targetPath)
        }, 2000)
        return
      }
    }

    const result = await login(formData.username, formData.password, undefined, 'SMS')

    if (result.success) {
      navigateAfterLogin()
    } else if (result.requiresOtp || (Array.isArray(result.requires_otp) && result.requires_otp[0] === 'True')) {
      enterOtpMode(result)
    } else {
      let errMsg = 'Invalid credentials. Please check your username and password.'
      if (typeof result.error === 'string') {
        errMsg = result.error
      } else if (result.error) {
        if (Array.isArray(result.error.detail))  errMsg = result.error.detail[0]
        else if (result.error.detail)             errMsg = result.error.detail
        else if (Array.isArray(result.error.message)) errMsg = result.error.message[0]
        else if (result.error.message)            errMsg = result.error.message
        else if (Array.isArray(result.error))     errMsg = result.error[0]
      }
      setLocalError(errMsg)
    }
  }

  const displayError = localError || error

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="login-page-premium">
      {logoUrl && (
        <div className="login-watermark-layer ambient-float">
          <img src={logoUrl} alt="" className="watermark-logo" />
        </div>
      )}

      <div className="login-split-layout">

        {/* Left Side: Login Form */}
        <div className="login-form-side">
          <div className="login-container-premium animate-on-load-left">
            <div className="login-header">
              <h2 className="login-title">{showOtp ? 'Verify Your Identity' : 'Sign In'}</h2>
              <p className="login-subtitle">
                {showOtp
                  ? `Enter the 4-digit code sent to ${phoneHint || 'your registered number'}.`
                  : 'Welcome back! Please sign in to your account.'}
              </p>
            </div>

            {/* ── OTP Form ── */}
            {showOtp ? (
              <form className="login-form" onSubmit={handleOtpSubmit}>

                {/* Inline error banner */}
                {displayError && (
                  <div className="error-message">
                    <AlertCircle size={16} style={{ flexShrink: 0 }} />
                    <span>
                      {typeof displayError === 'string' ? displayError : (
                        displayError?.detail || displayError?.message || 'Verification failed'
                      )}
                    </span>
                  </div>
                )}

                {/* Inline success banner */}
                {localSuccess && (
                  <div className="success-message">
                    <ShieldCheck size={16} style={{ flexShrink: 0 }} />
                    <span>{localSuccess}</span>
                  </div>
                )}

                <div className="form-group premium-input-group">
                  <OtpInput
                    length={4}
                    value={otpCode}
                    onChange={setOtpCode}
                    onComplete={handleOtpComplete}
                    disabled={isLoading}
                    autoFocus={true}
                  />
                </div>

                {/* OTP validity countdown */}
                <div className="otp-meta-row">
                  {otpSecondsLeft > 0 ? (
                    <span className={`otp-expiry-hint ${otpSecondsLeft < 60 ? 'expiring-soon' : ''}`}>
                      Code expires in{' '}
                      <strong>{formatCountdown(otpSecondsLeft)}</strong>
                    </span>
                  ) : (
                    <span className="otp-expiry-hint expired">
                      Code has expired — please resend.
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  className="login-button premium-btn"
                  disabled={isLoading || otpCode.length < 4}
                >
                  <LogIn size={18} className="btn-icon" />
                  {isLoading ? 'Verifying…' : 'Verify & Sign In'}
                </button>

                {/* Resend + Back row */}
                <div className="otp-footer-row">
                  <button
                    type="button"
                    className="otp-resend-btn"
                    onClick={handleResend}
                    disabled={resendCooldown > 0 || isResending || isLoading}
                  >
                    <RefreshCcw size={14} className={isResending ? 'spin' : ''} />
                    {isResending
                      ? 'Sending…'
                      : resendCooldown > 0
                        ? `Resend in ${resendCooldown}s`
                        : 'Resend Code'}
                  </button>

                  <button
                    type="button"
                    className="otp-back-btn"
                    onClick={goBackToLogin}
                    disabled={isLoading}
                  >
                    <ArrowLeft size={14} /> Back to Sign In
                  </button>
                </div>
              </form>
            ) : (
              /* ── Credentials Form ── */
              <form className="login-form" onSubmit={handleSubmit}>
                {displayError && (
                  <div className="error-message">
                    <AlertCircle size={16} style={{ flexShrink: 0 }} />
                    <span>
                      {typeof displayError === 'string' ? displayError : (
                        displayError?.detail || displayError?.message || 'Login failed'
                      )}
                    </span>
                  </div>
                )}

                <div className="form-group premium-input-group">
                  <label htmlFor="username">Email or Username</label>
                  <div className="input-with-icon">
                    <User size={18} className="input-icon" />
                    <input
                      type="text"
                      id="username"
                      name="username"
                      value={formData.username}
                      onChange={handleInputChange}
                      placeholder="Enter email or username"
                      disabled={isLoading}
                      required
                    />
                  </div>
                </div>

                <div className="form-group premium-input-group">
                  <label htmlFor="password">Password</label>
                  <div className="input-with-icon">
                    <Lock size={18} className="input-icon" />
                    <input
                      type={showPassword ? "text" : "password"}
                      id="password"
                      name="password"
                      value={formData.password}
                      onChange={handleInputChange}
                      placeholder="Enter password"
                      disabled={isLoading}
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div className="login-actions">
                  <button
                    type="submit"
                    className="login-button premium-btn"
                    disabled={isLoading}
                  >
                    <LogIn size={18} className="btn-icon" />
                    {isLoading ? 'Signing in…' : 'Sign In'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Right Side: Hero Content */}
        <div className="login-hero-side">
          <div className="hero-content animate-on-load-right">
            <h1 className="hero-title">
              Welcome to <br/>
              <span className="text-highlight">{schoolId ? schoolName : 'Genesis OS'}</span>.
            </h1>
            <p className="hero-subtitle">
              {!schoolId && 'Access your institutional dashboard for dynamic insights and seamless workflows.'}
            </p>
          </div>
        </div>

      </div>

      <div className="login-footer-bar">
        <div className="footer-left">
          &copy; {new Date().getFullYear()} {schoolId ? schoolName : 'Genesis OS'}. All rights reserved.
        </div>
        <div className="footer-right">
          <a href={PATHS.AMBASSADOR.APPLY} className="footer-link" style={{ marginRight: '1.5rem', textDecoration: 'underline', color: 'inherit', fontWeight: '500' }}>
            Ambassador Program
          </a>
          Powered by {schoolId ? schoolName : 'Genesis OS'}
        </div>
      </div>
    </div>
  )
}
