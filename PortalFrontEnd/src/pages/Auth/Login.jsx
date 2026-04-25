import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Crown } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { useTitle } from '../../hooks/useTitle'
import useTenantStore from '../../store/tenantStore'
import { PATHS } from '../../routes/paths'
import './Login.css'
import { getInstitutionalUrl } from '../../api/config'

/**
 * Login Page
 * Handles user authentication with email and password
 * Redirects to dashboard based on user role after successful login
 */
export default function Login() {
  useTitle('Portal Login')
  const navigate = useNavigate()
  const { login, isLoading, error, clearError } = useAuth()
  const schoolName = useTenantStore(state => state.schoolName)
  const schoolId = useTenantStore(state => state.schoolId)
  const logoUrl = useTenantStore(state => state.logoUrl)

  const [formData, setFormData] = useState({
    username: '',
    password: '',
    role: 'STUDENT', // Default to student
  })
  const [localError, setLocalError] = useState(null)

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }))
    // Clear error when user starts typing
    setLocalError(null)
    clearError()
  }

  const handleRoleChange = (role) => {
    setFormData((prev) => ({
      ...prev,
      role: role,
    }))
    setLocalError(null)
    clearError()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    // Validation
    if (!formData.username.trim()) {
      setLocalError('Please enter your email or username')
      return
    }
    if (!formData.password) {
      setLocalError('Please enter your password')
      return
    }

    // Smart Institutional Redirection Check
    if (formData.username.includes('@')) {
      const targetSubdomain = formData.username.split('@').pop()
      const currentSubdomain = useTenantStore.getState().subdomain
      
      // ONLY redirect if we are currently on a school subdomain and it mismatches the handle.
      // If we are on the root domain (currentSubdomain is null), we allow handle-based login.
      if (currentSubdomain && targetSubdomain !== currentSubdomain) {
        setLocalError(`Institutional Mismatch: Redirecting you to ${targetSubdomain.replace(/-/g, ' ').toUpperCase()} portal...`)
        setTimeout(() => {
          window.location.href = getInstitutionalUrl(targetSubdomain, '/login')
        }, 2000)
        return
      }
    }

    // Attempt login
    const result = await login(formData.username, formData.password, formData.role)

    if (result.success) {
      // Login successful - redirect to dashboard natively
      navigate(PATHS.COMMON.DASHBOARD)
    } else {
      setLocalError(result.error || 'Login failed')
    }
  }

  const displayError = localError || error

  return (
    <div className="login-page">
      <div className="login-container">
        <div className="login-header">
          {logoUrl && (
            <div className="school-logo-container">
              <img src={logoUrl} alt={`${schoolName} Logo`} className="school-branded-logo" />
            </div>
          )}
          <h1>{schoolId ? `Welcome back to ${schoolName}` : schoolName}</h1>
          <p>Institutional Access Portal</p>
        </div>

        <div className="genesis-standard-seal">
          <Crown size={12} /> Genesis Standard
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <h2>Sign In</h2>

          {displayError && (
            <div className="error-message">
              <span className="error-icon">⚠️</span>
              {displayError}
            </div>
          )}

          <div className="form-group">
            <label htmlFor="username">Email or Username</label>
            <input
              type="text"
              id="username"
              name="username"
              value={formData.username}
              onChange={handleInputChange}
              placeholder="Enter your email or username"
              disabled={isLoading}
         
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              type="password"
              id="password"
              name="password"
              value={formData.password}
              onChange={handleInputChange}
              placeholder="Enter your password"
              disabled={isLoading}
       

              required
            />
          </div>

          <div className="form-group role-toggle-group">
            <label>Login As:</label>
            <div className="role-toggle">
              <button
                type="button"
                className={`role-button ${formData.role === 'STUDENT' ? 'active' : ''}`}
                onClick={() => handleRoleChange('STUDENT')}
                disabled={isLoading}
              >
                Student
              </button>
              <button
                type="button"
                className={`role-button ${formData.role === 'TEACHER' ? 'active' : ''}`}
                onClick={() => handleRoleChange('TEACHER')}
                disabled={isLoading}
              >
                Teacher
              </button>
              <button
                type="button"
                className={`role-button ${formData.role === 'ADMIN' ? 'active' : ''}`}
                onClick={() => handleRoleChange('ADMIN')}
                disabled={isLoading}
              >
                Admin
              </button>
            </div>
            <p className="role-display">
              Selected: <strong>{
                formData.role === 'STUDENT' ? 'Student Portal' : 
                formData.role === 'TEACHER' ? 'Teacher Portal' : 
                'Headmaster Portal'
              }</strong>
            </p>
          </div>

          <button
            type="submit"
            className="login-button"
            disabled={isLoading}
          >
            {isLoading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

      </div>
    </div>
  )
}
