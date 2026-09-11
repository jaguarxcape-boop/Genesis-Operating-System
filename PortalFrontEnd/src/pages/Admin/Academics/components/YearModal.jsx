import React from 'react';
import PremiumModal from '../../../../components/Common/PremiumModal';
import PremiumButton from '../../../../components/Common/PremiumButton';

export default function YearModal({
  isOpen,
  onClose,
  editingItem,
  submitting,
  error,
  onSubmit
}) {
  return (
    <PremiumModal
      isOpen={isOpen}
      onClose={onClose}
      title={editingItem ? 'Modify Academic Year' : 'Add Academic Year'}
      footer={
        <PremiumButton type="submit" form="year-form" loading={submitting} variant="primary" className="full-width">
          {editingItem ? 'Commit Changes' : 'Create Academic Year'}
        </PremiumButton>
      }
    >
      <form id="year-form" onSubmit={(e) => onSubmit(e, 'year')} className="academics-form-stack">
        {error && <div className="academics-form-error">{error}</div>}
        <div className="academics-input-group">
          <label className="academics-label">Academic Year Label</label>
          <input
            name="year"
            required
            pattern="^\d{4}/\d{4}$"
            placeholder="e.g. 2025/2026"
            className="academics-input-premium"
            defaultValue={editingItem?.year || ''}
          />
          <p className="u-text-tiny u-text-muted u-mt-1">Format must be YYYY/YYYY (e.g. 2025/2026)</p>
        </div>

        <div className="academics-grid-compact">
          <div className="academics-input-group">
            <label className="academics-label">Start Date</label>
            <input
              name="starts_at"
              type="date"
              className="academics-input-premium"
              defaultValue={editingItem?.starts_at || ''}
            />
          </div>
          <div className="academics-input-group">
            <label className="academics-label">End Date</label>
            <input
              name="ended_at"
              type="date"
              className="academics-input-premium"
              defaultValue={editingItem?.ended_at || ''}
            />
          </div>
        </div>

        <div className="academics-input-group u-mt-2">
          <label className="u-flex-center u-gap-2 u-cursor-pointer">
            <input
              type="checkbox"
              name="is_active"
              value="true"
              defaultChecked={editingItem ? editingItem.is_active : false}
            />
            <span className="academics-label" style={{ marginBottom: 0 }}>Set as Active Academic Year</span>
          </label>
          <p className="u-text-tiny u-text-muted u-mt-1">
            Activating this year will set it as the school's primary operating cycle.
          </p>
        </div>
      </form>
    </PremiumModal>
  );
}
