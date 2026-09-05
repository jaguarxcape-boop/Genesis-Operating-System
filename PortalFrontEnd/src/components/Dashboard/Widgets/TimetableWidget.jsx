import React from 'react'
import {
  Clock, CheckCircle2, Landmark,
  Smartphone, Banknote, Building2, Receipt, Users,
  FileSpreadsheet, Layers
} from 'lucide-react'

export default function TimetableWidget({ data }) {
  if (!data) return null

  // Dedicated View for Finance / Bursary Operations
  if (data.type === 'FINANCE_OPERATIONS') {
    const {
      title, cash_collected, momo_collected, bank_collected,
      total_inflow, open_tills, my_session_active, my_session_number,
      recent_payments, message
    } = data

    const badgeLabel = my_session_active
      ? `My Till: #${my_session_number}`
      : (open_tills > 0 ? `${open_tills} Till(s) Open` : 'Tills Reconciled')
    const badgeActive = my_session_active || open_tills > 0

    return (
      <div className="dash-widget-card timetable-card finance-operations-card">
        <div className="widget-header">
          <div className="title-group">
            <Landmark size={18} className="icon-emerald" />
            <h3>{title || "Today's Inflow & Till Register"}</h3>
          </div>
          <span className={`till-status-badge ${badgeActive ? 'till-status-badge--open' : 'till-status-badge--idle'}`}>
            <span className="live-dot" style={{ backgroundColor: badgeActive ? '#10b981' : '#94a3b8' }} />
            {badgeLabel}
          </span>
        </div>

        {/* Total Inflow Hero Display */}
        <div className="finance-inflow-hero">
          <div className="inflow-hero-label">Total Inflow Received Today</div>
          <div className="inflow-hero-val">{total_inflow || 'GH₵ 0.00'}</div>
          
          <div className="finance-channels-grid">
            <div className="channel-pill channel-cash">
              <Banknote size={14} />
              <div className="channel-text">
                <span className="channel-name">Cash</span>
                <span className="channel-amount">{cash_collected || 'GH₵ 0.00'}</span>
              </div>
            </div>
            <div className="channel-pill channel-momo">
              <Smartphone size={14} />
              <div className="channel-text">
                <span className="channel-name">MoMo</span>
                <span className="channel-amount">{momo_collected || 'GH₵ 0.00'}</span>
              </div>
            </div>
            <div className="channel-pill channel-bank">
              <Building2 size={14} />
              <div className="channel-text">
                <span className="channel-name">Bank</span>
                <span className="channel-amount">{bank_collected || 'GH₵ 0.00'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Live Collections Stream */}
        <div className="finance-stream-container">
          <div className="list-header">
            <div className="stream-title-group">
              <Receipt size={14} className="icon-blue" />
              <span>Today's Receipts Stream</span>
            </div>
            {recent_payments?.length > 0 && (
              <span className="stream-count">{recent_payments.length} latest</span>
            )}
          </div>

          {recent_payments && recent_payments.length > 0 ? (
            <div className="finance-stream-list">
              {recent_payments.map((p) => (
                <div key={p.id} className="stream-item">
                  <div className="stream-item-left">
                    <div className="stream-item-name">{p.student_name}</div>
                    <div className="stream-item-meta">
                      <span className="stream-rcpt">#{p.receipt_number}</span>
                      <span className="stream-method-tag">{p.method}</span>
                    </div>
                  </div>
                  <div className="stream-item-right">
                    <div className="stream-item-amt">{p.amount}</div>
                    {p.time && <div className="stream-item-time">{p.time}</div>}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state-card" style={{ textAlign: 'center', padding: '24px 16px', color: '#94a3b8' }}>
              <Receipt size={28} className="icon-emerald" style={{ opacity: 0.4, marginBottom: '8px' }} />
              <p style={{ margin: 0, fontSize: '0.85rem' }}>
                {message || "No customer receipts processed yet today."}
              </p>
            </div>
          )}
        </div>
      </div>
    )
  }

  // Dedicated View for Student Accounts & Ledgers Operations
  if (data.type === 'FINANCE_STUDENT_ACCOUNTS') {
    const {
      title, pending_waivers, active_debtors, total_arrears,
      recent_adjustments, message
    } = data

    return (
      <div className="dash-widget-card timetable-card finance-operations-card">
        <div className="widget-header">
          <div className="title-group">
            <Receipt size={18} className="icon-blue" />
            <h3>{title || "Student Accounts & Adjustments Monitor"}</h3>
          </div>
          <span className={`till-status-badge ${pending_waivers > 0 ? 'till-status-badge--open' : 'till-status-badge--idle'}`}>
            <span className="live-dot" style={{ backgroundColor: pending_waivers > 0 ? '#f59e0b' : '#10b981' }} />
            {pending_waivers > 0 ? `${pending_waivers} Waiver(s) Pending` : 'Ledgers Current'}
          </span>
        </div>

        {/* Total Arrears Hero Display */}
        <div className="finance-inflow-hero">
          <div className="inflow-hero-label">Total Outstanding Arrears</div>
          <div className="inflow-hero-val" style={{ color: '#ef4444' }}>{total_arrears || 'GH₵ 0.00'}</div>
          
          <div className="finance-channels-grid">
            <div className="channel-pill channel-cash">
              <Users size={14} />
              <div className="channel-text">
                <span className="channel-name">Debtors</span>
                <span className="channel-amount">{active_debtors || 0} Learners</span>
              </div>
            </div>
            <div className="channel-pill channel-momo">
              <Receipt size={14} />
              <div className="channel-text">
                <span className="channel-name">Waivers</span>
                <span className="channel-amount">{pending_waivers || 0} Pending</span>
              </div>
            </div>
            <div className="channel-pill channel-bank">
              <CheckCircle2 size={14} />
              <div className="channel-text">
                <span className="channel-name">Status</span>
                <span className="channel-amount">Active</span>
              </div>
            </div>
          </div>
        </div>

        {/* Live Adjustments & Waivers Stream */}
        <div className="finance-stream-container">
          <div className="list-header">
            <div className="stream-title-group">
              <Receipt size={14} className="icon-blue" />
              <span>Recent Adjustments & Waivers</span>
            </div>
            {recent_adjustments?.length > 0 && (
              <span className="stream-count">{recent_adjustments.length} latest</span>
            )}
          </div>

          {recent_adjustments && recent_adjustments.length > 0 ? (
            <div className="finance-stream-list">
              {recent_adjustments.map((a) => (
                <div key={a.id} className="stream-item">
                  <div className="stream-item-left">
                    <div className="stream-item-name">{a.student_name}</div>
                    <div className="stream-item-meta">
                      <span className="stream-rcpt">#{a.adjustment_number}</span>
                      <span className="stream-method-tag" style={{
                        background: a.status === 'PENDING_APPROVAL' ? 'rgba(245, 158, 11, 0.15)' :
                                    a.status === 'APPROVED' || a.status === 'APPLIED' ? 'rgba(34, 197, 94, 0.15)' :
                                    'rgba(148, 163, 184, 0.15)',
                        color: a.status === 'PENDING_APPROVAL' ? '#f59e0b' :
                               a.status === 'APPROVED' || a.status === 'APPLIED' ? '#22c55e' :
                               '#94a3b8'
                      }}>
                        {a.status_label || a.type}
                      </span>
                    </div>
                  </div>
                  <div className="stream-item-right">
                    <div className="stream-item-amt">{a.amount}</div>
                    {a.time && <div className="stream-item-time">{a.time}</div>}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state-card" style={{ textAlign: 'center', padding: '24px 16px', color: '#94a3b8' }}>
              <Receipt size={28} className="icon-emerald" style={{ opacity: 0.4, marginBottom: '8px' }} />
              <p style={{ margin: 0, fontSize: '0.85rem' }}>
                {message || "No adjustment or waiver requests on file."}
              </p>
            </div>
          )}
        </div>
      </div>
    )
  }

  // Dedicated View for Fee Structures & Billing Operations
  if (data.type === 'FINANCE_BILLING') {
    const {
      title, fee_structures, fee_categories, total_charges,
      recent_charges, message
    } = data

    return (
      <div className="dash-widget-card timetable-card finance-operations-card">
        <div className="widget-header">
          <div className="title-group">
            <FileSpreadsheet size={18} className="icon-blue" />
            <h3>{title || "Fee Structures & Billing Monitor"}</h3>
          </div>
          <span className={`till-status-badge ${fee_structures > 0 ? 'till-status-badge--open' : 'till-status-badge--idle'}`}>
            <span className="live-dot" style={{ backgroundColor: fee_structures > 0 ? '#10b981' : '#f59e0b' }} />
            {fee_structures > 0 ? `${fee_structures} Structure(s) Defined` : 'No Structures'}
          </span>
        </div>

        {/* Total Charges Hero Display */}
        <div className="finance-inflow-hero">
          <div className="inflow-hero-label">Total Student Charges Generated</div>
          <div className="inflow-hero-val" style={{ color: '#00d2ff' }}>{total_charges || 0} Charges</div>
          
          <div className="finance-channels-grid">
            <div className="channel-pill channel-cash">
              <FileSpreadsheet size={14} />
              <div className="channel-text">
                <span className="channel-name">Structures</span>
                <span className="channel-amount">{fee_structures || 0} Active</span>
              </div>
            </div>
            <div className="channel-pill channel-momo">
              <Layers size={14} />
              <div className="channel-text">
                <span className="channel-name">Categories</span>
                <span className="channel-amount">{fee_categories || 0} Active</span>
              </div>
            </div>
            <div className="channel-pill channel-bank">
              <CheckCircle2 size={14} />
              <div className="channel-text">
                <span className="channel-name">Status</span>
                <span className="channel-amount">{total_charges > 0 ? 'Billed' : 'Pending'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Live Recent Charges Stream */}
        <div className="finance-stream-container">
          <div className="list-header">
            <div className="stream-title-group">
              <Receipt size={14} className="icon-blue" />
              <span>Recent Charges Generated</span>
            </div>
            {recent_charges?.length > 0 && (
              <span className="stream-count">{recent_charges.length} latest</span>
            )}
          </div>

          {recent_charges && recent_charges.length > 0 ? (
            <div className="finance-stream-list">
              {recent_charges.map((c) => (
                <div key={c.id} className="stream-item">
                  <div className="stream-item-left">
                    <div className="stream-item-name">{c.student_name}</div>
                    <div className="stream-item-meta">
                      <span className="stream-rcpt">{c.category}</span>
                      <span className="stream-method-tag" style={{
                        background: c.status === 'PAID' ? 'rgba(34, 197, 94, 0.15)' :
                                    c.status === 'PARTIALLY_PAID' ? 'rgba(59, 130, 246, 0.15)' :
                                    'rgba(245, 158, 11, 0.15)',
                        color: c.status === 'PAID' ? '#22c55e' :
                               c.status === 'PARTIALLY_PAID' ? '#3b82f6' :
                               '#f59e0b'
                      }}>
                        {c.status_label || c.status}
                      </span>
                    </div>
                  </div>
                  <div className="stream-item-right">
                    <div className="stream-item-amt">{c.amount}</div>
                    {c.time && <div className="stream-item-time">{c.time}</div>}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state-card" style={{ textAlign: 'center', padding: '24px 16px', color: '#94a3b8' }}>
              <FileSpreadsheet size={28} className="icon-emerald" style={{ opacity: 0.4, marginBottom: '8px' }} />
              <p style={{ margin: 0, fontSize: '0.85rem' }}>
                {message || "No fee structures or charges have been created yet."}
              </p>
            </div>
          )}
        </div>
      </div>
    )
  }

  // If there's a message (like weekend or free schedule for teaching staff), show an empty state.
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

  const { now, next, schedule = [] } = data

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
              <p>{now.start} &mdash; {now.end}{now.room ? ` · ${now.room}` : ''}</p>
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
              <p>{next.start} &mdash; {next.end}{next.room ? ` · ${next.room}` : ''}</p>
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
        <div className="list-header">Today's Schedule <span>{schedule.length} lessons</span></div>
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
                <p>{item.subject}{item.room ? ` · ${item.room}` : ''}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
