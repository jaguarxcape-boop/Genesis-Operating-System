import React, { useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useThemeStore } from '../../store/themeStore'
import { Link, useLocation } from 'react-router-dom'
import { Crown, Sun, Moon } from 'lucide-react'
import useTenantStore from '../../store/tenantStore'
import { PATHS } from '../../routes/paths'
import './Navbar.css'

export default function Navbar({ onToggleSidebar }) {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useThemeStore()
  const schoolName = useTenantStore(state => state.schoolName)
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
          className="hamburger-btn-premium" 
          onClick={onToggleSidebar}
        >
          <span></span>
          <span></span>
          <span></span>
        </button>
        <div className="logo-premium">
          <Link to={PATHS.COMMON.DASHBOARD} className="nav-logo-link">
            <div className="logo-jewel">
              <Crown className="logo-icon-premium" />
            </div>
            <h1 className="nav-title-premium">
              {schoolName}
            </h1>
          </Link>
        </div>
      </div>

      <div className="navbar-center">
        {/* Central Hub navigation moved to Sidebar for all roles */}
      </div>

      <div className="navbar-right">
        <button className="theme-toggle-btn" onClick={toggleTheme} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>
          {theme === 'light' ? <Moon /> : <Sun />}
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
    </nav>
  )
}



