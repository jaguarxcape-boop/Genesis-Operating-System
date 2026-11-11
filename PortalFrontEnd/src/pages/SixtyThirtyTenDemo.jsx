import React from 'react';
import {
  Users, DollarSign, Activity, Clock, Mail,
} from 'lucide-react';
import {
  DashboardShell, Card, MetricCard, AccentButton, StatBadge, Highlight,
} from '../components/SixtyThirtyTen';

export default function SixtyThirtyTenDemo() {
  return (
    <DashboardShell
      sidebar={
        <nav className="st-flex st-flex-col st-gap-2 p-6">
          <div className="st-flex st-items-center st-gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-st-30-surface flex items-center justify-center border border-st-30-border">
              <Users size={20} color="#22d3ee" />
            </div>
            <span className="font-semibold tracking-tight">GenesisOs</span>
          </div>
          <div className="st-flex st-flex-col st-gap-1">
            {['Overview','Students','Finance','Attendance'].map((k, i) => (
              <a key={k} href="#" className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-st-text-secondary hover:bg-st-30-surface-raised hover:text-st-text-primary transition-colors border border-transparent hover:border-st-30-border-focus">
                {i===0&&<Activity size={18} strokeWidth={2} />}
                {i===1&&<Users size={18} strokeWidth={2} />}
                {i===2&&<DollarSign size={18} strokeWidth={2} />}
                {i===3&&<Clock size={18} strokeWidth={2} />}
                {k}
              </a>
            ))}
          </div>
        </nav>
      }
      header={
        <div className="st-flex st-items-center st-justify-between">
          <div>
            <h2 className="text-st-text-xl font-semibold">Dashboard</h2>
            <p className="text-st-text-muted text-st-text-sm">
              Institutional overview
            </p>
          </div>
          <div className="st-flex st-items-center st-gap-3">
            <AccentButton size="sm">Export Report</AccentButton>
          </div>
        </div>
      }
    >
      <div className="st-grid st-grid--4 mb-8">
        <MetricCard label="Total Enrolled" value="4,122" icon={Users} trend="+12.4%" trendDirection="up" accent />
        <MetricCard label="Total Revenue" value="GH₵ 842,000" icon={DollarSign} trend="+8.2%" trendDirection="up" accent />
        <MetricCard label="Attendance Rate" value="94.2%" icon={Activity} trend="+1.1%" trendDirection="up" />
        <MetricCard label="Terms Completed" value="3" icon={Clock} trend="Active" trendDirection="neutral" />
      </div>

      <div className="st-grid st-grid--2 mb-8">
        <Card className="st-card__inner--lg">
          <Card.Header>
            <Card.Title>Financial Overview</Card.Title>
            <Card.Subtitle>Monthly collection summary</Card.Subtitle>
          </Card.Header>
          <div className="st-flex st-items-center st-justify-between st-gap-4 mt-6">
            <div className="flex-1">
              <div className="text-st-text-sm font-medium text-st-text-muted uppercase tracking-wider mb-1">Net Position</div>
              <div className="text-st-text-3xl font-bold text-st-text-primary">GH₵ 312,500</div>
            </div>
            <Highlight><StatBadge accent>Positive</StatBadge></Highlight>
          </div>
        </Card>

        <Card className="st-card__inner--lg">
          <Card.Header>
            <Card.Title>Recent Activity</Card.Title>
            <Card.Subtitle>Latest institutional events</Card.Subtitle>
          </Card.Header>
          <div className="mt-6 space-y-4">
            {[
              { actor:'Admissions Office', action:'Enrolled 12 new students', time:'2h ago', icon:Users },
              { actor:'Finance Office', action:'Received GH₵ 48,000 payment', time:'5h ago', icon:DollarSign },
              { actor:'Registrar', action:'Updated term calendar', time:'1d ago', icon:Clock },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-3 p-3 rounded-lg border border-st-30-border hover:bg-st-30-surface-raised transition-colors">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-st-10-accent-soft text-st-10-accent-dark text-xs font-bold">
                  <item.icon size={14} strokeWidth={2} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-st-text-sm font-medium text-st-text-primary truncate">{item.action}</div>
                  <div className="flex items-center gap-1.5 text-st-text-xs text-st-text-muted">
                    <span>{item.actor}</span><span>•</span><span>{item.time}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card raised className="st-card__inner p-8">
        <div className="st-flex st-items-center st-justify-between sm:flex-row flex-col sm:items-start gap-4">
          <div>
            <h3 className="text-st-text-lg font-semibold text-st-text-primary">Ready to streamline your institution?</h3>
            <p className="text-st-text-secondary text-st-text-sm mt-1">Enable automated grade archival, real-time KPIs, and financial reconciliation today.</p>
          </div>
          <div className="st-flex st-items-center st-gap-3">
            <AccentButton>Get Started</AccentButton>
            <AccentButton ghost>Request a Demo</AccentButton>
          </div>
        </div>
      </Card>
    </DashboardShell>
  );
}
