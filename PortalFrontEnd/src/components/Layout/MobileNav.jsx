import React from 'react'
import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Users, UserCircle, Menu } from 'lucide-react'
import { PATHS } from '../../routes/paths'
import './MobileNav.css'

export default function MobileNav({ onToggleSidebar, role }) {
  const isTeacher = role === 'TEACHER'
  const isAdmin = role === 'ADMIN'
  const isStudent = role === 'STUDENT'

  return (
    <nav className="mobile-nav">
      <div className="mobile-nav-content">
        <NavLink 
          to={isTeacher ? PATHS.TEACHER.DASHBOARD : isAdmin ? PATHS.ADMIN.DASHBOARD : PATHS.STUDENT.DASHBOARD} 
          className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
        >
          <LayoutDashboard size={22} />
          <span>Home</span>
        </NavLink>

        {isTeacher && (
          <NavLink 
            to={PATHS.TEACHER.ASSIGNMENTS} 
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
          to={isTeacher ? PATHS.TEACHER.PROFILE : isAdmin ? PATHS.ADMIN.PROFILE : PATHS.STUDENT.PROFILE} 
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
