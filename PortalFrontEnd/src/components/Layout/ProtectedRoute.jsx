import React from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import './ProtectedRoute.css'

/**
 * ProtectedRoute Component
 * Wraps page routes to enforce authentication and role-based access
 *
 * Usage:
 *   <ProtectedRoute requiredRole="STUDENT">
 *     <StudentDashboard />
 *   </ProtectedRoute>
 */
export default function ProtectedRoute({ children, requiredRole = null }) {
  const { isAuthenticated, user, isLoading } = useAuth()

  // Still loading auth state from sessionStorage
  if (isLoading) {
    return (
      <div className="loading-container">
        <div className="spinner"></div>
        <p>Loading...</p>
      </div>
    )
  }

  // Not authenticated - redirect to login
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  // Authenticated but role check required
  if (requiredRole && user && user.role !== requiredRole) {
    return (
      <div className="access-denied-container">
        <h1>Access Denied</h1>
        <p>You do not have permission to access this page.</p>
        <p>Required role: {requiredRole}</p>
        <p>Your role: {user.role}</p>
      </div>
    )
  }

  // All checks passed - render children
  return children
}

