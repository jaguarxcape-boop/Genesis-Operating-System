import React from 'react';
import { Search } from 'lucide-react';
import PremiumModal from '../../../../components/Common/PremiumModal';
import PremiumButton from '../../../../components/Common/PremiumButton';

export default function SubjectRosterModal({
  isOpen,
  onClose,
  rosterSubject,
  rosterForm,
  rosterList,
  rosterSearch,
  setRosterSearch,
  isLoadingRoster,
  isSavingRoster,
  onToggleStudent,
  onToggleAll,
  onSave
}) {
  const enrolledCount = rosterList.filter(item => item.is_enrolled).length;

  const filteredList = rosterList.filter(item =>
    !rosterSearch ||
    item.student_name.toLowerCase().includes(rosterSearch.toLowerCase()) ||
    item.admission_number.toLowerCase().includes(rosterSearch.toLowerCase())
  );

  return (
    <PremiumModal
      isOpen={isOpen}
      onClose={onClose}
      title={`Elective Roster: ${rosterSubject?.name || ''}`}
      footer={
        <div className="u-flex-center-between u-w-full">
          <div className="u-text-sm u-text-muted">
            Enrolled: <strong className="u-text-purple-300">{enrolledCount}</strong> of {rosterList.length} students
          </div>
          <div className="u-flex-row u-gap-2">
            <PremiumButton variant="ghost" onClick={onClose}>Cancel</PremiumButton>
            <PremiumButton loading={isSavingRoster} onClick={onSave} variant="primary">Save Roster</PremiumButton>
          </div>
        </div>
      }
    >
      <div className="academics-form-stack">
        <div className="u-bg-slate-800/60 u-p-3 u-rounded-lg u-border u-border-purple-500/30 u-mb-2">
          <p className="u-text-sm u-text-slate-300">
            Select which students in <strong className="u-text-white">{rosterForm?.name}</strong> take{' '}
            <strong className="u-text-purple-300">{rosterSubject?.name} ({rosterSubject?.code})</strong>.
            Only checked students will receive grading entries or report cards for this subject.
          </p>
        </div>

        <div className="u-flex-center-between u-gap-2 u-mb-2">
          <div className="academics-search-box u-flex-1">
            <Search className="search-icon" size={16} />
            <input
              type="text"
              placeholder="Search student by name or ID..."
              value={rosterSearch}
              onChange={(e) => setRosterSearch(e.target.value)}
            />
          </div>
          <div className="u-flex-row u-gap-2">
            <button type="button" className="action-icon-btn glass" onClick={() => onToggleAll(true)}>Select All</button>
            <button type="button" className="action-icon-btn glass" onClick={() => onToggleAll(false)}>Select None</button>
          </div>
        </div>

        {isLoadingRoster ? (
          <div className="u-py-8 u-text-center u-text-muted">Loading class roster...</div>
        ) : rosterList.length === 0 ? (
          <div className="u-py-8 u-text-center u-text-muted">No active students found in this class.</div>
        ) : (
          <div className="roster-checklist-container">
            {filteredList.map(item => (
              <label
                key={item.student_id}
                className={`roster-student-item ${item.is_enrolled ? 'enrolled' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(item.is_enrolled)}
                  onChange={() => onToggleStudent(item.student_id)}
                  className="roster-checkbox"
                />
                <div className="roster-student-info">
                  <span className="student-name">{item.student_name}</span>
                  <span className="student-adm">{item.admission_number || `ID: ${item.student_id}`}</span>
                </div>
                {item.is_enrolled && <span className="roster-badge-check">Enrolled</span>}
              </label>
            ))}
          </div>
        )}
      </div>
    </PremiumModal>
  );
}

