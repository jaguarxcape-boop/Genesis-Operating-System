import React from 'react';
import { Calendar, Map, Zap, BookOpen, Check, Edit2, Plus, Settings } from 'lucide-react';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { formatDate, getTermStatusLabel } from '../utils/academicsUtils';

export default function SessionsView({
  data,
  focusTermId,
  selectedYearId,
  setSelectedYearId,
  setSelectedTermId,
  handleEnsureNextAcademicYear,
  ensuringNextYear,
  handleEdit,
  openAddModal
}) {
  if (selectedYearId) return null; // TermDashboardView handles the drill-down

  if (data.years.length === 0) {
    return (
      <div className="empty-state-academics">
        <p>No academic sessions identified in the governance ledger.</p>
        {openAddModal && (
          <PremiumButton
            variant="primary"
            size="sm"
            onClick={() => openAddModal('year')}
            className="u-mt-4"
          >
            <Plus size={14} className="u-mr-1" /> Add Academic Year
          </PremiumButton>
        )}
      </div>
    );
  }

  const activeYears = data.years.filter(y => y.is_active);
  const pastYears = data.years.filter(y => !y.is_active);

  const activeTerm = data.terms.find(t => t.id === focusTermId) || null;
  const isThirdTerm = activeTerm && (() => {
    const candidates = [
      activeTerm?.term,
      activeTerm?.term_code,
      activeTerm?.term_display,
      activeTerm?.name,
      activeTerm?.code,
    ].filter(Boolean).map(v => String(v).toUpperCase());
    return candidates.some(s =>
      s === 'THIRD_TERM' || s.includes('THIRD_TERM') || s.includes('THIRD TERM') || s === 'THIRD'
    );
  })();

  return (
    <>
      <div className="u-flex-center-between u-mb-4">
        <div className="u-text-muted">Sessions</div>
        <div className="u-flex-row u-gap-2">
          {openAddModal && (
            <PremiumButton
              variant="secondary"
              size="sm"
              onClick={() => openAddModal('year')}
            >
              <Plus size={14} className="u-mr-1" /> Add Year
            </PremiumButton>
          )}
          {isThirdTerm && (
            <PremiumButton
              variant="primary"
              size="sm"
              onClick={handleEnsureNextAcademicYear}
              loading={ensuringNextYear}
              disabled={!!ensuringNextYear}
              title="Create/verify the next (inactive) Academic Year for promotions destination persistence"
            >
              <Zap size={14} className="u-mr-2" /> Create/Verify Next Year
            </PremiumButton>
          )}
        </div>
      </div>

      <div className="academics-years-container">
        {activeYears.map(y => {
          const terms = data.terms.filter(t => t.year === y.id);
          const active = terms.find(t => t.is_active);
          let progress = 5;
          if (active) {
            const termStr = (active.term || active.name || '').toUpperCase();
            if (termStr.includes('FIRST') || termStr.includes('1')) progress = 33;
            else if (termStr.includes('SECOND') || termStr.includes('2')) progress = 66;
            else if (termStr.includes('THIRD') || termStr.includes('3')) progress = 95;
            else progress = 50;
          }
          return (
            <div key={y.id} className="year-hero-card" onClick={() => setSelectedYearId(y.id)}>
              <div className="hero-header">
                <div className="hero-title-group">
                  <h2 className="hero-title">{y.year}</h2>
                  <span className="hero-badge active">ACTIVE</span>
                </div>
                <div className="hero-stats-grid">
                  <div className="hero-stat">
                    <span className="stat-label">Current Term</span>
                    <span className="stat-value">{active ? (active.term || active.name || 'Active') : 'Not Set'}</span>
                  </div>
                  <div className="hero-stat">
                    <span className="stat-label">Total Terms</span>
                    <span className="stat-value">{terms.length}</span>
                  </div>
                </div>
              </div>
              <div className="hero-progress-section">
                <div className="progress-header">
                  <span className="progress-label">Academic Year Timeline</span>
                  <span className="progress-percent">{progress}%</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${progress}%` }} />
                </div>
              </div>
              <div className="hero-footer">
                <span className="hero-footer-text">Commences: {formatDate(y.starts_at) || y.starts_at}</span>
                <div className="u-flex-row u-gap-2">
                  {handleEdit && (
                    <button
                      className="hero-action-btn"
                      onClick={(e) => { e.stopPropagation(); handleEdit(y, 'year'); }}
                      style={{ background: 'rgba(255,255,255,0.08)' }}
                    >
                      <Settings size={13} className="u-mr-1" /> Modify
                    </button>
                  )}
                  <button className="hero-action-btn">Manage Terms &rarr;</button>
                </div>
              </div>
            </div>
          );
        })}

        {pastYears.length > 0 && (
          <div className="past-years-section">
            <h3 className="section-subtitle">Archived Sessions</h3>
            <div className="academics-card-grid past-years-grid">
              {pastYears.map(y => (
                <div
                  key={y.id}
                  className="academics-entity-card clickable-card historical-card"
                  onClick={() => setSelectedYearId(y.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="entity-card-header">
                    <div className="entity-info-group">
                      <h4 className="admin-text-large">{y.year}</h4>
                      <div className="entity-meta-row">
                        <Calendar className="icon-sm" />
                        <span>Commenced: {formatDate(y.starts_at) || y.starts_at}</span>
                      </div>
                    </div>
                    <div className="u-flex-row u-gap-2">
                      {handleEdit && (
                        <button
                          className="hero-action-btn"
                          onClick={(e) => { e.stopPropagation(); handleEdit(y, 'year'); }}
                          style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                        >
                          <Settings size={12} className="u-mr-1" /> Edit
                        </button>
                      )}
                      <span className="academic-status-badge historical">
                        {y.year_status || 'ARCHIVED'}
                      </span>
                    </div>
                  </div>
                  <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                    <span className="u-text-tiny u-uppercase u-text-text-muted u-font-bold u-tracking-widest">
                      {data.terms.filter(t => t.year === y.id).length} Terms
                    </span>
                    <span className="u-text-tiny u-uppercase u-text-text-muted">View details &rarr;</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

