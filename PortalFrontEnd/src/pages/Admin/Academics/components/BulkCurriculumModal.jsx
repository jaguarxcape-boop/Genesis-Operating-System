import React from 'react';
import { AlertCircle } from 'lucide-react';
import PremiumModal from '../../../../components/Common/PremiumModal';
import PremiumButton from '../../../../components/Common/PremiumButton';

export default function BulkCurriculumModal({
  isOpen,
  onClose,
  submitting,
  error,
  data,
  selectedDeptId,
  matrixSnapshot,
  selectedCurriculumIds,
  setSelectedCurriculumIds,
  cloneFromFormId,
  setCloneFromFormId,
  cloneToFormId,
  setCloneToFormId,
  onSave,
  onClone
}) {
  const deptForms = matrixSnapshot?.forms || data.forms.filter(f => f.department === selectedDeptId);
  const deptSubjects = matrixSnapshot?.subjects || data.subjects.filter(s => s.department === selectedDeptId);

  return (
    <PremiumModal
      isOpen={isOpen}
      onClose={onClose}
      title="Manage Class Curriculum (Department Bulk)"
      footer={
        <PremiumButton onClick={onSave} loading={submitting} variant="primary" className="full-width">
          Save Curriculum (Bulk)
        </PremiumButton>
      }
    >
      <div className="academics-form-stack">
        <p className="u-text-tiny u-text-muted u-mb-4">
          Select multiple subjects. Selected subjects will be assigned across{' '}
          <strong>all forms in this department</strong>.
        </p>

        <div
          className="u-flex-col u-gap-3 u-mb-5"
          style={{
            padding: '12px',
            borderRadius: 14,
            border: '1px solid rgba(255,255,255,0.08)',
            background: 'rgba(255,255,255,0.02)'
          }}
        >
          <div className="u-flex-center-between">
            <h4 className="admin-subtitle" style={{ margin: 0 }}>Clone Form Curriculum</h4>
            <span className="u-text-tiny u-text-muted">Department-safe</span>
          </div>
          <div className="u-grid u-grid-cols-3 u-gap-3">
            <div className="academics-input-group" style={{ margin: 0 }}>
              <label className="academics-label">From</label>
              <select
                className="academics-input-premium"
                value={cloneFromFormId}
                onChange={(e) => setCloneFromFormId(e.target.value)}
              >
                {deptForms.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
            <div className="academics-input-group" style={{ margin: 0 }}>
              <label className="academics-label">To</label>
              <select
                className="academics-input-premium"
                value={cloneToFormId}
                onChange={(e) => setCloneToFormId(e.target.value)}
              >
                {deptForms.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
            <div className="academics-input-group" style={{ margin: 0, display: 'flex', alignItems: 'flex-end' }}>
              <PremiumButton variant="glass" loading={submitting} onClick={onClone}>
                Clone
              </PremiumButton>
            </div>
          </div>
        </div>

        <div className="curriculum-checkbox-grid">
          {deptSubjects.map(s => (
            <label key={s.id} className="curriculum-checkbox-item">
              <input
                type="checkbox"
                checked={selectedCurriculumIds.includes(s.id)}
                onChange={(e) => {
                  if (e.target.checked) {
                    setSelectedCurriculumIds(prev => [...prev, s.id]);
                  } else {
                    setSelectedCurriculumIds(prev => prev.filter(id => id !== s.id));
                  }
                }}
              />
              <div className="item-label-group">
                <span className="item-name">{s.name}</span>
                <span className="item-code">{s.code}</span>
              </div>
            </label>
          ))}
        </div>

        {error && (
          <div className="ft-feedback error u-mt-4">
            <AlertCircle size={14} />
            <span>{error}</span>
          </div>
        )}
      </div>
    </PremiumModal>
  );
}

