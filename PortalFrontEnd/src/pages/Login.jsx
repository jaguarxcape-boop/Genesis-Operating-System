import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import './Login.css'

/**
 * Login Page
 * Handles user authentication with email and password
 * Redirects to dashboard based on user role after successful login
 */
export default function Login() {
  const navigate = useNavigate()
  const { login, isLoading, error, clearError } = useAuth()

  const [formData, setFormData] = useState({
    username: 'ntembrain',
    password: 'secure09890',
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

  const handleRoleToggle = () => {
    setFormData((prev) => ({
      ...prev,
      role: prev.role === 'STUDENT' ? 'TEACHER' : 'STUDENT',
    }))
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

    // Attempt login
    const result = await login(formData.username, formData.password, formData.role)

    if (result.success) {
      // Login successful - redirect to dashboard
      navigate('/dashboard')
    } else {
      setLocalError(result.error || 'Login failed')
    }
  }

  const displayError = localError || error

  return (
    <div className="login-page">
      <div className="login-container">
        <div className="login-header">
          <h1>St. Francis Portal</h1>
          <p>Student & Teacher Management System</p>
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
                onClick={handleRoleToggle}
                disabled={isLoading}
              >
                Student
              </button>
              <button
                type="button"
                className={`role-button ${formData.role === 'TEACHER' ? 'active' : ''}`}
                onClick={handleRoleToggle}
                disabled={isLoading}
              >
                Teacher
              </button>
            </div>
            <p className="role-display">Selected: <strong>{formData.role === 'STUDENT' ? 'Student Portal' : 'Teacher Portal'}</strong></p>
          </div>

          <button
            type="submit"
            className="login-button"
            disabled={isLoading}
          >
            {isLoading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="login-footer">
          © 2026 St. Francis School. All rights reserved.
        </p>
      </div>
    </div>
  )
}
