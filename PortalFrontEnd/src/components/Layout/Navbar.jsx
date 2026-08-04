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

  const handleToggle = () => {
    if (window.innerWidth <= 1024) {
      onToggleSidebar();
    }
  };

  return (
    <nav className="navbar">
      <div className="navbar-left">
        <div className="nav-controls-premium">
          <button 
            className="hamburger-btn-premium" 
            onClick={handleToggle}
            aria-label="Toggle Sidebar"
            style={{ cursor: window.innerWidth > 1024 ? 'default' : 'pointer' }}
          >
            <span></span>
            <span></span>
            <span></span>
          </button>
          <div 
            className="breadcrumb-wrapper-mobile" 
            onClick={window.innerWidth <= 1024 ? handleToggle : undefined}
            style={{ cursor: window.innerWidth > 1024 ? 'default' : 'pointer' }}
          >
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
            <span className="user-name">
              {user.first_name && user.last_name ? `${user.first_name} ${user.last_name}` : (user.full_name || user.username)}
            </span>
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



