import React, { useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useThemeStore } from '../../store/themeStore'
import { Link, useLocation } from 'react-router-dom'
import { Crown, Sun, Moon } from 'lucide-react'
import useTenantStore from '../../store/tenantStore'
import { PATHS } from '../../routes/paths'
import './Navbar.css'
import Breadcrumbs from './Breadcrumbs'

export default function Navbar({ onToggleSidebar }) {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useThemeStore()
  const schoolName = useTenantStore(state => state.schoolName)
  const location = useLocation()

  if (!user) return null

  return (
    <nav className="navbar">
      <div className="navbar-left">
        <div className="nav-controls-premium">
          <button 
            className="hamburger-btn-premium" 
            onClick={onToggleSidebar}
            aria-label="Toggle Sidebar"
          >
            <span></span>
            <span></span>
            <span></span>
          </button>
          <div className="breadcrumb-wrapper-mobile" onClick={onToggleSidebar}>
            <Breadcrumbs />
          </div>
        </div>
      </div>

      <div className="navbar-right">
        <button className="theme-toggle-btn-mobile" onClick={toggleTheme}>
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
        </button>

        <div className="user-info desktop-only">
          <div className="user-details">
            <span className="user-name">{user.full_name || user.username}</span>
            <span className={`role-badge role-${user.role?.toLowerCase()}`}>
              {user.role}
            </span>
          </div>
        </div>
        
        <button className="logout-btn desktop-only" onClick={logout}>
          Logout
        </button>
      </div>
    </nav>
  )
}



