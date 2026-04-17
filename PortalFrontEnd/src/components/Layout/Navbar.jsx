import React, { useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useThemeStore } from '../../store/themeStore'
import { Link, useLocation } from 'react-router-dom'
import './Navbar.css'

export default function Navbar({ onToggleSidebar }) {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useThemeStore()
  const location = useLocation()
  const [isMobileOpen, setIsMobileOpen] = useState(false)

  if (!user) return null

  const isActive = (path) => location.pathname === path

  const toggleMobileMenu = () => {
    setIsMobileOpen(!isMobileOpen)
  }

  const closeMobileMenu = () => {
    setIsMobileOpen(false)
  }

  // Determine if we should show the global Sidebar hamburger (for Teachers/Admins)
  // or the Mobile Navigation hamburger (for Students)
  const isStudent = user.role === 'STUDENT'

  return (
    <nav className="navbar">
      <div className="navbar-left">
        <button 
          className={`hamburger-btn ${isMobileOpen ? 'open' : ''}`} 
          onClick={isStudent ? toggleMobileMenu : onToggleSidebar}
        >
          <span></span>
          <span></span>
          <span></span>
        </button>
        <div className="logo">
          <Link to="/dashboard" onClick={closeMobileMenu}>
            <h1>{user?.role === 'TEACHER' ? 'St. Francis Portal - Teacher' : 'St. Francis Portal - Student'}</h1>
          </Link>
        </div>
      </div>

      <div className="navbar-center">
        {isStudent && (
          <div className="nav-links">
            <Link to="/dashboard" className={isActive('/dashboard') ? 'active' : ''}>Dashboard</Link>
            <Link to="/student/subjects" className={isActive('/student/subjects') ? 'active' : ''}>My Subjects</Link>
            <Link to="/student/grades" className={isActive('/student/grades') ? 'active' : ''}>Grades</Link>
            <Link to="/student/results" className={isActive('/student/results') ? 'active' : ''}>Results</Link>
            <Link to="/student/profile" className={isActive('/student/profile') ? 'active' : ''}>Profile</Link>
          </div>
        )}
        {user.role === 'TEACHER' && (
          <div className="nav-links teacher-nav">
            <Link to="/dashboard" className={isActive('/dashboard') ? 'active' : ''}>Dashboard</Link>
            <Link to="/teacher/assignments" className={isActive('/teacher/assignments') || location.pathname.startsWith('/teacher/grades') || location.pathname.startsWith('/teacher/attendance') || location.pathname.startsWith('/teacher/remarks') ? 'active' : ''}>Assignments</Link>
            <Link to="/teacher/profile" className={isActive('/teacher/profile') ? 'active' : ''}>Profile</Link>
            <Link to="/teacher/audit-log" className={isActive('/teacher/audit-log') ? 'active' : ''}>Audit Log</Link>
          </div>
        )}
      </div>

      <div className="navbar-right">
        <button className="theme-toggle-btn" onClick={toggleTheme} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>
          {theme === 'light' ? '🌙' : '☀️'}
        </button>

        <div className="user-info">
          <div className="user-details">
            <span className="user-name">{user.full_name || user.username}</span>
            <span className={`role-badge role-${user.role?.toLowerCase()}`}>
              {user.role}
            </span>
          </div>
        </div>
        <button className="logout-btn" onClick={logout}>
          Logout
        </button>
      </div>

      {/* Mobile Menu Drawer (for students) */}
      {isStudent && (
        <div className={`mobile-menu-overlay ${isMobileOpen ? 'active' : ''}`} onClick={closeMobileMenu}>
          <div className={`mobile-menu-drawer ${isMobileOpen ? 'active' : ''}`} onClick={e => e.stopPropagation()}>
            <div className="mobile-menu-header">
              <h3>Navigation</h3>
              <button className="close-menu" onClick={closeMobileMenu}>&times;</button>
            </div>
            <div className="mobile-nav-links">
              <Link to="/dashboard" className={isActive('/dashboard') ? 'active' : ''} onClick={closeMobileMenu}>Dashboard</Link>
              <Link to="/student/subjects" className={isActive('/student/subjects') ? 'active' : ''} onClick={closeMobileMenu}>My Subjects</Link>
              <Link to="/student/grades" className={isActive('/student/grades') ? 'active' : ''} onClick={closeMobileMenu}>Grades</Link>
              <Link to="/student/results" className={isActive('/student/results') ? 'active' : ''} onClick={closeMobileMenu}>Results</Link>
              <Link to="/student/profile" className={isActive('/student/profile') ? 'active' : ''} onClick={closeMobileMenu}>Profile</Link>
            </div>
            <div className="mobile-menu-footer">
              <button className="mobile-logout-btn" onClick={logout}>Logout</button>
            </div>
          </div>
        </div>
      )}
    </nav>
  )
}


