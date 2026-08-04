import React from 'react'
import { Link } from 'react-router-dom'
import {
  CheckSquare, PenTool, BookOpen, FileText, AlertCircle, BarChart3,
  UserPlus, Calendar, DollarSign, FileSpreadsheet, PieChart, Users,
  Building2, Shield, Settings, Activity, Utensils, Package, User,
  HelpCircle, ChevronRight, Eye
} from 'lucide-react'

const ICON_MAP = {
  CheckSquare, PenTool, BookOpen, FileText, AlertCircle, BarChart3,
  UserPlus, Calendar, DollarSign, FileSpreadsheet, PieChart, Users,
  Building2, Shield, Settings, Activity, Utensils, Package, User,
  HelpCircle
}

export default function QuickActionsWidget({ data = [], readOnly = false }) {
  if (!data || data.length === 0) return null

  return (
    <div className="dash-widget-card quick-actions-card">
      <div className="widget-header">
        <div className="title-group">
          <ChevronRight size={18} className="icon-emerald" />
          <h3>{readOnly ? 'Quick Navigation' : 'Operational Quick Actions'}</h3>
        </div>
        {readOnly && (
          <span className="readonly-badge">
            <Eye size={12} /> View Only
          </span>
        )}
      </div>

      <div className="quick-actions-grid">
        {data.map((action) => {
          const IconComponent = ICON_MAP[action.icon] || ChevronRight

          // Read-only: render as a navigable link (GET-safe) with visual distinction
          // Write mode: render as a fully interactive action tile
          return (
            <Link
              key={action.id}
              to={action.path}
              className={`action-btn-tile ${readOnly ? 'action-btn-tile--readonly' : ''}`}
              title={readOnly ? `View: ${action.label}` : action.label}
            >
              <div className="tile-icon">
                <IconComponent size={18} />
              </div>
              <span className="tile-label">{action.label}</span>
              {readOnly
                ? <Eye size={14} className="tile-arrow" style={{ opacity: 0.5 }} />
                : <ChevronRight size={14} className="tile-arrow" />
              }
            </Link>
          )
        })}
      </div>
    </div>
  )
}
