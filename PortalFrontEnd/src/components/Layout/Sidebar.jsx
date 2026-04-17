import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import './Sidebar.css'

const StudentNav = () => {
  const location = useLocation()
  const isActive = (path) => location.pathname.startsWith(path)

  return (
    <>
      <Link to="/student/dashboard" className={`nav-link ${isActive('/student/dashboard') ? 'active' : ''}`}>Dashboard</Link>
      <Link to="/student/subjects" className={`nav-link ${isActive('/student/subjects') ? 'active' : ''}`}>My Subjects</Link>
      <Link to="/student/grades" className={`nav-link ${isActive('/student/grades') ? 'active' : ''}`}>Grades</Link>
      <Link to="/student/results" className={`nav-link ${isActive('/student/results') ? 'active' : ''}`}>Results Archive</Link>
      <Link to="/student/report-card/active" className={`nav-link ${isActive('/student/report-card') ? 'active' : ''}`}>Report Card</Link>
      <Link to="/student/remarks" className={`nav-link ${isActive('/student/remarks') ? 'active' : ''}`}>Teacher Remarks</Link>
      <Link to="/student/profile" className={`nav-link ${isActive('/student/profile') ? 'active' : ''}`}>My Profile</Link>
    </>
  )
}


const TeacherNav = () => {
  const location = useLocation()
  const isActive = (path) => location.pathname.startsWith(path)

  return (
    <>
      <Link to="/dashboard" className={`nav-link ${isActive('/dashboard') ? 'active' : ''}`}>Dashboard</Link>
      <Link to="/teacher/assignments" className={`nav-link ${isActive('/teacher/assignments') ? 'active' : ''}`}>Classes & Subjects</Link>
      <Link to="/teacher/audit-log" className={`nav-link ${isActive('/teacher/audit-log') ? 'active' : ''}`}>Grading Logs</Link>
      <Link to="/teacher/profile" className={`nav-link ${isActive('/teacher/profile') ? 'active' : ''}`}>Profile</Link>
    </>
  )
}


export default function Sidebar({ isOpen, onClose }) {
  const { user } = useAuth()
  const location = useLocation()

  const navItems = user?.role === 'STUDENT' ? <StudentNav /> : <TeacherNav />

  return (
    <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
      <div className="sidebar-header">
        <h2>Navigation</h2>
        <button className="close-btn" onClick={onClose}>
          ×
        </button>
      </div>
      <nav className="sidebar-nav">
        <div className="nav-section">
          {navItems}
        </div>
      </nav>
    </aside>
  )
}

