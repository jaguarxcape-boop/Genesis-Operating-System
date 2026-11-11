import React from 'react';

/**
 * DashboardShell — the 60% deep-dark layout container.
 * Wraps a sidebar, sticky header, and main content area.
 */
export default function DashboardShell({
  sidebar,
  header,
  children,
  className = '',
}) {
  return (
    <div className="st-shell">
      <div className="st-dashboard">
        <aside className="st-sidebar">{sidebar}</aside>
        <header className="st-dashboard-header">{header}</header>
        <main className="st-dashboard-main">
          <div className="st-container">{children}</div>
        </main>
      </div>
      {/* Ambient 10% accent glow orbs behind the shell */}
      <div className="st-glow-orb st-glow-orb--accent" style={{ top: '-80px', right: '-120px' }} aria-hidden="true" />
      <div
        className="st-glow-orb st-glow-orb--accent"
        style={{ bottom: '-60px', left: '-100px', opacity: 0.2 }}
        aria-hidden="true"
      />
    </div>
  );
}
