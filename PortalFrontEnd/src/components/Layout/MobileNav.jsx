import React from 'react';
import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LayoutDashboard, Users, UserCircle, Menu, GraduationCap, Wallet, BookOpen } from 'lucide-react';
import { PATHS } from '../../routes/paths';
import { SPRING } from '../../motion/tokens';
import { useSound } from '../../hooks/useSound';
import './MobileNav.css';

function MobileTabItem({ to, icon: Icon, label, onSelect }) {
  return (
    <NavLink
      to={to}
      onClick={onSelect}
      className={({ isActive }) => `student-tab-item ${isActive ? 'active' : ''}`}
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId="mobile-nav-indicator"
              className="student-tab-indicator"
              transition={SPRING.snappy}
            />
          )}
          <motion.div
            whileTap={{ scale: 0.9 }}
            transition={SPRING.snappy}
            className="flex flex-col items-center justify-center gap-[3px]"
          >
            <Icon size={21} strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
            <span className="student-tab-label">{label}</span>
          </motion.div>
        </>
      )}
    </NavLink>
  );
}

export default function MobileNav({ onToggleSidebar, role }) {
  const { playNavigate, playClick } = useSound();
  const isTeacher = role === 'TEACHER' || role === 'STAFF';
  const isAdmin = role === 'ADMIN';
  const isStudent = role === 'STUDENT';
  const isAmbassador = role === 'AMBASSADOR';

  const tabs = isStudent
    ? [
        { to: PATHS.STUDENT.DASHBOARD, icon: LayoutDashboard, label: 'Home' },
        { to: PATHS.STUDENT.SUBJECTS, icon: GraduationCap, label: 'Subjects' },
        { to: PATHS.STUDENT.GRADES, icon: BookOpen, label: 'Grades' },
        { to: PATHS.STUDENT.FINANCE, icon: Wallet, label: 'Finance' },
        { to: PATHS.STUDENT.PROFILE, icon: UserCircle, label: 'Profile' },
      ]
    : isAmbassador
    ? [
        { to: PATHS.AMBASSADOR.DASHBOARD, icon: LayoutDashboard, label: 'Home' },
        { to: PATHS.AMBASSADOR.LEADS, icon: Users, label: 'Leads' },
        { to: PATHS.AMBASSADOR.WALLET, icon: Wallet, label: 'Wallet' },
        { to: PATHS.AMBASSADOR.PROFILE, icon: UserCircle, label: 'Profile' },
      ]
    : [
        {
          to: isTeacher
            ? PATHS.STAFF.DASHBOARD
            : isAdmin
            ? PATHS.ADMIN.DASHBOARD
            : role === 'SALES'
            ? PATHS.SALES.DASHBOARD
            : PATHS.COMMON.DASHBOARD,
          icon: LayoutDashboard,
          label: 'Home',
        },
        ...(isTeacher
          ? [{ to: PATHS.STAFF.ASSIGNMENTS, icon: Users, label: 'Classes' }]
          : isAdmin
          ? [{ to: PATHS.ADMIN.ACADEMICS_BASE, icon: BookOpen, label: 'Academic' }]
          : []),
        {
          to: isTeacher
            ? PATHS.STAFF.PROFILE
            : isAdmin
            ? PATHS.ADMIN.PROFILE
            : role === 'SALES'
            ? PATHS.SALES.PROFILE
            : PATHS.STUDENT.PROFILE,
          icon: UserCircle,
          label: 'Profile',
        },
      ];

  return (
    <nav className="mobile-nav student-mobile-nav pb-[env(safe-area-inset-bottom)]" aria-label="Mobile navigation">
      <div className="mobile-nav-content student-tab-bar">
        {tabs.map((tab) => (
          <MobileTabItem key={tab.to} {...tab} onSelect={playNavigate} />
        ))}
        {!isStudent && !isAmbassador && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            transition={SPRING.snappy}
            className="student-tab-item"
            onClick={() => {
              playClick();
              onToggleSidebar?.();
            }}
            aria-label="Open navigation menu"
          >
            <Menu size={21} strokeWidth={1.75} aria-hidden="true" />
            <span className="student-tab-label">More</span>
          </motion.button>
        )}
      </div>
    </nav>
  );
}
