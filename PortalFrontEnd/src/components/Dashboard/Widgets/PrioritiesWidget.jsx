import React from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, CheckCircle2, ChevronRight, Zap, Eye } from 'lucide-react'

export default function PrioritiesWidget({ data = [], readOnly = false }) {
  if (!data || data.length === 0) return null

  return (
    <div className="dash-widget-card priorities-card">
      <div className="widget-header">
        <div className="title-group">
          <Zap size={18} className="icon-amber" />
          <h3>Today's Priorities</h3>
        </div>
        <div className="widget-header-right">
          {readOnly && (
            <span className="readonly-badge">
              <Eye size={12} /> View Only
            </span>
          )}
          <span className="priority-count-badge">{data.length} Items</span>
        </div>
      </div>

      <div className="priorities-list">
        {data.map((item) => (
          <div key={item.id} className={`priority-item urgency-${item.urgency?.toLowerCase()}`}>
            <div className="priority-icon">
              {item.urgency === 'HIGH' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
            </div>
            <div className="priority-content">
              <h4 className="title">{item.title}</h4>
              <p className="desc">{item.description}</p>
            </div>
            {/* Action button only shown when the user has write permissions */}
            {!readOnly && item.action_path && (
              <Link to={item.action_path} className="priority-action-btn">
                <span>{item.action_label || 'Take Action'}</span>
                <ChevronRight size={14} />
              </Link>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
