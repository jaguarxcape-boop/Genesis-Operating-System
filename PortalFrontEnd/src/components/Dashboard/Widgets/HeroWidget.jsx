import React from 'react'
import { CalendarDays, Layers, Shield, Clock, Building2, Eye } from 'lucide-react'

export default function HeroWidget({ data, readOnly = false }) {
  if (!data) return null

  return (
    <div className="dash-hero-widget">
      <div className="hero-main-info">
        <div className="hero-badge-row">
          {data.workspace_label && (
            <div className="hero-badge">
              <Building2 size={12} />
              <span>{data.workspace_label}</span>
            </div>
          )}
          {readOnly && (
            <div
              className="hero-badge hero-badge--readonly"
              title="Staff placed in this division without custom permissions have view-only access. An administrator can assign roles (e.g. Bursar, Cashier, Accountant) for full transaction access."
            >
              <Eye size={12} />
              <span>View-Only Access (No Roles Assigned)</span>
            </div>
          )}
        </div>
        <h1 className="hero-title">
          Welcome back, {data.full_name || 'Staff Member'}
        </h1>
        <p className="hero-subtitle">
          {data.position} • {data.department} Division • Supervisor: <strong>{data.supervisor}</strong>
        </p>
      </div>

      <div className="hero-meta-group">
         
        <div className="hero-meta-pill">
          <CalendarDays size={14} />
          <span>Session: <strong>{data.active_year}</strong></span>
        </div>
        <div className="hero-meta-pill">
          <Layers size={14} />
          <span>Term: <strong>{data.active_term}</strong></span>
        </div>
        <div className="hero-meta-pill time">
          <Clock size={14} />
          <span>{data.current_date} • {data.current_time}</span>
        </div>
      </div>
    </div>
  )
}
