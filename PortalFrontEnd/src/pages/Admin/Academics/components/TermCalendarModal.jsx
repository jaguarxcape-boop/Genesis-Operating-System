import React from 'react';
import PremiumModal from '../../../../components/Common/PremiumModal';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { formatDate } from '../utils/academicsUtils';

export default function TermCalendarModal({
  isOpen,
  onClose,
  calendarLoading,
  calendarDays,
  calendarChanges,
  rangeFrom,
  setRangeFrom,
  rangeTo,
  setRangeTo,
  bulkStatus,
  setBulkStatus,
  onApplyRange,
  onFieldChange,
  onSave
}) {
  return (
    <PremiumModal
      isOpen={isOpen}
      onClose={onClose}
      title="Manage Term Calendar Days"
      footer={
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <PremiumButton variant="ghost" onClick={onClose}>Cancel</PremiumButton>
          <PremiumButton loading={calendarLoading} onClick={onSave} variant="primary">Save Changes</PremiumButton>
        </div>
      }
    >
      <div className="academics-form-stack">
        <div className="calendar-bulk-controls u-flex-row u-gap-2 u-mb-3">
          <div className="academics-input-group" style={{ margin: 0 }}>
            <label className="academics-label">From</label>
            <input
              type="date"
              className="academics-input-premium"
              value={rangeFrom}
              onChange={(e) => setRangeFrom(e.target.value)}
            />
          </div>
          <div className="academics-input-group" style={{ margin: 0 }}>
            <label className="academics-label">To</label>
            <input
              type="date"
              className="academics-input-premium"
              value={rangeTo}
              onChange={(e) => setRangeTo(e.target.value)}
            />
          </div>
          <div className="academics-input-group" style={{ margin: 0 }}>
            <label className="academics-label">Apply Status</label>
            <select
              className="academics-input-premium"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
            >
              <option value="OPEN">Open</option>
              <option value="HOLIDAY">Holiday</option>
              <option value="CLOSED">Closed</option>
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <PremiumButton variant="glass" onClick={onApplyRange}>Apply to Range</PremiumButton>
          </div>
        </div>

        {calendarLoading && <div className="u-text-muted">Loading calendar days...</div>}
        {!calendarLoading && calendarDays.length === 0 && (
          <div className="u-text-muted">No calendar days created for this term yet.</div>
        )}

        {!calendarLoading && calendarDays.length > 0 && (
          <div style={{ maxHeight: '50vh', overflowY: 'auto' }}>
            <table className="calendar-days-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Label</th>
                </tr>
              </thead>
              <tbody>
                {calendarDays.map(d => (
                  <tr key={d.id}>
                    <td>{formatDate(d.date, { weekday: true }) || d.date}</td>
                    <td>
                      <select
                        className="calendar-status-select"
                        value={d.day_status}
                        onChange={(e) => onFieldChange(d.id, 'day_status', e.target.value)}
                      >
                        <option value="OPEN">Open</option>
                        <option value="HOLIDAY">Holiday</option>
                        <option value="CLOSED">Closed</option>
                      </select>
                    </td>
                    <td>
                      <input
                        className="calendar-label-input"
                        value={d.label || ''}
                        onChange={(e) => onFieldChange(d.id, 'label', e.target.value)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PremiumModal>
  );
}

