import React, { useState, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import Navbar from './Navbar'
import Sidebar from './Sidebar'
import MobileNav from './MobileNav'
import StatusShield from '../Common/StatusShield'
import './Layout.css'

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const { user, fetchUserProfile } = useAuth()
  const location = useLocation()

  // Proactive Security Hydration
  // If a teacher logs in but their personnel profile/status is missing from the local state
  // (usually due to stale sessionStorage), we force a background verification.
  useEffect(() => {
    if (user?.role === 'TEACHER' && !user.staff_profile) {
      console.log('[Security] Teacher profile details missing. Triggering hydration...');
      fetchUserProfile();
    }
  }, [user, fetchUserProfile]);

  // Operational Access Control (Leave Shield)
  const personnelStatus = user?.staff_profile?.status;
  const isRestricted = personnelStatus === 'ON_LEAVE' || personnelStatus === 'SABBATICAL';

  console.log('[Security Handshake] User Role:', user?.role);
  console.log('[Security Handshake] Personnel Status:', personnelStatus);
  console.log('[Security Handshake] Shield Active:', isRestricted);

  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen)
  }

  const closeSidebar = () => {
    setSidebarOpen(false)
  }

  // Close sidebar on route change ONLY for mobile/tablet
  useEffect(() => {
    if (window.innerWidth <= 1024) {
      closeSidebar()
    }
  }, [location.pathname])

  // Responsive synchronization: Ensure sidebar logic handles mobile/desktop switch gracefully
  useEffect(() => {
    const handleResize = () => {
      // We don't force sidebarOpen=true on desktop anymore because 
      // we want the user to be able to collapse it manually.
      // If window gets small, it automatically uses the mobile overlay logic.
    }

    // Initial check
    handleResize()

    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  return (
    <div className="layout">
      {isRestricted && <StatusShield status={personnelStatus} />}

      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div className="sidebar-mobile-overlay" onClick={closeSidebar} />
      )}

      <div className="layout-body">
        <Sidebar isOpen={sidebarOpen} onClose={closeSidebar} />
        <main className="layout-main">
          <Navbar onToggleSidebar={toggleSidebar} />
          <div className="layout-content">
            <Outlet />
          </div>
        </main>
      </div>
      <MobileNav onToggleSidebar={toggleSidebar} role={user?.role} />
    </div>
  )
}
