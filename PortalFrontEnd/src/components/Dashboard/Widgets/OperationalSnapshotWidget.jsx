import React from 'react'
import {
  BookOpen, Users, PenTool, Clock, GraduationCap, Building2,
  Activity, Briefcase, CheckCircle2, Shield, DollarSign,
  TrendingUp, PieChart, Landmark, Coins, Wallet, CreditCard, Receipt
} from 'lucide-react'

const ICON_MAP = {
  BookOpen, Users, PenTool, Clock, GraduationCap, Building2,
  Activity, Briefcase, CheckCircle2, Shield, DollarSign,
  TrendingUp, PieChart, Landmark, Coins, Wallet, CreditCard, Receipt
}

export default function OperationalSnapshotWidget({ data = [] }) {
  if (!data || data.length === 0) return null

  return ( 
    <div className="dash-snapshot-grid">
      {data.map((metric) => {
        const IconComponent = ICON_MAP[metric.icon] || Activity
        return (
          <div key={metric.key} className={`snapshot-card color-${metric.color || 'blue'}`}>
            <div className="snapshot-card-header">
              <span className="label">{metric.label}</span>
              <div className="icon-wrap">
                <IconComponent size={18} />
              </div>
            </div>
            <div className="val">{metric.value}</div>
            <div className="sub">{metric.sub}</div>
          </div>
        )
      })}
    </div>
  )
}
