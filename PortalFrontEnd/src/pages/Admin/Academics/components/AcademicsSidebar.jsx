import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, X, Map, Building2, RefreshCcw } from 'lucide-react';
import { PATHS } from '../../../../routes/paths';

export default function AcademicsSidebar({
  activeTab,
  setActiveTab,
  sidebarOpen,
  setSidebarOpen,
  canManageCalendar,
  canManageCurriculum,
  resetSelections
}) {
  const navigate = useNavigate();

  return (
    <aside className={`academics-sidebar ${sidebarOpen ? 'open' : ''}`}>
      <div className="sidebar-brand">
        <ShieldCheck size={20} className="u-text-cyan-400" />
        <span>GOVERNANCE</span>
        <button
          type="button"
          className="sidebar-close-btn"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close academics navigation"
        >
          <X size={16} />
        </button>
      </div>

      <nav className="sidebar-nav-group">
        {canManageCalendar && (
          <button
            className={`sidebar-nav-item ${activeTab === 'years' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('years');
              resetSelections('years');
              setSidebarOpen(false);
            }}
          >
            <Map size={18} />
            <span>Sessions</span>
          </button>
        )}

        {canManageCurriculum && (
          <button
            className={`sidebar-nav-item ${activeTab === 'depts' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('depts');
              resetSelections('depts');
              setSidebarOpen(false);
            }}
          >
            <Building2 size={18} />
            <span>Departments</span>
          </button>
        )}

        {(canManageCalendar || canManageCurriculum) && (
          <div className="sidebar-divider u-my-2" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }} />
        )}

        {canManageCalendar && (
          <button
            className="sidebar-nav-item lifecycle-nav-btn"
            onClick={() => navigate(PATHS.ADMIN.END_CYCLE)}
            style={{ color: 'var(--accent-gold)' }}
          >
            <RefreshCcw size={18} />
            <span>Academic Lifecycle</span>
          </button>
        )}
      </nav>

      <div className="sidebar-footer-info">
        <div className="footer-status">
          <div className="status-dot active" />
          <span>Synchronized</span>
        </div>
      </div>
    </aside>
  );
}
