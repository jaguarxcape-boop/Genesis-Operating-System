import React from 'react'
import { Link } from 'react-router-dom'
import {
  CheckSquare, PenTool, BookOpen, FileText, AlertCircle, BarChart3,
  UserPlus, Calendar, DollarSign, FileSpreadsheet, PieChart, Users,
  Building2, Shield, Settings, Activity, Utensils, Package, User,
  HelpCircle, ChevronRight, Eye, Landmark, Receipt, Coins, TrendingUp
} from 'lucide-react'
import { PATHS } from '../../../routes/paths'

const ICON_MAP = {
  CheckSquare, PenTool, BookOpen, FileText, AlertCircle, BarChart3,
  UserPlus, Calendar, DollarSign, FileSpreadsheet, PieChart, Users,
  Building2, Shield, Settings, Activity, Utensils, Package, User,
  HelpCircle, Landmark, Receipt, Coins, TrendingUp
}

export default function QuickActionsWidget({ data = [], readOnly = false }) {
  if (!data || data.length === 0) return null

  // Map backend IDs to dynamic frontend paths to prevent route breakage
  const resolvePath = (action) => {
    switch (action.id) {
      case 'take_attendance':
        return PATHS.STAFF.ASSIGNMENTS; // Teachers select a class first
      case 'enter_grades':
        return PATHS.STAFF.ASSIGNMENTS; // Teachers select a class first
      case 'view_classes':
        return PATHS.STAFF.ASSIGNMENTS;
      case 'mock_exams':
        return PATHS.STAFF.MOCK_EXAMS;
      case 'assignment_deficits':
        return PATHS.STAFF.ASSIGNMENT_DEFICITS;
      case 'grading_monitor':
        return PATHS.STAFF.GRADING_MONITOR;
      case 'admissions_hub':
        return PATHS.STAFF.VP_ADMISSIONS;
      case 'school_calendar':
        return PATHS.ADMIN.END_CYCLE;
      case 'view_ledger':
      case 'cashier_tills':
      case 'fee_structure':
      case 'debtors_tracking':
      case 'adjustments':
      case 'financial_reports':
        return PATHS.ADMIN.FINANCE_BASE;
      case 'staff_directory':
        return PATHS.ADMIN.PEOPLE_BASE;
      case 'departments':
        return PATHS.ADMIN.DEPARTMENTS;
      case 'audit_logs':
        return PATHS.ADMIN.SECURITY_LOGS;
      case 'meal_log':
      case 'food_inventory':
        return PATHS.STAFF.PROFILE;
      case 'my_profile':
        return PATHS.STAFF.PROFILE;
      case 'help_hub':
        return PATHS.COMMON.FAQ;
      default:
        return action.path; // Fallback to whatever backend sent
    }
  }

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
          const targetPath = resolvePath(action)

          // Read-only: render as a navigable link (GET-safe) with visual distinction
          // Write mode: render as a fully interactive action tile
          return (
            <Link
              key={action.id}
              to={targetPath}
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
