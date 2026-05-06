import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { PATHS } from '../../routes/paths';

/**
 * CalibrationGuard
 * Specifically for Admin users.
 * Redirects them to the Setup Wizard if their school has not been initialized.
 */
export default function CalibrationGuard({ children }) {
  const { user, setupComplete, checkOnboardingStatus, isLoading } = useAuthStore();
  const location = useLocation();

  useEffect(() => {
    // If we're authenticated as an Admin and setupComplete is uninitialized (null), check it.
    if (user?.role === 'ADMIN' && setupComplete === null && !isLoading) {
      checkOnboardingStatus();
    }
  }, [user, setupComplete, isLoading, checkOnboardingStatus]);

  // If still loading or status check in progress, show nothing or a loader
  if (isLoading || (user?.role === 'ADMIN' && setupComplete === null)) {
    return (
      <div className="u-min-h-screen u-bg-slate-900-solid u-flex u-items-center u-justify-center">
        <div className="u-animate-spin u-rounded-full u-h-12 u-w-12 u-border-t-2 u-border-b-2 u-border-cyan-500"></div>
      </div>
    );
  }

  // Logic: 
  // 1. If not an Admin, pass through (Teachers/Students don't setup schools).
  // 2. If Admin and setupComplete is FALSE, and not already on the setup page, redirect to setup.
  if (user?.role === 'ADMIN' && setupComplete === false && location.pathname !== PATHS.ADMIN.SETUP_WIZARD) {
    return <Navigate to={PATHS.ADMIN.SETUP_WIZARD} replace />;
  }

  // 3. If Admin and setupComplete is TRUE, and trying to go to setup page, prevent unless specified (rare case).
  // (Optional: we can leave the setup page reachable for edits, but usually it's for calibration).

  return children;
}

