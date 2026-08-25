import React, { useState } from 'react'
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { Crown, AlertCircle, Eye, EyeOff, User, Lock, LogIn, ShieldCheck, Landmark, Activity, UsersRound } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { useTitle } from '../../hooks/useTitle'
import useTenantStore from '../../store/tenantStore'
import { PATHS } from '../../routes/paths'
import './Login.css'
import { getInstitutionalUrl } from '../../api/config'
import { usePremiumNotification } from '../../context/PremiumNotificationProvider'
import { sanitizeNextPath } from '../../utils/authRedirect'
import OtpInput from '../../components/Common/OtpInput'

/**
 * Login Page
 * Handles user authentication with email and password
 * Redirects to dashboard based on user role after successful login
 */
export default function Login() {
  useTitle('Portal Login')
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { notify } = usePremiumNotification()
  const { login, verifyOtp, isLoading, error, clearError } = useAuth()
  const schoolName = useTenantStore(state => state.schoolName)
  const schoolId = useTenantStore(state => state.schoolId)
  const logoUrl = useTenantStore(state => state.logoUrl)

  const [formData, setFormData] = useState({
    username: '',
    password: '',
  })
  const [localError, setLocalError] = useState(null)
  const [localSuccess, setLocalSuccess] = useState(null)
  const [showPassword, setShowPassword] = useState(false)
  const [deliveryChannel, setDeliveryChannel] = useState('SMS')
  
  // OTP States
  const [showOtp, setShowOtp] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [phoneHint, setPhoneHint] = useState('')
  const [usernameHandle, setUsernameHandle] = useState('')

  /**
   * Resolve where to send the user after successful authentication.
   * Priority:
   *   1. location.state.from (router state set by ProtectedRoute)
   *   2. the ?next= query parameter
   *   3. null -> fall through to the existing dashboard/workspace resolver
   * The candidate is sanitized to block open-redirects / external URLs.
   */
  const getPostLoginPath = () => {
    const fromState = location.state?.from
    if (typeof fromState === 'string' && fromState) {
      const safe = sanitizeNextPath(fromState)
      if (safe) return safe
    }
    return sanitizeNextPath(searchParams.get('next'))
  }

  React.useEffect(() => {
    if (searchParams.get('expired')) {
      notify('Your session has expired. Please login again to continue.', 'warning');
    }
  }, []);

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }))
    // Clear error when user starts typing
    setLocalError(null)
    setLocalSuccess(null)
    clearError()
  }
  
  const handleOtpChange = (e) => {
    setOtpCode(e.target.value)
    setLocalError(null)
    setLocalSuccess(null)
    clearError()
  }

  const navigateAfterLogin = () => {
      const pendingPath = getPostLoginPath()
      if (pendingPath) {
        navigate(pendingPath, { replace: true })
      } else {
        navigate(PATHS.COMMON.DASHBOARD, { replace: true })
      }
  }

  const handleOtpSubmit = async (e) => {
    e.preventDefault()
    if (!otpCode.trim() || otpCode.length !== 4) {
      setLocalError('Please enter the 4-digit code')
      return
    }
    const result = await verifyOtp(usernameHandle, otpCode)
    if (result.success) {
      navigateAfterLogin()
    } else {
      const errMsg = typeof result.error === 'string'
        ? result.error
        : result.error?.detail || 'Invalid OTP code.'
      setLocalError(errMsg)
      notify(errMsg, 'error')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    // Validation
    if (!formData.username.trim()) {
      const msg = 'Please enter your email or username'
      setLocalError(msg)
      notify(msg, 'error')
      return
    }
    if (!formData.password) {
      const msg = 'Please enter your password'
      setLocalError(msg)
      notify(msg, 'error')
      return
    }

    // Smart Institutional Redirection Check
    // We differentiate an email address from a tenant handle (e.g. kofi@achimoto) by checking for a dot in the domain.
    if (formData.username.includes('@')) {
      const targetSubdomain = formData.username.split('@').pop()
      const currentSubdomain = useTenantStore.getState().subdomain

      // If it contains a dot, it's a standard email address, not a tenant subdomain.
      if (!targetSubdomain.includes('.') && currentSubdomain && targetSubdomain !== currentSubdomain) {
        const msg = `Institutional Mismatch: Redirecting you to ${targetSubdomain.replace(/-/g, ' ').toUpperCase()} portal...`
        setLocalError(msg)
        notify(msg, 'warning')

        // Preserve the intended destination across the cross-subdomain handoff
        const pendingPath = getPostLoginPath()
        const targetPath = pendingPath
          ? `/login?next=${encodeURIComponent(pendingPath)}`
          : '/login'
        setTimeout(() => {
          window.location.href = getInstitutionalUrl(targetSubdomain, targetPath)
        }, 2000)
        return
      }
    }

    // Attempt login
    const result = await login(formData.username, formData.password, undefined, deliveryChannel)

    if (result.success) {
      navigateAfterLogin()
    } else if (result.requiresOtp || (Array.isArray(result.requires_otp) && result.requires_otp[0] === 'True')) {
      setShowOtp(true)
      const usernameH = Array.isArray(result.username_handle) ? result.username_handle[0] : result.username_handle
      const hint = Array.isArray(result.phone_hint) ? result.phone_hint[0] : result.phone_hint
      const detailMsg = Array.isArray(result.detail) ? result.detail[0] : result.detail
      
      setUsernameHandle(usernameH)
      setPhoneHint(hint)
      
      const msg = detailMsg || 'OTP sent to your phone'
      setLocalError(null)
      setLocalSuccess(msg)
      notify(msg, 'info')
    } else {
      let errMsg = 'Invalid credentials. Please check your username and password.'
      if (typeof result.error === 'string') {
        errMsg = result.error
      } else if (result.error) {
        if (Array.isArray(result.error.detail)) errMsg = result.error.detail[0]
        else if (result.error.detail) errMsg = result.error.detail
        else if (Array.isArray(result.error.message)) errMsg = result.error.message[0]
        else if (result.error.message) errMsg = result.error.message
        else if (Array.isArray(result.error)) errMsg = result.error[0]
      }
      setLocalError(errMsg)
      notify(errMsg, 'error')
    }
  }

  const displayError = localError || error

  return (
    <div className="login-page-premium">
      {/* Background Watermark Layer */}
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
              
              <h2 className="login-title">Sign In</h2>
              <p className="login-subtitle">Welcome back! Please sign in to your account.</p>
            </div>

            {showOtp ? (
              <form className="login-form" onSubmit={handleOtpSubmit}>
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
                
                {localSuccess && (
                  <div className="success-message">
                    <ShieldCheck size={16} style={{ flexShrink: 0 }} />
                    <span>{localSuccess}</span>
                  </div>
                )}
                
                <div className="form-group premium-input-group">
                  <label>4-Digit Verification Code</label>
                  <p className="helper-text" style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                    Enter the code sent to {phoneHint}.
                  </p>
                  <OtpInput
                    length={4}
                    value={otpCode}
                    onChange={setOtpCode}
                    disabled={isLoading}
                  />
                </div>

                <button
                  type="submit"
                  className="login-button premium-btn"
                  disabled={isLoading}
                >
                  <LogIn size={18} className="btn-icon" />
                  {isLoading ? 'Verifying...' : 'Verify & Sign In'}
                </button>
                
                
              </form>
            ) : (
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
                
                {/* 
                <div className="form-group premium-input-group">
                  <label>2FA Delivery Method (If Required)</label>
                  <div className="delivery-channel-selector">
                    <label className={`channel-option ${deliveryChannel === 'SMS' ? 'active' : ''}`}>
                      <input 
                        type="radio" 
                        name="deliveryChannel" 
                        value="SMS" 
                        checked={deliveryChannel === 'SMS'} 
                        onChange={() => setDeliveryChannel('SMS')}
                      />
                      SMS
                    </label>
                    <label className={`channel-option ${deliveryChannel === 'WHATSAPP' ? 'active' : ''}`}>
                      <input 
                        type="radio" 
                        name="deliveryChannel" 
                        value="WHATSAPP" 
                        checked={deliveryChannel === 'WHATSAPP'} 
                        onChange={() => setDeliveryChannel('WHATSAPP')}
                      />
                      WhatsApp
                    </label>
                  </div>
                </div>
                */}

                <div className="login-actions">
                  <button
                    type="submit"
                    className="login-button premium-btn"
                    disabled={isLoading}
                  >
                    <LogIn size={18} className="btn-icon" />
                    {isLoading ? 'Signing in...' : 'Sign In'}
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
              {!schoolId && 'Access your institutional dashboard for dynamic insights and seamless workflows.' }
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
