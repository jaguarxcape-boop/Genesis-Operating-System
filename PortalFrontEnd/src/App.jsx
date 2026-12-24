import React, { useEffect, lazy, Suspense } from 'react'
import { MotionConfig } from 'framer-motion'
import { RouterProvider, BrowserRouter, Routes, Route, Navigate, createBrowserRouter } from 'react-router-dom'
import { useAuthStore } from './store/authStore'
import { useThemeStore } from './store/themeStore'
import useTenantStore from './store/tenantStore'
import UnknownSchool from './pages/Common/UnknownSchool'
import { LEARN_PATHS } from './pages/Learn/learnRoutes'

const LandingPage = lazy(() => import('./pages/Marketing/LandingPage'))
const PrivacyPolicy = lazy(() => import('./pages/Marketing/PrivacyPolicy'))
const LegalDocumentPage = lazy(() => import('./pages/Marketing/LegalDocumentPage'))
const AmbassadorApplication = lazy(() => import('./pages/Ambassador/AmbassadorApplication'))
const PublicLessonPlanner = lazy(() => import('./pages/Public/LessonPlanner/PublicLessonPlanner'))
const LessonPlansLanding = lazy(() => import('./pages/Public/LessonPlans/LessonPlansLanding'))
const CurriculumLessonPlans = lazy(() => import('./pages/Public/LessonPlans/CurriculumLessonPlans'))
const IndicatorLessonPlan = lazy(() => import('./pages/Public/LessonPlans/IndicatorLessonPlan'))
const EditorialPolicy = lazy(() => import('./pages/Public/LessonPlans/EditorialPolicy'))
const LearnWorkspace = lazy(() => import('./pages/Learn/LearnWorkspace'))
import { router } from './routes' 
import GenesisLogo from './components/GenesisLogo'
import GenesisLoader from './components/Common/GenesisLoader'
import { PremiumNotificationProvider } from './context/PremiumNotificationProvider'
import { isLearnHostname } from './api/config'
import useScreenWakeLock from './hooks/useScreenWakeLock'
import './App.css'

const learnRouters = new Map()

function RouteLoadErrorFallback() {
  return (
    <div
      role="alert"
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '12px',
        padding: '24px',
        textAlign: 'center',
      }}
    >
      <h1 style={{ fontSize: '1.25rem', fontWeight: 600 }}>Unable to load page assets</h1>
      <p style={{ maxWidth: '420px', opacity: 0.8 }}>
        A newer version may have been deployed or a stylesheet failed to download.
        Please reload to get the latest files.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        style={{
          padding: '10px 18px',
          borderRadius: '8px',
          border: '1px solid currentColor',
          cursor: 'pointer',
          fontWeight: 500,
        }}
      >
        Reload Page
      </button>
    </div>
  )
}

function getLearnRouter(basename) {
  if (!learnRouters.has(basename)) {
    learnRouters.set(basename, createBrowserRouter([
      {
        path: LEARN_PATHS.HOMEPAGE,
        element: <Navigate to={LEARN_PATHS.HOME} replace />,
        errorElement: <RouteLoadErrorFallback />,
      },
      {
        path: '*',
        element: (
          <Suspense fallback={<div className="learn-app-loading" role="status">Opening GenesisOs AI Coach…</div>}>
            <LearnWorkspace />
          </Suspense>
        ),
        errorElement: <RouteLoadErrorFallback />,
      },
    ], { basename }))
  }

  return learnRouters.get(basename)
}

/**
 * Main App Component
 * Bootstraps minimal centralized configuration (Auth, Tenant, Routing)
 */
function App() {
  useScreenWakeLock();
  const { theme } = useThemeStore()
  const { user, isAuthenticated } = useAuthStore()
  const { hydrateTenant, isLoading: isTenantLoading, isMarketingSite, isLearnApp, tenantNotFound, schoolId } = useTenantStore()
  const setSchoolId = useTenantStore(state => state.setSchoolId)
  const checkAuth = useAuthStore(state => state.bootstrapAuth)
  const isCheckingAuth = useAuthStore(state => state.isLoading)
  // Track whether the INITIAL bootstrap has ever completed.
  // We only want to show the full-screen loader during the first cold boot,
  // NOT during subsequent login/logout actions (which also flip isLoading).
  const [hasBootstrapped, setHasBootstrapped] = React.useState(false)

  // Initialize auth and tenant on app load
  useEffect(() => {
    const isLearnHost = isLearnHostname(window.location.hostname)
    const tenantBootstrap = hydrateTenant()
    if (isLearnHost) {
      Promise.resolve(tenantBootstrap).finally(() => setHasBootstrapped(true))
      return
    }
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
    return <GenesisLoader loading={true} message="Calibrating Institutional Context..." fullScreen={true} />
  }
  
  // If the subdomain is invalid, show the premium error page
  if (tenantNotFound) {
    return <UnknownSchool />
  }

  const isViteDev = window.location.port === '5173';
  const routerBasename = isViteDev ? '/static' : '/';

  // The entire application tree is now dictated securely by src/routes/index.jsx
  if (isLearnApp) {
    return (
      <MotionConfig reducedMotion="user">
        <RouterProvider router={getLearnRouter(routerBasename)} />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <PremiumNotificationProvider>
        {isMarketingSite ? (
          <BrowserRouter basename={routerBasename}>
            <Suspense fallback={
              <div className="genesis-setup-guard">
                <div className="genesis-calibration-content">
                  <div className="genesis-logo-pulse">
                    <GenesisLogo height="48px" className="genesis-icon" />
                  </div>
                  <h1 className="genesis-brand-text">GenesisOs</h1>
                  <div className="genesis-loading-bar">
                    <div className="genesis-progress-glow"></div>
                  </div>
                </div>
              </div>
            }>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/plan" element={<PublicLessonPlanner />} />
                <Route path="/lesson-planner" element={<PublicLessonPlanner />} />
                <Route path="/lesson-plans" element={<LessonPlansLanding />} />
                <Route path="/lesson-plans/:level/:subject" element={<CurriculumLessonPlans />} />
                <Route path="/lesson-plans/:level/:subject/:indicatorCode" element={<IndicatorLessonPlan />} />
                <Route path="/lesson-plans/editorial-policy" element={<EditorialPolicy />} />
                <Route path="/privacy" element={<PrivacyPolicy />} />
                <Route path="/legal/*" element={<LegalDocumentPage />} />
                <Route path="/ambassador/apply" element={<AmbassadorApplication />} />
                {/* Catch-all: redirect unknown marketing paths to home */}
                <Route path="*" element={<LandingPage />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        ) : (
          <RouterProvider router={router} />
        )}
      </PremiumNotificationProvider>
    </MotionConfig>
  )
}

export default App
