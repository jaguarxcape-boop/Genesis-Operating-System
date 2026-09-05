import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useAuthStore } from '../../store/authStore'
import { buildLoginRedirectUrl } from '../../utils/authRedirect'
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
export default function ProtectedRoute({ children, requiredRole = null, requiredPermission = null, requiredAnyPermission = null, allowStaffWithPerms = false }) {
  const { isAuthenticated, user, isLoading } = useAuth()
  const hasPermission = useAuthStore(state => state.hasPermission)
  const location = useLocation()

  // Still loading auth state from sessionStorage
  if (isLoading) {
    return (
      <div className="loading-container">
        <div className="spinner"></div>
        <p>Loading...</p>
      </div>
    )
  }

  // Not authenticated - redirect to login, remembering the originally
  // requested page (pathname + search + hash) via Django-style ?next=
  // and router state so we can restore it after successful authentication.
  if (!isAuthenticated) {
    const currentUrl = location.pathname + location.search + location.hash
    const loginUrl = buildLoginRedirectUrl(currentUrl)
    return (
      <Navigate
        to={loginUrl}
        replace
        state={{ from: currentUrl }}
      />
    )
  }

  // Authenticated but role check required
  let hasRole = requiredRole
    ? Array.isArray(requiredRole)
      ? requiredRole.includes(user.role)
      : user.role === requiredRole
    : true

  // Allow STAFF to bypass ADMIN protection if they have custom permissions
  if (!hasRole && allowStaffWithPerms && user.role === 'STAFF') {
    const permissions = user?.permissions || []
    if (permissions.length > 0) {
      hasRole = true
    }
  }

  if (requiredRole && !hasRole) {
    return (
      <div className="access-denied-container">
        <h1>Access Denied</h1>
        <p>You do not have permission to access this page.</p>
        <p>Required role: {Array.isArray(requiredRole) ? requiredRole.join(', ') : requiredRole}</p>
        <p>Your role: {user.role}</p>
      </div>
    )
  }

  // Permission check (supports string permission or Array OR condition)
  if (requiredPermission) {
    const permissions = user?.permissions || []
    const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser

    let isGranted = isSuperOrAdmin
    if (!isGranted) {
      if (Array.isArray(requiredPermission)) {
        isGranted = requiredPermission.some(perm => permissions.includes(perm) || hasPermission(perm))
      } else {
        isGranted = permissions.includes(requiredPermission) || hasPermission(requiredPermission)
      }
    }

    if (!isGranted) {
      return (
        <div className="access-denied-container">
          <h1>Access Denied</h1>
          <p>You do not have the specific clearance required to access this operational module.</p>
        </div>
      )
    }
  }

  if (requiredAnyPermission) {
    const permissions = user?.permissions || []
    const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser
    const isGranted = isSuperOrAdmin || requiredAnyPermission.some((perm) => permissions.includes(perm) || hasPermission(perm))
    if (!isGranted) {
      return (
        <div className="access-denied-container">
          <h1>Access Denied</h1>
          <p>You do not have a delegated capability for this area.</p>
        </div>
      )
    }
  }

  // All checks passed - render children
  return children
}

