import React from 'react'
import { AlertTriangle } from 'lucide-react'

export default function AlertsWidget({ data = [] }) {
  if (!data || data.length === 0) return null

  return (
    <div className="dash-widget-card alerts-card">
      <div className="widget-header">
        <div className="title-group">
          <AlertTriangle size={18} className="icon-red" />
          <h3>System & Operational Alerts</h3>
        </div>
      </div>

      <div className="alerts-list">
         
        {data.map((alert) => (
          <div key={alert.id} className={`alert-banner severity-${alert.severity?.toLowerCase()}`}>
            <AlertTriangle size={16} />
            <span>{alert.message}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
