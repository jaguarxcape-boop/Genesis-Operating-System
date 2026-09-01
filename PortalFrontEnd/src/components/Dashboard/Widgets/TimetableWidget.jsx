import React from 'react'
import { Clock, CheckCircle2 } from 'lucide-react'

export default function TimetableWidget({ data }) {
  if (!data) return null

  // If there's a message (like weekend or free schedule), show an empty state.
  if (data.message) {
    return (
      <div className="dash-widget-card timetable-card">
        <div className="widget-header">
          <div className="title-group">
            <Clock size={18} className="icon-blue" />
            <h3>My Day at a Glance</h3>
          </div>
        </div> 
        <div className="empty-state-card" style={{ textAlign: 'center', padding: '30px 20px', color: '#94a3b8' }}>
          <CheckCircle2 size={32} className="icon-emerald" style={{ opacity: 0.5, marginBottom: '10px' }} />
          <p style={{ margin: 0 }}>{data.message}</p>
        </div>
      </div>
    )
  }

  const { now, next, schedule } = data

  return (
    <div className="dash-widget-card timetable-card">
      <div className="widget-header">
        <div className="title-group">
          <Clock size={18} className="icon-blue" />
          <h3>My Day at a Glance</h3>
        </div>
      </div>

      <div className="timetable-focus-container">
        {/* Right Now */}
        <div className="focus-block now-block">
          <div className="focus-label">
            <span className="live-dot" /> RIGHT NOW
          </div>
          {now ? (
            <div className="focus-content">
              <h4>{now.form} - {now.subject}</h4>
              <p>{now.start} &mdash; {now.end}</p>
            </div>
          ) : (
            <div className="focus-content empty">
              <p>No class currently scheduled.</p>
            </div>
          )}
        </div>

        {/* Up Next */}
        <div className="focus-block next-block">
          <div className="focus-label">UP NEXT</div>
          {next ? (
            <div className="focus-content">
              <h4>{next.form} - {next.subject}</h4>
              <p>{next.start} &mdash; {next.end}</p>
            </div>
          ) : (
            <div className="focus-content empty">
              <p>No more classes today.</p>
            </div>
          )}
        </div>
      </div>

      {/* Full Schedule List */}
      <div className="timetable-list">
        <div className="list-header">Full Schedule</div>
        <div className="timeline-wrapper">
          {schedule.map((item, idx) => (
            <div key={item.id} className={`timeline-item ${item.is_past ? 'past' : ''} ${item.is_now ? 'active' : ''}`}>
              <div className="time-col">
                <span className="start">{item.start}</span>
              </div>
              <div className="line-col">
                <div className="dot" />
                {idx < schedule.length - 1 && <div className="line" />}
              </div>
              <div className="details-col">
                <h5>{item.form}</h5>
                <p>{item.subject}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
