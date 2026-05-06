import React, { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { AlertCircle, RefreshCcw, LogOut } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { PATHS } from '../../routes/paths';
import './SetupGuard.css';

/**
 * SetupGuard
 * Global frontend middleware that enforces institutional calibration for Admin users.
 * Protects all /admin/* routes. If uninitialized, forcibly redirects to /admin/setup.
 */
export default function SetupGuard() {
  const { user, setupComplete, checkOnboardingStatus, isLoading, onboardingError, logout } = useAuthStore();
  const location = useLocation();

  useEffect(() => {
    // Check onboarding status for admins if it's currently uninitialized (null)
    if (user?.role === 'ADMIN' && setupComplete === null && !isLoading && !onboardingError) {
      checkOnboardingStatus();
    }
  }, [user, setupComplete, isLoading, onboardingError, checkOnboardingStatus]);

  // Error state for synchronization failures
  if (user?.role === 'ADMIN' && onboardingError) {
    return (
      <div className="setup-guard-overlay">
        <div className="sync-failure-card">
          <div className="failure-icon-bg">
            <AlertCircle size={120} />
          </div>
          
          <div className="failure-visual">
            <AlertCircle size={32} />
          </div>
          
          <h2 className="sync-failure-title">Governance Sync Failure</h2>
          <p className="sync-failure-description">
            {onboardingError}
          </p>
          
          <div className="sync-failure-actions">
            <button 
              onClick={() => checkOnboardingStatus()}
              className="action-btn primary"
              disabled={isLoading}
            >
              <RefreshCcw size={18} className={isLoading ? 'setup-spin' : ''} /> 
              {isLoading ? 'Attempting Reconnection...' : 'Reconnect to Core'}
            </button>
            
            <button 
              onClick={() => logout()}
              className="action-btn secondary"
            >
              <LogOut size={18} /> Sign Out
            </button>
          </div>
          
          <div className="sync-footer">
            Institutional Governance v2.4 • Secure Handshake Failed
          </div>
        </div>
      </div>
    );
  }

  // Loading state while verifying configuration
  if (user?.role === 'ADMIN' && (setupComplete === null || isLoading)) {
    return (
      <div className="setup-guard-overlay">
        <div className="loading-content">
          <div className="loading-spinner-outer"></div>
          <div className="loading-text">Verifying institutional configuration...</div>
        </div>
      </div>
    );
  }

  // Enforce redirection if calibration is incomplete
  if (user?.role === 'ADMIN' && setupComplete === false) {
    if (location.pathname !== PATHS.ADMIN.SETUP_WIZARD) {
      return <Navigate to={PATHS.ADMIN.SETUP_WIZARD} replace />;
    }
  }

  // Render the matched child route via React Router's Outlet
  return <Outlet />;
}

