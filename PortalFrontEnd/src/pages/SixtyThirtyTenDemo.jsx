import React from 'react';
import { Activity, Clock, DollarSign, Users } from 'lucide-react';
import {
  AccentButton, Card, DashboardShell, Highlight, MetricCard, StatBadge,
} from '../components/SixtyThirtyTen';

const navigation = [
  { label: 'Overview', icon: Activity },
  { label: 'Students', icon: Users },
  { label: 'Finance', icon: DollarSign },
  { label: 'Attendance', icon: Clock },
];

const activities = [
  { actor: 'Admissions Office', action: 'Enrolled 12 new students', time: '2h ago', icon: Users },
  { actor: 'Finance Office', action: 'Received GH₵48,000 payment', time: '5h ago', icon: DollarSign },
  { actor: 'Registrar', action: 'Updated term calendar', time: '1d ago', icon: Clock },
];

export default function SixtyThirtyTenDemo() {
  return (
    <DashboardShell
      sidebar={(
        <>
          <div className="st-demo-brand">
            <span className="st-demo-brand-mark" aria-hidden="true"><Users size={20} /></span>
            <span>GenesisOS</span>
          </div>
          <nav className="st-demo-nav" aria-label="Demo navigation">
            {navigation.map(({ label, icon: Icon }, index) => (
              <a key={label} className="st-demo-nav-link" href={`#${label.toLowerCase()}`} aria-current={index === 0 ? 'page' : undefined}>
                <Icon size={18} aria-hidden="true" />{label}
              </a>
            ))}
          </nav>
        </>
      )}
      header={(
        <div className="st-row st-row--between st-row--4" style={{ width: '100%' }}>
          <div>
            <h1 className="st-demo-page-title">Dashboard</h1>
            <p className="st-demo-eyebrow">Institutional overview</p>
          </div>
          <AccentButton size="sm">Export report</AccentButton>
        </div>
      )}
    >
      <section className="st-grid st-grid--4 st-section" aria-label="Institution metrics">
        <MetricCard label="Total enrolled" value="4,122" icon={Users} trend="12.4%" trendDirection="up" accent />
        <MetricCard label="Total revenue" value="GH₵842,000" icon={DollarSign} trend="8.2%" trendDirection="up" accent />
        <MetricCard label="Attendance rate" value="94.2%" icon={Activity} trend="1.1%" trendDirection="up" />
        <MetricCard label="Terms completed" value="3" icon={Clock} trend="Active" trendDirection="neutral" />
      </section>

      <section className="st-grid st-grid--2 st-section">
        <Card className="st-card__inner--lg">
          <Card.Header>
            <div><Card.Title>Financial overview</Card.Title><Card.Subtitle>Monthly collection summary</Card.Subtitle></div>
          </Card.Header>
          <div className="st-row st-row--between st-row--4">
            <div><p className="st-text-muted">Net position</p><strong className="st-metric__value">GH₵312,500</strong></div>
            <Highlight><StatBadge accent>Positive</StatBadge></Highlight>
          </div>
        </Card>

        <Card className="st-card__inner--lg">
          <Card.Header>
            <div><Card.Title>Recent activity</Card.Title><Card.Subtitle>Latest institutional events</Card.Subtitle></div>
          </Card.Header>
          <div>
            {activities.map(({ actor, action, time, icon: Icon }) => (
              <div className="st-demo-activity" key={action}>
                <span className="st-demo-activity-icon"><Icon size={16} aria-hidden="true" /></span>
                <div className="st-demo-activity-copy"><strong>{action}</strong><span>{actor} · {time}</span></div>
              </div>
            ))}
          </div>
        </Card>
      </section>

      <Card raised className="st-card__inner--lg">
        <div className="st-demo-cta">
          <div><h2 className="st-card__title">Ready to streamline your institution?</h2><p className="st-card__subtitle">Enable automated grade archival, real-time KPIs, and financial reconciliation today.</p></div>
          <div className="st-demo-actions"><AccentButton>Get started</AccentButton><AccentButton ghost>Request a demo</AccentButton></div>
        </div>
      </Card>
    </DashboardShell>
  );
}
