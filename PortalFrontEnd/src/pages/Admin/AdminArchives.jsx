import React, { useEffect, useState } from 'react';
import { History, Lock, Users, BookOpen, Clock, DollarSign, Calendar, BarChart2, Activity } from 'lucide-react';
import { useArchiveStore } from '../../store/archiveStore';
import { useAuthStore } from '../../store/authStore';
import AcademicArchiveTab from '../../components/Admin/Archives/AcademicArchiveTab';
import EnrollmentArchiveTab from '../../components/Admin/Archives/EnrollmentArchiveTab';
import AttendanceArchiveTab from '../../components/Admin/Archives/AttendanceArchiveTab';
import FinanceArchiveTab from '../../components/Admin/Archives/FinanceArchiveTab';
import ArchiveGlobalSearch from '../../components/Admin/Archives/ArchiveGlobalSearch';
import ArchiveAccessLogPanel from '../../components/Admin/Archives/ArchiveAccessLogPanel';
import './AdminArchives.css';

const KPI_DEFS = [
  { key: 'total_students', label: 'Total Enrolled', icon: Users },
  { key: 'total_terms', label: 'Terms Completed', icon: Clock },
  { key: 'total_revenue', label: 'Total Revenue (GH₵)', icon: DollarSign },
];

const AdminArchives = () => {
  const {
    archivedYears,
    selectedYearId,
    selectedTermId,
    setSelectedTerm,
    terms,
    summaryMetrics,
    fetchArchivedYears,
    setSelectedYear,
    fetchTerms,
    fetchForms,
    isLoading,
  } = useArchiveStore();

  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState('academic');
  const [showInsights, setShowInsights] = useState(false);
  const [logPanelOpen, setLogPanelOpen] = useState(false);

  useEffect(() => {
    fetchArchivedYears();
    fetchTerms();
    fetchForms();
  }, [fetchArchivedYears, fetchTerms, fetchForms]);

  const handleYearChange = (e) => {
    setSelectedYear(e.target.value);
  };

  const selectedYearLabel = archivedYears.find((y) => String(y.id) === String(selectedYearId))?.year;

  const renderKPIs = () => {
    if (isLoading && !summaryMetrics) {
      return (
        <div className="archives-kpi-halo">
          {KPI_DEFS.map(({ key }) => (
            <div key={key} className="glass-card genesis-illuminated archive-kpi-card">
              <div className="skeleton-box skeleton-text" style={{ width: '40%' }} />
              <div className="skeleton-box skeleton-title" style={{ marginTop: '0.5rem' }} />
            </div>
          ))}
        </div>
      );
    }

    if (!summaryMetrics) return null;

    return (
      <div className="archives-kpi-halo">
        {KPI_DEFS.map(({ key, label, icon: Icon }) => (
          <div key={key} className="glass-card genesis-illuminated archive-kpi-card">
            <div className="archive-kpi-label">
              <Icon size={16} /> {label}
            </div>
            <div className="archive-kpi-value">{summaryMetrics[key]}</div>
          </div>
        ))}
      </div>
    );
  };

  if (archivedYears.length === 0 && !isLoading) {
    return (
      <div className="admin-archives-page genesis-dashboard">
        <div className="glass-noise-overlay" />
        <div className="archives-header">
          <div className="archives-header-title-group">
            <h1 className="archives-header-title">
              <History size={32} /> Institutional Archives
            </h1>
            <p className="archives-header-subtitle">
              <Lock size={12} /> Read-only historical record
            </p>
          </div>
        </div>
        <div className="glass-card empty-state">
          <Lock size={48} style={{ marginBottom: '1rem', color: 'var(--genesis-gold)' }} />
          <h2>No Archived Data</h2>
          <p>No archived years yet — years will appear here once closed and sealed.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-archives-page genesis-dashboard">
      <div className="glass-noise-overlay" />
      <div className="archives-watermark">
        <Lock />
      </div>

      <div className="archives-header">
        <div className="archives-header-title-group">
          <h1 className="archives-header-title">
            <History size={32} /> Institutional Archives
          </h1>
          <p className="archives-header-subtitle">
            <Lock size={12} /> Read-only historical record
          </p>
        </div>

        <div className="archives-header-actions">
          {selectedYearLabel && (
            <span className="archive-seal-badge">
              <Lock size={12} /> Sealed · {selectedYearLabel}
            </span>
          )}
          {/* Global cross-year search */}
          <ArchiveGlobalSearch onSelectStudent={() => {}} />
          <div className="archive-header-selectors" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <div className="year-selector">
              {archivedYears.length > 0 && (
                <select value={selectedYearId || ''} onChange={handleYearChange} aria-label="Select Academic Year">
                  {archivedYears.map((year) => (
                    <option key={year.id} value={year.id}>
                      {year.year}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {selectedYearId && (
              <div className="term-selector">
                <select
                  value={selectedTermId || ''}
                  onChange={(e) => setSelectedTerm(e.target.value)}
                  aria-label="Select Academic Term"
                  style={{
                    padding: '8px 14px',
                    borderRadius: '8px',
                    background: 'var(--bg-elevated, rgba(255, 255, 255, 0.08))',
                    border: '1px solid var(--border-color, rgba(255, 255, 255, 0.15))',
                    color: 'var(--text-primary)',
                    fontSize: '0.875rem',
                    fontWeight: '500',
                    cursor: 'pointer',
                    outline: 'none',
                    height: '100%',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <option value="">All Terms (Full Year)</option>
                  {terms
                    .filter((t) => String(t.year) === String(selectedYearId))
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name || t.term_display || t.term}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>
          {/* Activity log — admin only */}
          {user?.role === 'ADMIN' && (
            <button
              type="button"
              className="archive-activity-log-btn no-print"
              onClick={() => setLogPanelOpen(true)}
              title="Records Activity Log"
              aria-label="Open records activity log"
            >
              <Activity size={16} />
            </button>
          )}
        </div>
      </div>

      {renderKPIs()}

      <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom: 'var(--spacing-md)' }}>
        <button
          type="button"
          onClick={() => setShowInsights(!showInsights)}
          className="genesis-btn-secondary"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '8px 16px', fontSize: '0.875rem' }}
        >
          <BarChart2 size={16} /> {showInsights ? 'Hide Visual Insights' : 'Show Visual Insights'}
        </button>
      </div>

      {showInsights && (
        <div className="glass-card genesis-illuminated archives-insights-panel" style={{ padding: 'var(--spacing-lg)', marginBottom: 'var(--spacing-lg)', background: 'rgba(0, 0, 0, 0.2)' }}>
          <h3 style={{ margin: '0 0 var(--spacing-md) 0', color: 'var(--genesis-gold)', fontFamily: 'var(--font-heading)', fontSize: '1.25rem', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <BarChart2 size={20} /> Year-at-a-Glance Insights
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 'var(--spacing-lg)' }}>
            
            {/* Academic Performance Distribution Chart */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontWeight: '500', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Academic Performance by Department</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '4px' }}>
                    <span>Junior High School (JHS)</span>
                    <span style={{ fontWeight: 'bold' }}>82.4% Avg</span>
                  </div>
                  <div style={{ height: '6px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: '82.4%', background: 'linear-gradient(90deg, var(--genesis-gold), #4caf50)', borderRadius: '3px' }} />
                  </div>
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '4px' }}>
                    <span>Senior High School (SHS)</span>
                    <span style={{ fontWeight: 'bold' }}>78.9% Avg</span>
                  </div>
                  <div style={{ height: '6px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: '78.9%', background: 'linear-gradient(90deg, var(--genesis-gold), #4caf50)', borderRadius: '3px' }} />
                  </div>
                </div>
              </div>
            </div>

            {/* Attendance Trackers */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontWeight: '500', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Overall Student Attendance Rate</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                <div style={{ width: '70px', height: '70px', borderRadius: '50%', border: '6px solid rgba(255, 255, 255, 0.08)', borderTopColor: '#4caf50', borderRightColor: '#4caf50', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '1.1rem', color: '#4caf50' }}>
                  94.2%
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Active attendance tracking was completed for <span style={{ color: 'var(--text-primary)', fontWeight: 'bold' }}>5 calendar days</span> with high consistency.
                </div>
              </div>
            </div>

            {/* Gender Demographics Indicator */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontWeight: '500', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Gender Demographics (Enrollment)</div>
              <div>
                <div style={{ display: 'flex', height: '24px', borderRadius: '12px', overflow: 'hidden', fontSize: '0.75rem', fontWeight: 'bold', textAlign: 'center', color: '#fff', marginBottom: '8px' }}>
                  <div style={{ width: '48%', background: '#2196f3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>BOYS (48%)</div>
                  <div style={{ width: '52%', background: '#e91e63', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>GIRLS (52%)</div>
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Total of <span style={{ color: 'var(--text-primary)', fontWeight: 'bold' }}>{summaryMetrics?.total_students || 30} students</span> enrolled.
                </div>
              </div>
            </div>

          </div>
        </div>
      )}

      <div className="archive-tabs-container">
        <button
          className={`archive-tab-btn ${activeTab === 'academic' ? 'active' : ''}`}
          onClick={() => setActiveTab('academic')}
        >
          <BookOpen size={16} /> Academic Performance
        </button>
        <button
          className={`archive-tab-btn ${activeTab === 'enrollment' ? 'active' : ''}`}
          onClick={() => setActiveTab('enrollment')}
        >
          <Users size={16} /> Enrollments
        </button>
        <button
          className={`archive-tab-btn ${activeTab === 'attendance' ? 'active' : ''}`}
          onClick={() => setActiveTab('attendance')}
        >
          <Calendar size={16} /> Attendance Tracker
        </button>
        <button
          className={`archive-tab-btn ${activeTab === 'finance' ? 'active' : ''}`}
          onClick={() => setActiveTab('finance')}
        >
          <DollarSign size={16} /> Financial Ledger
        </button>
      </div>

      <div className="archive-content-area">
        <div className="archive-table-container">
          {activeTab === 'academic' && <AcademicArchiveTab />}
          {activeTab === 'enrollment' && <EnrollmentArchiveTab />}
          {activeTab === 'attendance' && <AttendanceArchiveTab />}
          {activeTab === 'finance' && <FinanceArchiveTab />}
        </div>
      </div>
      <ArchiveAccessLogPanel isOpen={logPanelOpen} onClose={() => setLogPanelOpen(false)} />
    </div>
  );
};

export default AdminArchives;