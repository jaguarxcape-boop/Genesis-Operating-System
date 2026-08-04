import React from 'react'
import { Activity, Clock } from 'lucide-react'

export default function RecentActivityWidget({ data = [] }) {
  if (!data || data.length === 0) return null

  return (
    <div className="dash-widget-card activity-card">
      <div className="widget-header">
        <div className="title-group">
          <Activity size={18} className="icon-purple" />
          <h3>Recent Workspace Activity</h3>
        </div>
      </div>

      <div className="activity-timeline">
        {data.map((item) => (
          <div key={item.id} className="timeline-row">
            <div className="timeline-dot" />
            <div className="timeline-info">
              <span className="text">{item.text}</span>
              <span className="meta">
                <Clock size={12} /> {item.timestamp} • {item.user_name}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
