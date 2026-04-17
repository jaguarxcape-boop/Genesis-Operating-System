import React from 'react'
import { useAuth } from '../hooks/useAuth'
import StudentDashboard from './StudentDashboard'
import TeacherDashboard from './TeacherDashboard'

/**
 * Unified Dashboard Component
 * Routes to role-specific dashboard based on authenticated user's role
 * Always accessible at /dashboard regardless of role
 */
export default function Dashboard() {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="loading-container">
        <div className="spinner"></div>
        <p>Loading dashboard...</p>
      </div>
    )
  }

  if (!user) {
    return <div className="error">Error: User data not found</div>
  }

  // Route to role-specific dashboard
  if (user.role === 'TEACHER') {
    return <TeacherDashboard />
  }

  if (user.role === 'STUDENT') {
    return <StudentDashboard />
  }

  if (user.role === 'ADMIN') {
    return <div className="info">Admin dashboard coming soon</div>
  }

  return <div className="error">Unknown user role: {user.role}</div>
}
