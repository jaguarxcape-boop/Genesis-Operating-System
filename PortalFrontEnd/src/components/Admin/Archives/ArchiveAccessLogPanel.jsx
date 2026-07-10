import { useState, useEffect, useCallback } from 'react';
import { archiveApi } from '../../../api/admin/archives';
import { useAuthStore } from '../../../store/authStore';

/**
 * ArchiveAccessLogPanel
 * Admin/Headmaster-only slide-in panel showing ArchiveAccessLog records.
 * Framed as "Records Activity Log" — for accountability, not surveillance.
 */
export default function ArchiveAccessLogPanel({ isOpen, onClose }) {
  const { user } = useAuthStore();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [filters, setFilters] = useState({ action: '', resource_type: '', year_id: '' });
  const [pagination, setPagination] = useState({ count: 0, next: null, previous: null, page: 1 });

  const ACTION_LABELS = {
    VIEW: { label: 'View', color: 'var(--color-text-muted)' },
    EXPORT_CSV: { label: 'CSV Export', color: 'var(--genesis-teal, #2dd4bf)' },
    EXPORT_XLSX: { label: 'XLSX Export', color: 'var(--genesis-teal, #2dd4bf)' },
    BULK_EXPORT: { label: 'Bulk Export', color: 'var(--genesis-gold)' },
    PRINT: { label: 'Print', color: 'var(--genesis-gold)' },
  };

  const RESOURCE_ICONS = {
    grades: '📊',
    attendance: '📅',
    enrollment: '👥',
    finance: '💰',
    search: '🔍',
  };

  const loadLogs = useCallback(async (page = 1) => {
    setLoading(true);
    setError(null);
    try {
      const params = { page, ...filters };
      Object.keys(params).forEach(k => { if (!params[k]) delete params[k]; });
      const data = await archiveApi.getAccessLog(params);
      const results = Array.isArray(data) ? data : (data.results || []);
      setLogs(results);
      setPagination(p => ({ ...p, count: data.count || results.length, page }));
    } catch (e) {
      setError('Unable to load activity log. You may not have permission.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    if (isOpen) loadLogs(1);
  }, [isOpen, loadLogs]);

  if (!isOpen) return null;

  // Only admins see this panel
  if (user?.role !== 'ADMIN') {
    return (
      <div className="archive-log-panel archive-log-panel--open">
        <div className="archive-log-panel-header">
          <span>Records Activity Log</span>
          <button className="archive-log-close" onClick={onClose}>✕</button>
        </div>
        <div className="archive-log-empty">You do not have permission to view the activity log.</div>
      </div>
    );
  }

  return (
    <div className="archive-log-panel archive-log-panel--open" role="complementary" aria-label="Records Activity Log">
      <div className="archive-log-panel-header">
        <div className="archive-log-panel-title">
          <span className="archive-log-icon">🔒</span>
          <span>Records Activity Log</span>
          {pagination.count > 0 && (
            <span className="archive-log-count">{pagination.count} entries</span>
          )}
        </div>
        <button className="archive-log-close" onClick={onClose} aria-label="Close activity log">✕</button>
      </div>

      <p className="archive-log-subtitle">
        A transparent record of who has accessed or exported sealed archive data.
      </p>

      {/* Filters */}
      <div className="archive-log-filters">
        <select
          className="archive-log-filter-select"
          value={filters.action}
          onChange={e => setFilters(f => ({ ...f, action: e.target.value }))}
          aria-label="Filter by action"
        >
          <option value="">All Actions</option>
          <option value="VIEW">View</option>
          <option value="EXPORT_CSV">CSV Export</option>
          <option value="EXPORT_XLSX">XLSX Export</option>
          <option value="BULK_EXPORT">Bulk Export</option>
          <option value="PRINT">Print</option>
        </select>
        <select
          className="archive-log-filter-select"
          value={filters.resource_type}
          onChange={e => setFilters(f => ({ ...f, resource_type: e.target.value }))}
          aria-label="Filter by resource type"
        >
          <option value="">All Resources</option>
          <option value="grades">Grades</option>
          <option value="attendance">Attendance</option>
          <option value="enrollment">Enrollment</option>
          <option value="finance">Finance</option>
          <option value="search">Search</option>
        </select>
        <button
          className="archive-log-filter-apply"
          onClick={() => loadLogs(1)}
        >
          Apply
        </button>
      </div>

      {/* Log list */}
      <div className="archive-log-list">
        {loading && (
          <div className="archive-log-loading">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="archive-log-skeleton skeleton-box" style={{ height: '3.5rem', marginBottom: '0.5rem' }} />
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="archive-log-empty archive-log-error">{error}</div>
        )}

        {!loading && !error && logs.length === 0 && (
          <div className="archive-log-empty">No activity recorded yet.</div>
        )}

        {!loading && !error && logs.map((log) => {
          const actionMeta = ACTION_LABELS[log.action] || { label: log.action, color: 'inherit' };
          const resourceIcon = RESOURCE_ICONS[log.resource_type] || '📄';
          const ts = new Date(log.timestamp);
          const timeStr = ts.toLocaleString('en-GH', {
            day: '2-digit', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit',
          });
          return (
            <div key={log.id} className="archive-log-row">
              <div className="archive-log-row-left">
                <span className="archive-log-resource-icon" title={log.resource_type}>{resourceIcon}</span>
                <div className="archive-log-row-body">
                  <div className="archive-log-row-user">
                    <strong>{log.user}</strong>
                    <span
                      className="archive-log-action-badge"
                      style={{ color: actionMeta.color, borderColor: actionMeta.color }}
                    >
                      {actionMeta.label}
                    </span>
                  </div>
                  <div className="archive-log-row-meta">
                    {log.year_label && <span>Year: {log.year_label}</span>}
                    {log.resource_scope && Object.keys(log.resource_scope).length > 0 && (
                      <span className="archive-log-scope">
                        {Object.entries(log.resource_scope).map(([k, v]) => `${k}: ${v}`).join(' · ')}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="archive-log-row-time">{timeStr}</div>
            </div>
          );
        })}
      </div>

      {/* Pagination */}
      {pagination.count > 50 && (
        <div className="archive-log-pagination">
          <button
            className="archive-log-page-btn"
            disabled={pagination.page <= 1}
            onClick={() => loadLogs(pagination.page - 1)}
          >
            ← Previous
          </button>
          <span className="archive-log-page-info">Page {pagination.page}</span>
          <button
            className="archive-log-page-btn"
            disabled={pagination.count <= pagination.page * 50}
            onClick={() => loadLogs(pagination.page + 1)}
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
