import React from 'react';
import {
  BookOpen, GraduationCap, Briefcase, Users, Calendar,
  Settings, Plus, Check, Edit2, Trash2, RefreshCcw
} from 'lucide-react';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { formatDate, getTermStatusLabel, isTermClosed } from '../utils/academicsUtils';
import { useNavigate } from 'react-router-dom';
import { PATHS } from '../../../../routes/paths';

export default function TermDashboardView({
  data,
  selectedYearId,
  selectedTermId,
  setSelectedYearId,
  setSelectedTermId,
  focusTermId,
  handleEdit,
  handleGenerateCalendar,
  openCalendarModal,
  gradingWindows,
  gradingWindowsLoading,
  setWindowModalOpen,
  setEditingWindow,
  setWindowForm,
  getWindowFormDefaults,
  deleteGradingWindow,
  confirm,
  notify,
  submitting
}) {
  const navigate = useNavigate();
  const yearData = data.years.find(y => y.id === selectedYearId);
  if (!yearData) return null;
  const yearTerms = data.terms.filter(t => t.year === selectedYearId);
  const isArchived = yearData.year_status === 'ARCHIVED';

  // Year Terms list (no term selected)
  if (!selectedTermId) {
    return (
      <div className="u-flex-col u-w-full">
        <div className="u-flex-center-between u-mb-4">
          <PremiumButton variant="glass" size="sm" onClick={() => setSelectedYearId(null)}>
            &larr; Back to Sessions
          </PremiumButton>
        </div>

        <div className="subjects-stats-banner u-mb-6">
          <div className="stat-item">
            <span>Session: <span className="stat-value">{yearData.year}</span></span>
          </div>
          <div className="stat-item">
            <Calendar className="icon-sm" />
            <span>Commences: <span className="stat-value">{formatDate(yearData.starts_at) || yearData.starts_at}</span></span>
          </div>
          <div className="stat-item">
            <span className={`academic-status-badge ${yearData.is_active ? 'active' : ''}`}>
              {yearData.is_active ? 'ACTIVE' : (yearData.year_status || 'INACTIVE')}
            </span>
          </div>
          {handleEdit && (
            <div className="stat-item u-ml-auto">
              <PremiumButton
                variant="glass"
                size="sm"
                onClick={() => handleEdit(yearData, 'year')}
              >
                <Settings className="icon-xs u-mr-1" /> Modify Year
              </PremiumButton>
            </div>
          )}
        </div>

        <h3 className="admin-subtitle u-mb-4">Terms within {yearData.year}</h3>

        {yearTerms.length > 0 ? (
          <div className="academics-card-grid">
            {yearTerms.map(t => (
              <div
                key={t.id}
                className="academics-entity-card clickable-card"
                onClick={() => setSelectedTermId(t.id)}
                style={{ cursor: 'pointer' }}
              >
                <div className="entity-card-header">
                  <div className="entity-info-group">
                    <h4 className="admin-text-large">{t.term_display || t.term}</h4>
                    <div className="entity-meta-row">
                      <Calendar className="icon-sm" />
                      <span>Starts: <span className="u-text-white">{formatDate(t.starts_on) || 'Not Scheduled'}</span></span>
                    </div>
                    <div className="entity-meta-row">
                      <Calendar className="icon-sm" />
                      <span>Ends: <span className="u-text-white">{formatDate(t.ends_on) || 'Not Scheduled'}</span></span>
                    </div>
                  </div>
                  <div className="u-flex-row u-gap-2 term-badges">
                    {t.id === focusTermId && <span className="subject-type-badge core">FOCUS</span>}
                    <span className={`academic-status-badge ${t.is_active ? 'active' : ''}`}>
                      {getTermStatusLabel(t)}
                    </span>
                    {t.is_active && (
                      <span className="active-term-check" title="Active term">
                        <Check size={14} />
                      </span>
                    )}
                  </div>
                </div>
                {handleEdit && (
                  <div className="u-flex-row u-gap-2 u-mt-4">
                    <PremiumButton
                      variant="glass"
                      size="sm"
                      onClick={(e) => { e.stopPropagation(); handleEdit(t, 'term'); }}
                      style={{ width: 'fit-content' }}
                    >
                      <Settings className="icon-xs u-mr-1" /> Modify
                    </PremiumButton>
                  </div>
                )}
                <div className="u-flex-center-between u-mt-auto u-pt-4 u-border-t-glass">
                  <span className="u-text-tiny u-uppercase u-text-text-muted u-font-bold u-tracking-widest">
                    {data.assignments.filter(a => a.term === t.id).length} Assignments
                  </span>
                  <span className="u-text-tiny u-uppercase u-text-text-muted">View Details &rarr;</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state-academics">
            <BookOpen className="icon-lg u-mb-4 u-opacity-20" />
            <p>No terms initialized for this academic session.</p>
          </div>
        )}
      </div>
    );
  }

  // Term detail dashboard
  const termData = yearTerms.find(t => t.id === selectedTermId);
  if (!termData) return null;
  const termAssignments = data.assignments.filter(a => a.term === selectedTermId);

  let progress = 0;
  if (termData.starts_on && termData.ends_on) {
    const start = new Date(termData.starts_on).getTime();
    const end = new Date(termData.ends_on).getTime();
    const now = new Date().getTime();
    if (now >= end) progress = 100;
    else if (now <= start) progress = 0;
    else progress = Math.round(((now - start) / (end - start)) * 100);
  }
  const statusLabel = getTermStatusLabel(termData);

  return (
    <div className="premium-term-dashboard">
      {/* Back */}
      <div className="u-flex-center-between u-mb-4">
        <PremiumButton variant="glass" size="sm" onClick={() => setSelectedTermId(null)}>
          &larr; Back to {yearData.year} Terms
        </PremiumButton>
      </div>

      {/* Hero */}
      <div className="premium-hero">
        <div className="premium-hero-header">
          <div className="premium-hero-title-group">
            <h1 className="premium-hero-title">{termData.term_display || termData.term}</h1>
            <span className="premium-hero-subtitle">Operational Period &bull; {yearData.year} Academic Year</span>
          </div>
          <div className={`premium-status-badge ${statusLabel.toLowerCase()}`}>
            <div className="premium-status-dot" />
            {statusLabel}
          </div>
        </div>
        <div className="premium-timeline-container">
          <div className="premium-timeline-labels">
            <span>{formatDate(termData.starts_on) || 'Start Pending'}</span>
            <span>{progress}%</span>
            <span>{formatDate(termData.ends_on) || 'End Pending'}</span>
          </div>
          <div className="premium-timeline-track">
            <div className="premium-timeline-progress" style={{ width: `${progress}%` }}>
              <div className="premium-timeline-indicator" />
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="premium-actions-toolbar">
        <button className="premium-btn premium-btn-primary" onClick={() => openCalendarModal(termData.id)}>
          <Calendar className="premium-icon" /> Manage Calendar
        </button>
        <button
          className="premium-btn premium-btn-secondary"
          onClick={() => handleGenerateCalendar(termData.id)}
          disabled={!termData.starts_on || !termData.ends_on || submitting}
        >
          <RefreshCcw className={`premium-icon ${submitting ? 'fa-spin' : ''}`} /> Generate Calendar Days
        </button>
        <button
          className="premium-btn premium-btn-secondary"
          onClick={() => handleEdit(termData, 'term')}
        >
          <Settings className="premium-icon" /> Modify Settings
        </button>
      </div>

      {/* KPIs */}
      <div className="premium-kpi-grid">
        <div className="premium-kpi-card">
          <div className="premium-kpi-header"><Users size={16} /> Max Attendance Days</div>
          <div className="premium-kpi-value">{termData.total_attendance_possible || 0}</div>
          <div className="premium-kpi-sub">Expected active attendance days</div>
        </div>
        <div className="premium-kpi-card">
          <div className="premium-kpi-header"><Briefcase size={16} /> Active Teachers</div>
          <div className="premium-kpi-value">{termAssignments.length}</div>
          <div className="premium-kpi-sub">Total teachers deployed</div>
        </div>
      </div>

      {/* Publication Status */}
      <div className="premium-section">
        <h2 className="premium-section-title">Publication Status</h2>
        <div className="premium-row-list">
          <div className="premium-row-item">
            <div className="premium-row-info">
              <div className="premium-row-icon-box"><BookOpen size={20} /></div>
              <div className="premium-row-details">
                <span className="premium-row-title">Subject Results</span>
                <span className="premium-row-desc">Raw continuous assessment and exam scores</span>
              </div>
            </div>
            <div className="premium-row-action">
              <div className={`premium-status-badge ${termData.results_released ? 'active' : 'pending'}`}>
                <div className="premium-status-dot" />
                {termData.results_released ? 'RELEASED' : 'PENDING'}
              </div>
            </div>
          </div>
          <div className="premium-row-item">
            <div className="premium-row-info">
              <div className="premium-row-icon-box"><GraduationCap size={20} /></div>
              <div className="premium-row-details">
                <span className="premium-row-title">Formal Reports</span>
                <span className="premium-row-desc">Generated student terminal report cards</span>
              </div>
            </div>
            <div className="premium-row-action">
              <div className={`premium-status-badge ${termData.report_cards_released ? 'active' : 'pending'}`}>
                <div className="premium-status-dot" />
                {termData.report_cards_released ? 'PUBLISHED' : 'PENDING'}
              </div>
              <button className="premium-btn premium-btn-secondary" onClick={() => navigate(PATHS.ADMIN.END_CYCLE)}>
                <Settings size={14} className="u-mr-2" /> Manage
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Grading Windows */}
      <div className="premium-section">
        <div className="u-flex-center-between u-mb-3">
          <h2 className="premium-section-title" style={{ marginBottom: 0 }}>Grading Windows</h2>
          {!isArchived && !termData.is_locked && (
            <button
              className="premium-btn premium-btn-primary"
              style={{ fontSize: '0.8rem', padding: '6px 14px' }}
              onClick={() => {
                setEditingWindow(null);
                setWindowForm(getWindowFormDefaults());
                setWindowModalOpen(true);
              }}
            >
              <Plus size={14} className="u-mr-1" /> Open Window
            </button>
          )}
        </div>

        {termData.is_locked && (
          <div className="premium-row-item" style={{ background: 'rgba(239,68,68,0.08)', borderRadius: '8px', padding: '10px 14px', marginBottom: '10px' }}>
            <span style={{ color: '#f87171', fontSize: '0.85rem' }}>🔒 This term is locked. Grading windows cannot be modified.</span>
          </div>
        )}

        {gradingWindowsLoading ? (
          <p className="u-text-muted u-italic">Loading windows…</p>
        ) : gradingWindows.length === 0 ? (
          <div className="premium-row-item" style={{ background: 'rgba(245,158,11,0.08)', borderRadius: '8px', padding: '10px 14px' }}>
            <span style={{ color: '#fbbf24', fontSize: '0.85rem' }}>⚠️ No grading windows are defined. Teachers cannot submit grades until a window is opened.</span>
          </div>
        ) : (
          <div className="academics-table-card">
            <table className="academics-data-table">
              <thead>
                <tr>
                  <th>NAME</th>
                  <th>OPENS</th>
                  <th>CLOSES</th>
                  <th>CA</th>
                  <th>EXAM</th>
                  <th>STATUS</th>
                  {!termData.is_locked && <th className="u-text-right">ACTIONS</th>}
                </tr>
              </thead>
              <tbody>
                {gradingWindows.map(w => {
                  const winStatusLabel = w.is_active ? 'ACTIVE' : new Date(w.ends_at) < new Date() ? 'EXPIRED' : 'UPCOMING';
                  const statusColor = w.is_active ? '#34d399' : winStatusLabel === 'EXPIRED' ? '#6b7280' : '#60a5fa';
                  return (
                    <tr key={w.id}>
                      <td className="u-font-bold u-text-white">{w.name}</td>
                      <td style={{ fontSize: '0.8rem' }}>{new Date(w.starts_at).toLocaleString()}</td>
                      <td style={{ fontSize: '0.8rem' }}>{new Date(w.ends_at).toLocaleString()}</td>
                      <td><span style={{ color: w.ca_editing_allowed ? '#34d399' : '#6b7280' }}>{w.ca_editing_allowed ? '✓' : '–'}</span></td>
                      <td><span style={{ color: w.exam_editing_allowed ? '#34d399' : '#6b7280' }}>{w.exam_editing_allowed ? '✓' : '–'}</span></td>
                      <td>
                        <span
                          className={`premium-status-badge ${winStatusLabel.toLowerCase()}`}
                          style={{ color: statusColor, borderColor: statusColor, fontSize: '0.7rem' }}
                        >
                          <span className="premium-status-dot" style={{ background: statusColor }} />
                          {winStatusLabel}
                        </span>
                      </td>
                      {!termData.is_locked && (
                        <td className="u-text-right">
                          <div className="u-flex-row u-gap-1.5 u-justify-end">
                            <button
                              type="button"
                              className="action-icon-btn glass"
                              title="Edit"
                              onClick={() => {
                                setEditingWindow(w);
                                setWindowForm({
                                  name: w.name,
                                  starts_at: w.starts_at.slice(0, 16),
                                  ends_at: w.ends_at.slice(0, 16),
                                  ca_editing_allowed: w.ca_editing_allowed,
                                  exam_editing_allowed: w.exam_editing_allowed,
                                });
                                setWindowModalOpen(true);
                              }}
                            >
                              <Edit2 size={13} /><span>Edit</span>
                            </button>
                            <button
                              type="button"
                              className="action-icon-btn"
                              style={{ color: '#f87171' }}
                              title="Delete"
                              onClick={async () => {
                                const ok = await confirm(
                                  'Delete Window',
                                  `Delete "${w.name}"? Teachers will immediately lose access if this window is active.`,
                                  { confirmText: 'Delete', variant: 'danger' }
                                );
                                if (!ok) return;
                                try {
                                  await deleteGradingWindow(w.id);
                                  notify({ type: 'success', message: 'Grading window deleted.' });
                                } catch (err) {
                                  notify({ type: 'error', message: err.data?.error || err.message || 'Failed to delete grading window.' });
                                }
                              }}
                            >
                              <Trash2 size={13} /><span>Delete</span>
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

