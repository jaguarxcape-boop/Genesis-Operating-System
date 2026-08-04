import React from 'react'
import { Megaphone, Calendar, User } from 'lucide-react'

export default function AnnouncementsWidget({ data = [] }) {
  if (!data || data.length === 0) return null

  return (
    <div className="dash-widget-card announcements-card">
      <div className="widget-header">
        <div className="title-group">
          <Megaphone size={18} className="icon-blue" />
          <h3>Institutional Announcements</h3>
        </div>
      </div>

      <div className="announcements-list">
        {data.map((item) => (
          <div key={item.id} className="announcement-item">
            <div className="announcement-header">
              <span className="badge">{item.badge || 'CIRCULAR'}</span>
              <span className="date"><Calendar size={12} /> {item.date}</span>
            </div>
            <h4 className="title">{item.title}</h4>
            <p className="content">{item.content}</p>
            <span className="author"><User size={12} /> Issued by: {item.author}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
