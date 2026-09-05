import React from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useThemeStore } from '../../store/themeStore'
import { Sun, Moon } from 'lucide-react'
import './Navbar.css'
import Breadcrumbs from './Breadcrumbs'

export default function Navbar({ onToggleSidebar }) {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useThemeStore()

  if (!user) return null

  const handleToggle = () => {
    onToggleSidebar();
  };

  return (
    <nav className="navbar">
      <div className="navbar-left">
        <div className="nav-controls-premium">
          <button 
            className="hamburger-btn-premium" 
            onClick={handleToggle}
            aria-label="Toggle Sidebar"
            style={{ cursor: 'pointer' }}
          >
            <span></span>
            <span></span>
            <span></span>
          </button>
          <div 
            className="breadcrumb-wrapper-mobile" 
            onClick={handleToggle}
            style={{ cursor: 'pointer' }}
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
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <span className={`role-badge role-${user.role?.toLowerCase()}`}>
                {user.role}
              </span>
              <span className="plan-badge" title="Current Subscription Plan">
                {user.subscription_plan_name ? `${user.subscription_plan_name} Plan` : 'Free Plan'}
              </span>
            </div>
          </div>
        </div>
        
        <button className="logout-btn desktop-only" onClick={logout}>
          Logout
        </button>
      </div>
    </nav>
  )
}



