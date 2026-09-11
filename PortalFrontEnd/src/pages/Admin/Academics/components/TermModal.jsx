import React from 'react';
import PremiumModal from '../../../../components/Common/PremiumModal';
import PremiumButton from '../../../../components/Common/PremiumButton';

export default function TermModal({
  isOpen,
  onClose,
  editingItem,
  submitting,
  error,
  data,
  selectedYearId,
  onSubmit
}) {
  return (
    <PremiumModal
      isOpen={isOpen}
      onClose={onClose}
      title={editingItem ? 'Modify Academic Term' : 'Add Academic Term'}
      footer={
        <PremiumButton type="submit" form="term-form" loading={submitting} variant="primary" className="full-width">
          {editingItem ? 'Commit Changes' : 'Create Term'}
        </PremiumButton>
      }
    >
      <form id="term-form" onSubmit={(e) => onSubmit(e, 'term')} className="academics-form-stack">
        {error && <div className="academics-form-error">{error}</div>}
        <div className="academics-input-group">
          <label className="academics-label">Academic Year</label>
          <select
            name="year"
            required
            className="academics-input-premium"
            defaultValue={editingItem?.year || selectedYearId || ''}
            disabled={!!selectedYearId}
          >
            {data.years.map(y => (
              <option key={y.id} value={y.id}>
                {y.year} {y.is_active ? '(Active)' : ''}
              </option>
            ))}
          </select>
          {selectedYearId && <input type="hidden" name="year" value={selectedYearId} />}
        </div>
        <div className="academics-input-group">
          <label className="academics-label">Term Identifier</label>
          {editingItem ? (
            <>
              <div className="academics-input-premium" style={{ padding: '0.6rem 1rem', borderRadius: '12px' }}>
                {editingItem?.term_display || editingItem?.term}
              </div>
              <input type="hidden" name="term" value={editingItem?.term} />
            </>
          ) : (
            <select name="term" required className="academics-input-premium" defaultValue={editingItem?.term}>
              <option value="FIRST_TERM">First Term</option>
              <option value="SECOND_TERM">Second Term</option>
              <option value="THIRD_TERM">Third Term</option>
            </select>
          )}
        </div>

        <div className="academics-grid-compact">
          <div className="academics-input-group">
            <label className="academics-label">Start Date</label>
            <input name="starts_on" type="date" className="academics-input-premium" defaultValue={editingItem?.starts_on || ''} />
          </div>
          <div className="academics-input-group">
            <label className="academics-label">End Date</label>
            <input name="ends_on" type="date" className="academics-input-premium" defaultValue={editingItem?.ends_on || ''} />
          </div>
        </div>

        <div className="academics-input-group">
          <label className="academics-label">Ended At (formal closure)</label>
          <input
            name="ended_at"
            type="date"
            className="academics-input-premium"
            defaultValue={editingItem?.ended_at || ''}
          />
          <p className="u-text-tiny u-text-muted u-mt-1 u-italic">
            Leave blank if the term is ongoing or upcoming.
          </p>
        </div>

        <div className="academics-input-group u-mt-2">
          <label className="u-flex-center u-gap-2 u-cursor-pointer">
            <input
              type="checkbox"
              name="is_active"
              value="true"
              defaultChecked={editingItem ? editingItem.is_active : false}
            />
            <span className="academics-label" style={{ marginBottom: 0 }}>Set as Active Term</span>
          </label>
          <p className="u-text-tiny u-text-muted u-mt-1">
            Setting this term as active will switch the school's operating term to it.
          </p>
        </div>
      </form>
    </PremiumModal>
  );
}

