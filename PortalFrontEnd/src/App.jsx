import React, { useEffect } from 'react'
import { RouterProvider } from 'react-router-dom'
import { useAuthStore } from './store/authStore'
import { useThemeStore } from './store/themeStore'
import useTenantStore from './store/tenantStore'
import UnknownSchool from './pages/Common/UnknownSchool'
import { router } from './routes' 
import LandingPage from './pages/Marketing/LandingPage'
import { Crown } from 'lucide-react'
import './App.css'

/**
 * Main App Component
 * Bootstraps minimal centralized configuration (Auth, Tenant, Routing)
 */
function App() {
  const { theme } = useThemeStore()
  const { user, isAuthenticated } = useAuthStore()
  const { hydrateTenant, isLoading: isTenantLoading, isMarketingSite, tenantNotFound, schoolId } = useTenantStore()
  const setSchoolId = useTenantStore(state => state.setSchoolId)
  const checkAuth = useAuthStore(state => state.bootstrapAuth)
  const isCheckingAuth = useAuthStore(state => state.isLoading)

  // Initialize auth and tenant on app load
  useEffect(() => {
    hydrateTenant()
    checkAuth()
  }, [hydrateTenant, checkAuth])

  // Theme Sync: Apply the current theme to the document element for CSS selection
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  // Context Sync: If auth finds a school but subdomain doesn't, sync them.
  useEffect(() => {
    if (isAuthenticated && user?.school_id && !schoolId) {
       console.log("Synchronizing Institutional Context from Profile...");
       setSchoolId(user.school_id);
    }
  }, [isAuthenticated, user, schoolId, setSchoolId])

  if (isTenantLoading || isCheckingAuth) {
    return (
      <div className="genesis-setup-guard">
        <div className="genesis-calibration-content">
          <div className="genesis-logo-pulse">
            <Crown size={48} className="genesis-icon" />
          </div>
          <h1 className="genesis-brand-text">Genesis Operating System</h1>
          <div className="genesis-loading-bar">
            <div className="genesis-progress-glow"></div>
          </div>
          <p className="genesis-status-text">Calibrating Institutional Context...</p>
        </div>
      </div>
    )
  }
  
  // If the subdomain is invalid, show the premium error page
  if (tenantNotFound) {
    return <UnknownSchool />
  }

  // Fork: Marketing Site vs School Portal
  if (isMarketingSite) {
    return <LandingPage />
  }

  // The entire application tree is now dictated securely by src/routes/index.jsx
  return <RouterProvider router={router} />
}

export default App
