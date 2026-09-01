import React from 'react';
import { UserX } from 'lucide-react';
import PremiumModal from '../../../../components/Common/PremiumModal';
import PremiumButton from '../../../../components/Common/PremiumButton';

export default function DepartmentModal({
  isOpen,
  onClose,
  editingItem,
  submitting,
  error,
  data,
  onSubmit
}) {
  return (
    <PremiumModal
      isOpen={isOpen}
      onClose={onClose}
      title={editingItem ? 'Modify Department' : 'Add Department'}
      footer={
        <PremiumButton type="submit" form="dept-form" loading={submitting} variant="primary" className="full-width">
          {editingItem ? 'Commit Changes' : 'Create Department'}
        </PremiumButton>
      }
    >
      <form id="dept-form" onSubmit={(e) => onSubmit(e, 'dept')} className="academics-form-stack">
        {error && <div className="academics-form-error">{error}</div>}
        <div className="academics-input-group">
          <label className="academics-label">Department Name</label>
          <input
            name="name"
            required
            placeholder="e.g. JHS, Science, or Finance"
            className="academics-input-premium"
            defaultValue={editingItem?.name}
          />
        </div>
        <div className="academics-input-group">
          <label className="academics-label">Department Type</label>
          <select name="category" className="academics-input-premium" defaultValue={editingItem?.category || 'ACADEMIC'}>
            <option value="ACADEMIC">Academic / Teaching</option>
            <option value="ADMINISTRATIVE">Administrative / Non-Teaching</option>
          </select>
        </div>
        <div className="academics-input-group">
          <label className="academics-label">Head of Department (HOD)</label>
          <select name="head_of_department" className="academics-input-premium" defaultValue={editingItem?.head_of_department}>
            <option value="">Unassigned</option>
            {data.staff.map(member => (
              <option key={member.id} value={member.id}>
                {member.full_name || `${member.user_first_name} ${member.user_last_name}`}
              </option>
            ))}
          </select>
        </div>
      </form>
    </PremiumModal>
  );
}

