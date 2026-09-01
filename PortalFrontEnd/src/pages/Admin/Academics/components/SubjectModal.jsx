import React from 'react';
import PremiumModal from '../../../../components/Common/PremiumModal';
import PremiumButton from '../../../../components/Common/PremiumButton';

export default function SubjectModal({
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
      title={editingItem ? 'Modify Institutional Subject' : 'Add Institutional Subject'}
      footer={
        <PremiumButton type="submit" form="subject-form" loading={submitting} variant="primary" className="full-width">
          {editingItem ? 'Update Subject Deployment' : 'Deploy Subject'}
        </PremiumButton>
      }
    >
      <form id="subject-form" onSubmit={(e) => onSubmit(e, 'subject')} className="academics-form-stack">
        {error && <div className="academics-form-error">{error}</div>}
        <div className="academics-input-group">
          <label className="academics-label">Parent Department</label>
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
            <label className="academics-label">Subject Name</label>
            <input
              name="name"
              required
              placeholder="e.g. Mathematics"
              className="academics-input-premium"
              defaultValue={editingItem?.name}
            />
          </div>
          <div className="academics-input-group">
            <label className="academics-label">Subject Code</label>
            <input
              name="code"
              required
              placeholder="e.g. MATH"
              className="academics-input-premium"
              defaultValue={editingItem?.code}
            />
          </div>
        </div>

        <div className="academics-input-group">
          <label className="academics-label">Curriculum Category</label>
          <select name="category" className="academics-input-premium" defaultValue={editingItem?.category}>
            <option value="ACADEMIC">Academic / Standard</option>
            <option value="VOCATIONAL">Vocational / Technical</option>
            <option value="INTERNAL">Institutional / Internal</option>
            <option value="OTHER">Other</option>
          </select>
        </div>

        <div className="academics-input-group">
          <label className="academics-label">Enrollment &amp; Assignment Type</label>
          <div className="academics-radio-group u-flex-col u-gap-2">
            <label className="academics-radio-option">
              <input
                type="radio"
                name="subject_type"
                value="CORE"
                defaultChecked={!editingItem || editingItem.is_core}
              />
              <span>
                <strong className="u-text-white">Core Subject</strong>{' '}
                (Universal: Mandatory for all students enrolled in the class)
              </span>
            </label>
            <label className="academics-radio-option">
              <input
                type="radio"
                name="subject_type"
                value="ELECTIVE"
                defaultChecked={editingItem && !editingItem.is_core}
              />
              <span>
                <strong className="u-text-white">Elective Subject</strong>{' '}
                (Selective: Assigned to specific students or language tracks)
              </span>
            </label>
          </div>
        </div>

        <div className="academics-input-group">
          <label className="academics-label">Map to Classes (Select Multiple)</label>
          <select
            name="forms"
            multiple
            className="academics-input-premium academics-multi-select"
            defaultValue={editingItem?.forms?.map(f => String(f.id || f)) || []}
            style={{ minHeight: '180px' }}
          >
            {data.forms
              .filter(f => {
                const targetDeptId = editingItem?.department || selectedDeptId;
                if (!targetDeptId) return true;
                return String(f.department) === String(targetDeptId);
              })
              .map(f => (
                <option key={f.id} value={String(f.id)}>{f.name}</option>
              ))}
          </select>
          <p className="u-text-tiny u-text-text-muted u-mt-1 u-italic">
            Only showing classes in the selected department. Hold Ctrl (Cmd) to select multiple.
          </p>
        </div>
      </form>
    </PremiumModal>
  );
}

