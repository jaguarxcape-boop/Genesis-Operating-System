import React, { useEffect, useState } from 'react'
import { apiGet } from '../../api/auth/client'
import HeroWidget from '../../components/Dashboard/Widgets/HeroWidget'
import PrioritiesWidget from '../../components/Dashboard/Widgets/PrioritiesWidget'
import OperationalSnapshotWidget from '../../components/Dashboard/Widgets/OperationalSnapshotWidget'
import TaskCenterWidget from '../../components/Dashboard/Widgets/TaskCenterWidget'
import AlertsWidget from '../../components/Dashboard/Widgets/AlertsWidget'
import RecentActivityWidget from '../../components/Dashboard/Widgets/RecentActivityWidget'
import AnnouncementsWidget from '../../components/Dashboard/Widgets/AnnouncementsWidget'
import QuickActionsWidget from '../../components/Dashboard/Widgets/QuickActionsWidget'

import './UniversalWorkspaceDashboard.css'

export default function UniversalWorkspaceDashboard() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        setLoading(true)
        const res = await apiGet('/dashboard/')
        setData(res)
      } catch (err) {
        setError(err?.message || 'Failed to load workspace dashboard.')
      } finally {
        setLoading(false)
      }
    }
    fetchDashboard()
  }, [])

  if (loading) {
    return (
      <div className="dash-loading-screen">
        <div className="dash-spinner" />
        <p>Initializing Operational Workspace Command Center...</p>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="dash-error-screen">
        <h2>Unable to load Operational Workspace</h2>
        <p>{error || 'No workspace data returned.'}</p>
        <button onClick={() => window.location.reload()}>Retry Session</button>
      </div>
    )
  }

  const widgets = data.widgets || {}
  const permissions = data.permissions || { can_write: false, can_approve: false, can_export: true, read_only: true }

  return (
    <div className="universal-workspace-dashboard fade-in">
      {/* 1. HERO SECTION (Who am I?) */}
      <HeroWidget data={widgets.hero} readOnly={permissions.read_only} />

      {/* 2. ALERTS SECTION (Critical Warnings) */}
      <AlertsWidget data={widgets.alerts} />

      {/* 3. PRIORITIES SECTION (What requires my attention today?) */}
      <PrioritiesWidget data={widgets.priorities} readOnly={permissions.read_only} />

      {/* 4. OPERATIONAL SNAPSHOT (What work am I responsible for today?) */}
      <section className="workspace-section">
        <h3 className="section-title">Operational Snapshot KPIs</h3>
        <OperationalSnapshotWidget data={widgets.snapshot} />
      </section>

      {/* 5. MAIN WORKSPACE GRID */}
      <div className="workspace-two-col-grid">
        {/* Left Column: Tasks & Quick Actions */}
        <div className="col-main">
          <TaskCenterWidget data={widgets.tasks} readOnly={permissions.read_only} />
          <QuickActionsWidget data={widgets.quick_actions} readOnly={permissions.read_only} />
        </div>

        {/* Right Column: Activity Feed & Announcements */}
        <div className="col-side">
          <RecentActivityWidget data={widgets.activity} />
          <AnnouncementsWidget data={widgets.announcements} />
        </div>
      </div>
    </div>
  )
}
