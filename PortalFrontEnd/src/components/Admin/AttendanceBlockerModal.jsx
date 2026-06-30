import React from 'react'
import { createPortal } from 'react-dom'
import { X, Lock, ShieldAlert } from 'lucide-react'
import PremiumButton from '../Common/PremiumButton'
import './AttendanceBlockerModal.css'

const AttendanceBlockerModal = ({ isOpen, onClose, rows = [], examples = [], rawDetail }) => {
  if (!isOpen) return null

  const exampleText = Array.isArray(examples) && examples.length
    ? examples
        .slice(0, 20)
        .map(e => `(${e.student_id}, ${e.calendar_day_id})`)
        .join(', ')
    : ''

  return createPortal(
    <div className="attendance-modal-overlay">
      <div className="attendance-modal-container" role="dialog" aria-modal="true">
        <div className="attendance-modal-header">
          <div className="attendance-header-icon">
            <ShieldAlert size={24} />
          </div>
          <div className="u-flex-1">
            <h2 className="attendance-modal-title">Cannot Seal Term</h2>
            <p className="attendance-modal-subtitle">Attendance is incomplete for active students on OPEN days.</p>
          </div>
          <button onClick={onClose} className="attendance-close-btn" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="attendance-modal-body">
          <div className="attendance-table-wrap">
            <table className="attendance-blocker-table">
              <thead>
                <tr>
                  <th>Class/Form</th>
                  <th>Teacher</th>
                  <th>Missing students</th>
                </tr>
              </thead>
              <tbody>
                {rows && rows.length ? (
                  rows.map((r, idx) => (
                    <tr key={`${r.form_id || 'na'}-${idx}`}>
                      <td className="attendance-cell-class">
                        {r.form_name || 'N/A'}
                        {r.form_id ? (
                          <span className="attendance-cell-sub">(form_id={r.form_id})</span>
                        ) : null}
                      </td>
                      <td className="attendance-cell-teacher">{r.teacher_name || 'Unassigned'}</td>
                      <td className="attendance-cell-count">{r.missing_students_count || 0}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3} className="u-text-muted">No detailed breakdown available.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {(exampleText || rawDetail) && (
            <div className="attendance-examples">
              <div className="attendance-examples-title">Examples</div>
              {exampleText ? (
                <div className="attendance-examples-text">{exampleText}</div>
              ) : null}
              {rawDetail && (!exampleText || exampleText.length === 0) ? (
                <pre className="attendance-raw-detail">{rawDetail}</pre>
              ) : null}
            </div>
          )}
        </div>

        <div className="attendance-modal-footer">
          <div className="attendance-footer-alert">
            <Lock size={16} />
            <span>Seal Term is blocked until every active student has attendance for all OPEN days.</span>
          </div>
          <PremiumButton variant="secondary" size="md" onClick={onClose}>
            Got it
          </PremiumButton>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default AttendanceBlockerModal

