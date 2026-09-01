import React from 'react';
import PremiumModal from '../../../../components/Common/PremiumModal';
import PremiumButton from '../../../../components/Common/PremiumButton';

export default function ClassModal({
  isOpen,
  onClose,
  editingItem,
  submitting,
  error,
  data,
  selectedDeptId,
  onSubmit
}) {
  return (
    <PremiumModal
      isOpen={isOpen}
      onClose={onClose}
      title={editingItem ? 'Modify Form / Class' : 'Add Form / Class'}
      footer={
        <PremiumButton type="submit" form="class-form" loading={submitting} variant="primary" className="full-width">
          {editingItem ? 'Commit Changes' : 'Add Class'}
        </PremiumButton>
      }
    >
      <form id="class-form" onSubmit={(e) => onSubmit(e, 'form')} className="academics-form-stack">
        {error && <div className="academics-form-error">{error}</div>}
        <div className="academics-input-group">
          <label className="academics-label">Department</label>
          <select
            name="department"
            required
            className="academics-input-premium"
            defaultValue={editingItem?.department || selectedDeptId || ''}
          >
            <option value="">Select Department</option>
            {data.depts.map(d => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div className="academics-grid-compact">
          <div className="academics-input-group">
            <label className="academics-label">Class Name</label>
            <input
              name="name"
              required
              placeholder="JHS 1A"
              className="academics-input-premium"
              defaultValue={editingItem?.name}
            />
          </div>
          <div className="academics-input-group">
            <label className="academics-label">Class Code</label>
            <input
              name="code"
              required
              placeholder="JHS1"
              className="academics-input-premium"
              defaultValue={editingItem?.code}
            />
          </div>
        </div>
        <div className="academics-grid-compact">
          <div className="academics-input-group">
            <label className="academics-label">Capacity / Size</label>
            <input
              name="capacity"
              type="number"
              className="academics-input-premium"
              defaultValue={editingItem?.capacity || 40}
            />
          </div>
          <div className="academics-input-group">
            <label className="academics-label">Next Class (for Promotion)</label>
            <select
              name="next_form"
              className="academics-input-premium"
              defaultValue={editingItem?.next_form}
            >
              <option value="">None / Graduating</option>
              {data.forms.filter(f => f.id !== editingItem?.id).map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
        </div>
      </form>
    </PremiumModal>
  );
}

