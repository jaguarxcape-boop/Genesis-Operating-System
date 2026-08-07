import React, { useEffect, lazy, Suspense } from 'react'
import { RouterProvider, BrowserRouter, Routes, Route } from 'react-router-dom'
import { useAuthStore } from './store/authStore'
import { useThemeStore } from './store/themeStore'
import useTenantStore from './store/tenantStore'
import UnknownSchool from './pages/Common/UnknownSchool'

const LandingPage = lazy(() => import('./pages/Marketing/LandingPage'))
const PrivacyPolicy = lazy(() => import('./pages/Marketing/PrivacyPolicy'))
const LegalDocumentPage = lazy(() => import('./pages/Marketing/LegalDocumentPage'))
import { router } from './routes' 
import { Crown } from 'lucide-react'
import logo from './assets/logo.png'
import { PremiumNotificationProvider } from './context/PremiumNotificationProvider'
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
  // Track whether the INITIAL bootstrap has ever completed.
  // We only want to show the full-screen loader during the first cold boot,
  // NOT during subsequent login/logout actions (which also flip isLoading).
  const [hasBootstrapped, setHasBootstrapped] = React.useState(false)

  // Initialize auth and tenant on app load
  useEffect(() => {
    hydrateTenant()
    Promise.resolve(checkAuth()).finally(() => setHasBootstrapped(true))
  }, [])

  // Theme Sync: Apply the current theme to the document element for CSS selection
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  // Favicon Sync: Update browser favicon if school logo is present
  const schoolDetails = useAuthStore(state => state.schoolDetails)
  useEffect(() => {
    const favicon = document.getElementById('dynamic-favicon')
    if (favicon && schoolDetails?.logo) {
      favicon.href = schoolDetails.logo
      favicon.type = "image/x-icon" // Fallback to standard icon type
    }
  }, [schoolDetails])

  // Context Sync: If auth finds a school but subdomain doesn't, sync them.
  useEffect(() => {
    if (isAuthenticated && user?.school_id && !schoolId) {
       console.log("Synchronizing Institutional Context from Profile...");
       setSchoolId(user.school_id);
    }
  }, [isAuthenticated, user, schoolId, setSchoolId])

  // Only show the full-screen boot loader during the very first cold start.
  // After that, individual pages manage their own loading states.
  if (!hasBootstrapped && (isTenantLoading || isCheckingAuth)) {
    return (
      <div className="genesis-setup-guard">
        <div className="genesis-calibration-content">
          <div className="genesis-logo-pulse">
            <img src={logo} alt="Genesis OS" className="genesis-icon" style={{ width: 48, height: 48, objectFit: 'contain' }} />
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

  // The entire application tree is now dictated securely by src/routes/index.jsx
  return (
    <PremiumNotificationProvider>
      {isMarketingSite ? (
        <BrowserRouter>
          <Suspense fallback={
            <div className="genesis-setup-guard">
              <div className="genesis-calibration-content">
                <div className="genesis-logo-pulse">
                  <img src={logo} alt="Genesis OS" className="genesis-icon" style={{ width: 48, height: 48, objectFit: 'contain' }} />
                </div>
                <h1 className="genesis-brand-text">Genesis Operating System</h1>
                <div className="genesis-loading-bar">
                  <div className="genesis-progress-glow"></div>
                </div>
              </div>
            </div>
          }>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/legal/*" element={<LegalDocumentPage />} />
              {/* Catch-all: redirect unknown marketing paths to home */}
              <Route path="*" element={<LandingPage />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      ) : (
        <RouterProvider router={router} />
      )}
    </PremiumNotificationProvider>
  )
}

export default App

