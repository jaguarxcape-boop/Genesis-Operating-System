import React, { useState, useEffect } from 'react'
import { useAuth } from '../../hooks/useAuth'
import Navbar from './Navbar'
import Sidebar from './Sidebar'
import './Layout.css'

export default function Layout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { user } = useAuth()

  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen)
  }

  const closeSidebar = () => {
    setSidebarOpen(false)
  }

  // Close sidebar on route change or resize
  useEffect(() => {
    setSidebarOpen(false)
  }, [user])

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 1024) {
        setSidebarOpen(false)
      }
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  return (
    <div className="layout">
      <Navbar onToggleSidebar={toggleSidebar} />
      <div className="layout-body">
        {user?.role !== 'STUDENT' && (
          <Sidebar isOpen={sidebarOpen} onClose={closeSidebar} />
        )}
        <main className={`layout-main ${user?.role === 'STUDENT' ? 'full-width' : ''}`}>
          {children}
        </main>
      </div>
    </div>
  )
}


