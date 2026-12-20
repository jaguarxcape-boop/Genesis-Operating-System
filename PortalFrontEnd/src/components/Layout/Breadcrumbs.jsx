import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, Home } from 'lucide-react'
import { PATHS } from '../../routes/paths'
import { useSound } from '../../hooks/useSound'
import './Breadcrumbs.css'

const routeLabels = {
  'dashboard': 'Dashboard',
  'academics': 'Academics',
  'finance': 'Finance',
  'people': 'People',
  'profile': 'My Profile',
  'assignments': 'Assignments',
  'timetables': 'Timetable Grid',
  'attendance': 'Attendance',
  'remarks': 'Remarks',
  'grades': 'Grade Entry',
  'audit-log': 'Audit Log',
  'faq': 'Help Center',
  'student': 'Student Portal',
  'teacher': 'Teacher Portal',
  'admin': 'Control Center',
  'classes': 'Classes',
  'enrollments': 'Enrollments',
  'grading-settings': 'Calibrations'
}

const navigableBreadcrumbPaths = new Set([
  PATHS.COMMON.DASHBOARD,
  PATHS.COMMON.FAQ,
  PATHS.STUDENT.DASHBOARD,
  PATHS.STUDENT.SUBJECTS,
  PATHS.STUDENT.RESULTS,
  PATHS.STUDENT.ATTENDANCE,
  PATHS.STUDENT.REMARKS,
  PATHS.STUDENT.PROFILE,
  PATHS.STUDENT.FINANCE,
  PATHS.STAFF.DASHBOARD,
  PATHS.STAFF.ASSIGNMENTS,
  PATHS.STAFF.PROFILE,
  PATHS.STAFF.AUDIT_LOG,
  PATHS.ADMIN.DASHBOARD,
  PATHS.ADMIN.FINANCE_BASE,
  PATHS.ADMIN.FINANCE_HUB,
  PATHS.ADMIN.ACADEMICS_BASE,
  PATHS.ADMIN.PEOPLE_BASE,
  PATHS.ADMIN.ENROLLMENTS,
  PATHS.ADMIN.ASSIGNMENTS,
  PATHS.ADMIN.TIMETABLES,
  PATHS.ADMIN.PROFILE,
  PATHS.ADMIN.ARCHIVES_BASE,
])

export default function Breadcrumbs() {
  const location = useLocation()
  const { playNavigate } = useSound()
  
  // Filter out 'static', UUIDs, and numeric IDs to prevent 'Details' breadcrumb
  const pathnames = location.pathname.split('/').filter((x) => {
    if (!x || x === 'static') return false;
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x)) return false;
    if (/^\d+$/.test(x)) return false;
    return true;
  });

  const getLabel = (path) => {
    return routeLabels[path.toLowerCase()] || path.charAt(0).toUpperCase() + path.slice(1)
  }

  return (
    <nav className="breadcrumbs-premium" aria-label="Breadcrumb">
      <ol className="breadcrumb-list">
        <li className="breadcrumb-item">
          <Link to={PATHS.COMMON.DASHBOARD} onClick={playNavigate} className="breadcrumb-link root transition-transform duration-150 active:scale-95">
            <Home size={14} />
          </Link>
        </li>
        {pathnames.map((name, index) => {
          const routeTo = `/${pathnames.slice(0, index + 1).join('/')}`
          const isLast = index === pathnames.length - 1
          const label = getLabel(name)
          const canNavigate = navigableBreadcrumbPaths.has(routeTo)

          // Skip root "teacher" or "admin" if we are already showing "Dashboard" as root
          if ((name === 'teacher' || name === 'admin' || name === 'student') && index === 0) return null

          return (
            <li key={name} className="breadcrumb-item">
              <ChevronRight size={14} className="breadcrumb-separator" />
              {isLast || !canNavigate ? (
                <span className="breadcrumb-current">{label}</span>
              ) : (
                <Link to={routeTo} onClick={playNavigate} className="breadcrumb-link transition-transform duration-150 active:scale-95">
                  {label}
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

