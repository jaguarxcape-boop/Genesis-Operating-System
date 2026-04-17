import React, { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './store/authStore'
import { useThemeStore } from './store/themeStore'
import ProtectedRoute from './components/Layout/ProtectedRoute'
import Layout from './components/Layout/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import './App.css'

import StudentSubjects from './pages/StudentSubjects'
import StudentGrades from './pages/StudentGrades'
import StudentResults from './pages/StudentResults'
import StudentAttendance from './pages/StudentAttendance'
import StudentRemarks from './pages/StudentRemarks'
import StudentProfile from './pages/StudentProfile'
import StudentReportCard from './pages/StudentReportCard'
import TeacherAssignments from './pages/TeacherAssignments'
import TeacherGradeEntry from './pages/TeacherGradeEntry'
import AttendanceRegister from './pages/AttendanceRegister'
import TeacherRemarks from './pages/TeacherRemarks'
import TeacherProfile from './pages/TeacherProfile'
import TeacherAuditLog from './pages/TeacherAuditLog'
import TeacherClassOverview from './pages/TeacherClassOverview'
import TeacherAssignmentAnalytics from './pages/TeacherAssignmentAnalytics'
import AdminGradingSettings from './pages/AdminGradingSettings'

/**
 * Main App Component
 * Sets up routing and initializes auth state on load
 */
function App() {
  const { theme } = useThemeStore()

  // Apply theme to document element
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  // Initialize auth on app load (restore tokens from localStorage)
  useEffect(() => {
    // Use getState() to avoid creating unnecessary subscriptions
    useAuthStore.getState().bootstrapAuth()
  }, [])

  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route path="/login" element={<Login />} />

        {/* Unified Dashboard - serves role-based content (STUDENT, TEACHER, ADMIN) */}
        <Route 
          path="/dashboard" 
          element={
            <ProtectedRoute>
              <Layout>
                <Dashboard />
              </Layout>
            </ProtectedRoute>
          } 
        />

        {/* Student Feature Routes */}
        <Route
          path="/student/subjects"
          element={
            <ProtectedRoute>
              <Layout>
                <StudentSubjects />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/grades"
          element={
            <ProtectedRoute>
              <Layout>
                <StudentGrades />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/results"
          element={
            <ProtectedRoute>
              <Layout>
                <StudentResults />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/attendance"
          element={
            <ProtectedRoute>
              <Layout>
                <StudentAttendance />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/remarks"
          element={
            <ProtectedRoute>
              <Layout>
                <StudentRemarks />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/profile"
          element={
            <ProtectedRoute>
              <Layout>
                <StudentProfile />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/report-card/active"
          element={
            <ProtectedRoute>
              <Layout>
                <StudentReportCard />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/report-card/:termId"
          element={
            <ProtectedRoute>
              <Layout>
                <StudentReportCard />
              </Layout>
            </ProtectedRoute>
          }
        />

        {/* Teacher Feature Routes */}
        <Route
          path="/teacher/assignments"
          element={
            <ProtectedRoute>
              <Layout>
                <TeacherAssignments />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/grades/:assignmentId"
          element={
            <ProtectedRoute>
              <Layout>
                <TeacherGradeEntry />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/attendance/:formId"
          element={
            <ProtectedRoute>
              <Layout>
                <AttendanceRegister />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/remarks/:formId?"
          element={
            <ProtectedRoute>
              <Layout>
                <TeacherRemarks />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/class-overview/:faId"
          element={
            <ProtectedRoute>
              <Layout>
                <TeacherClassOverview />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/analytics/:assignmentId"
          element={
            <ProtectedRoute>
              <Layout>
                <TeacherAssignmentAnalytics />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/profile"
          element={
            <ProtectedRoute>
              <Layout>
                <TeacherProfile />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/audit-log"
          element={
            <ProtectedRoute>
              <Layout>
                <TeacherAuditLog />
              </Layout>
            </ProtectedRoute>
          }
        />

        {/* Admin Settings Routes */}
        <Route
          path="/admin/grading-settings"
          element={
            <ProtectedRoute>
              <Layout>
                <AdminGradingSettings />
              </Layout>
            </ProtectedRoute>
          }
        />

        {/* Default redirect to login */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />

        {/* Catch-all 404 */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  )
}
/**
 * Simple 404 Not Found page
 */
function NotFound() {
  return (
    <div style={{ textAlign: 'center', padding: '40px' }}>
      <h1>404 - Page Not Found</h1>
      <p>The page you're looking for doesn't exist.</p>

      <button onClick={() => window.location.href = '/login'}> Go Back To Login Page </button>
    </div>
  )
}

export default App
