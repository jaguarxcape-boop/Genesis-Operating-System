import React, { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { PATHS } from '../../routes/paths'
import './Dashboard.css'

/**
 * Unified Dashboard Dispatcher
 * Physically redirects users to their role-specific dashboards.
 * This ensures that route-level guards (like SetupGuard) are correctly triggered.
 */
export default function Dashboard() {
  const { user, isLoading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (!isLoading && user) {
      let targetPath = null;

      // Map roles to their primary entry points
      switch (user.role) {
        case 'ADMIN':
          targetPath = PATHS.ADMIN.DASHBOARD;
          break;
        case 'ACCOUNTANT':
          targetPath = PATHS.AUTH.LOGIN;
          break;
        case 'STAFF': {
          const hasManagementPerm = user?.permissions?.some(p => [
            'staff.manage_staff_records',
            'academics.manage_academics',
            'academics.manage_curriculum'
          ].includes(p));

          if (hasManagementPerm) {
            targetPath = PATHS.STAFF.VP_DASHBOARD;
          } else {
            targetPath = PATHS.STAFF.DASHBOARD;
          }
          break;
        }
        case 'STUDENT':
        case 'PARENT':
          targetPath = PATHS.STUDENT.DASHBOARD;
          break;
        case 'AMBASSADOR':
          targetPath = PATHS.AMBASSADOR.DASHBOARD;
          break;
        case 'SALES':
          targetPath = PATHS.SALES.DASHBOARD;
          break;
        default:
          console.error('Unknown user role detected at Dashboard Dispatcher:', user.role);
          navigate(PATHS.AUTH.LOGIN, { replace: true });
          return;
      }

      if (!targetPath) {
        return;
      }

      if (targetPath === location.pathname) {
        console.error('Dashboard dispatcher resolved to the current path. Check route configuration.', {
          role: user.role,
          path: location.pathname,
        });
        return;
      }

      navigate(targetPath, { replace: true });
    } else if (!isLoading && !user) {
        // Fallback: If auth loading is done but no user found, force logout/login
        const timer = setTimeout(() => {
            console.warn("Session context failed to hydrate. Redirecting to authentication...");
            navigate(PATHS.AUTH.LOGIN, { replace: true });
        }, 5000);
        return () => clearTimeout(timer);
    }
  }, [user, isLoading, navigate, location.pathname]);

  return (
    <div className="dispatcher-container">
      <div className="dispatcher-content">
        <div className="dispatcher-spinner"></div>
        <div className="dispatcher-text">
          Initializing Session Context...
        </div>
      </div>
    </div>
  )
}

