import React, { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../../hooks/useAuth';
import { backdropFade, pageTransition } from '../../motion/presets';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import MobileNav from './MobileNav';
import StatusShield from '../Common/StatusShield';
import './Layout.css';

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 1024 : true
  );
  const { user, fetchUserProfile } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (user?.role === 'TEACHER' && !user.staff_profile) {
      fetchUserProfile();
    }
  }, [user, fetchUserProfile]);

  const personnelStatus = user?.staff_profile?.status;
  const isRestricted = personnelStatus === 'ON_LEAVE' || personnelStatus === 'SABBATICAL';

  const toggleSidebar = () => setSidebarOpen((prev) => !prev);
  const openSidebar = () => setSidebarOpen(true);
  const closeSidebar = () => setSidebarOpen(false);

  // Close sidebar on route change for mobile/tablet
  useEffect(() => {
    if (window.innerWidth <= 1024) {
      const id = requestAnimationFrame(() => setSidebarOpen(false));
      return () => cancelAnimationFrame(id);
    }
    return undefined;
  }, [location.pathname]);

  // Allow Escape to close mobile/tablet drawer
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && sidebarOpen && window.innerWidth <= 1024) {
        closeSidebar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  return (
    <div className="layout">
      {isRestricted && <StatusShield status={personnelStatus} />}

      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            variants={backdropFade}
            initial="initial"
            animate="animate"
            exit="exit"
            className="sidebar-mobile-overlay"
            onClick={closeSidebar}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <div className="layout-body">
        <Sidebar isOpen={sidebarOpen} onOpen={openSidebar} onClose={closeSidebar} />
        <main className="layout-main">
          <Navbar onToggleSidebar={toggleSidebar} />
          <div className="layout-content">
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                variants={pageTransition}
                initial="initial"
                animate="animate"
                exit="exit"
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
      <MobileNav onToggleSidebar={toggleSidebar} role={user?.role} />
    </div>
  );
}
