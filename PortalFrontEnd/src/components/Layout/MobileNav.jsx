import React from 'react'
import { NavLink } from 'react-router-dom'
import { motion } from 'framer-motion'
import { LayoutDashboard, Users, UserCircle, Menu, GraduationCap, Wallet } from 'lucide-react'
import { PATHS } from '../../routes/paths'
import './MobileNav.css'

/**
 * Student Tab Item — Native-style bottom tab with animated active indicator
 */
function StudentTabItem({ to, icon: Icon, label }) {
  return (
    <NavLink to={to} className={({ isActive }) => `student-tab-item ${isActive ? 'active' : ''}`}>
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId="student-tab-indicator"
              className="student-tab-indicator"
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            />
          )}
          <Icon size={22} strokeWidth={isActive ? 2.4 : 1.8} />
          <span className="student-tab-label">{label}</span>
        </>
      )}
    </NavLink>
  )
}

export default function MobileNav({ onToggleSidebar, role }) {
  const isTeacher = role === 'TEACHER'
  const isAdmin = role === 'ADMIN'
  const isStudent = role === 'STUDENT'
  const isAmbassador = role === 'AMBASSADOR'

  // Student-specific tabs: Home, Subjects, Grades, Finance, Profile
  const studentTabs = [
    { to: PATHS.STUDENT.DASHBOARD, icon: LayoutDashboard, label: 'Home' },
    { to: PATHS.STUDENT.SUBJECTS, icon: GraduationCap, label: 'Subjects' },
    { to: PATHS.STUDENT.GRADES, icon: Users, label: 'Grades' },
    { to: PATHS.STUDENT.FINANCE, icon: Wallet, label: 'Finance' },
    { to: PATHS.STUDENT.PROFILE, icon: UserCircle, label: 'Profile' },
  ]

  // Ambassador-specific tabs
  const ambassadorTabs = [
    { to: PATHS.AMBASSADOR.DASHBOARD, icon: LayoutDashboard, label: 'Home' },
    { to: PATHS.AMBASSADOR.LEADS, icon: Users, label: 'Leads' },
    { to: PATHS.AMBASSADOR.WALLET, icon: Wallet, label: 'Wallet' },
    { to: PATHS.AMBASSADOR.PROFILE, icon: UserCircle, label: 'Profile' },
  ]

  // Render a student-specific native-style bottom tab bar
  if (isStudent) {
    return (
      <nav className="mobile-nav student-mobile-nav">
        <div className="mobile-nav-content student-tab-bar">
          {studentTabs.map((tab) => (
            <StudentTabItem key={tab.to} {...tab} />
          ))}
        </div>
      </nav>
    )
  }

  // Render an ambassador-specific native-style bottom tab bar
  if (isAmbassador) {
    return (
      <nav className="mobile-nav student-mobile-nav">
        <div className="mobile-nav-content student-tab-bar">
          {ambassadorTabs.map((tab) => (
            <StudentTabItem key={tab.to} {...tab} />
          ))}
        </div>
      </nav>
    )
  }

  // Existing role-based nav for Admin/Staff/Sales
  return (
    <nav className="mobile-nav">
      <div className="mobile-nav-content">
        <NavLink
          to={isTeacher ? PATHS.STAFF.DASHBOARD : isAdmin ? PATHS.ADMIN.DASHBOARD : (role === 'SALES' ? PATHS.SALES.DASHBOARD : PATHS.STUDENT.DASHBOARD)}
          className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}

        >
          <LayoutDashboard size={22} />
          <span>Home</span>
        </NavLink>

        {isTeacher && (
          <NavLink
            to={PATHS.STAFF.ASSIGNMENTS}
            className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
          >
            <Users size={22} />
            <span>Classes</span>
          </NavLink>
        )}

        {isAdmin && (
          <NavLink
            to={PATHS.ADMIN.ACADEMICS_BASE}
            className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
          >
            <Users size={22} />
            <span>Academic</span>
          </NavLink>
        )}

        {isStudent && (
          <NavLink
            to={PATHS.STUDENT.SUBJECTS}
            className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
          >
            <Users size={22} />
            <span>Subjects</span>
          </NavLink>
        )}

        <NavLink
          to={isTeacher ? PATHS.STAFF.PROFILE : isAdmin ? PATHS.ADMIN.PROFILE : (role === 'SALES' ? PATHS.SALES.PROFILE : PATHS.STUDENT.PROFILE)}
          className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
        >
          <UserCircle size={22} />
          <span>Profile</span>
        </NavLink>

        <button className="mobile-nav-item" onClick={onToggleSidebar}>
          <Menu size={22} />
          <span>More</span>
        </button>
      </div>
    </nav>
  )
}
