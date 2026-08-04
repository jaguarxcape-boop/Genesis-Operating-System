import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, Home } from 'lucide-react'
import { PATHS } from '../../routes/paths'
import './Breadcrumbs.css'

const routeLabels = {
  'dashboard': 'Dashboard',
  'academics': 'Academics',
  'finance': 'Finance',
  'people': 'People',
  'profile': 'My Profile',
  'assignments': 'Assignments',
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

export default function Breadcrumbs() {
  const location = useLocation()
  const pathnames = location.pathname.split('/').filter((x) => x && x !== 'static')

  const getLabel = (path) => {
    // Check if path is a UUID or dynamic ID (usually has hyphens and numbers or is very long)
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(path) || /^\d+$/.test(path)) {
      return 'Details'
    }
    return routeLabels[path.toLowerCase()] || path.charAt(0).toUpperCase() + path.slice(1)
  }

  return (
    <nav className="breadcrumbs-premium" aria-label="Breadcrumb">
      <ol className="breadcrumb-list">
        <li className="breadcrumb-item">
          <Link to={PATHS.COMMON.DASHBOARD} className="breadcrumb-link root">
            <Home size={14} />
          </Link>
        </li>
        {pathnames.map((name, index) => {
          const routeTo = `/${pathnames.slice(0, index + 1).join('/')}`
          const isLast = index === pathnames.length - 1
          const label = getLabel(name)

          // Skip root "teacher" or "admin" if we are already showing "Dashboard" as root
          if ((name === 'teacher' || name === 'admin' || name === 'student') && index === 0) return null

          return (
            <li key={name} className="breadcrumb-item">
              <ChevronRight size={14} className="breadcrumb-separator" />
              {isLast ? (
                <span className="breadcrumb-current">{label}</span>
              ) : (
                <Link to={routeTo} className="breadcrumb-link">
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

