import { useRef } from 'react';
import { Check, Plus, Target, Trash2, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import ActionVerbPicker from './ActionVerbPicker';

export default function LessonObjectivesModal({
  indicator,
  onClose,
  getIndicatorPi,
  setIndicatorPiLine,
  addIndicatorPiLine,
  removeIndicatorPiLine,
  onSelect,
}) {
  const objectiveInputRefs = useRef(new Map());
  if (!indicator) return null;

  const rawPi = getIndicatorPi(indicator.code);
  const objectives = rawPi ? rawPi.split('\n') : [''];
  const validCount = rawPi ? rawPi.split('\n').filter((line) => line.trim()).length : 0;
  const setObjectiveInputRef = (index) => (element) => {
    if (element) objectiveInputRefs.current.set(index, element);
    else objectiveInputRefs.current.delete(index);
  };
  const getObjectiveInputRef = (index) => () => objectiveInputRefs.current.get(index);

  return createPortal(
    <div
      className="objective-modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        className="objective-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="objective-modal-title"
      >
        <div className="objective-modal-header">
          <div className="objective-modal-header-main">
            <div className="objective-modal-eyebrow">
              <Target size={15} className="objective-modal-icon" />
              <span>Lesson Performance Objectives</span>
              <span className="objective-modal-badge">{indicator.code}</span>
            </div>
            <h3 id="objective-modal-title" className="objective-modal-title">
              {indicator.description}
            </h3>
          </div>
          <button
            type="button"
            className="objective-modal-close-btn"
            onClick={onClose}
            aria-label={`Close objectives for ${indicator.code}`}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="objective-modal-body">
          <p className="objective-verb-instructions">
            Open the action verb picker beneath an objective to browse or search the full list.
          </p>

          <div className="objective-inputs-list" role="group" aria-label={`Objectives for ${indicator.code}`}>
            {objectives.map((objective, objectiveIndex, lines) => (
              <div className="objective-input-row" key={`${indicator.code}-modal-obj-${objectiveIndex}`}>
                <span className="objective-row-num">{objectiveIndex + 1}</span>
                <div className="objective-field-stack">
                  <div className="objective-input-wrapper">
                    <input
                      ref={setObjectiveInputRef(objectiveIndex)}
                      type="text"
                      className={`objective-input-field ${objective.trim() ? 'is-filled' : ''}`}
                      value={objective}
                      onChange={(event) => setIndicatorPiLine(indicator.code, objectiveIndex, event.target.value)}
                      placeholder="Learners can..."
                      aria-label={`Objective ${objectiveIndex + 1} for ${indicator.code}`}
                      autoFocus={objectiveIndex === 0}
                    />
                    <button
                      type="button"
                      className="objective-delete-btn"
                      onClick={() => removeIndicatorPiLine(indicator.code, objectiveIndex)}
                      disabled={lines.length === 1 && !objective.trim()}
                      aria-label={`Remove objective ${objectiveIndex + 1}`}
                      title="Remove objective"
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                  <ActionVerbPicker
                    id={`${indicator.code}-objective-${objectiveIndex}`}
                    value={objective}
                    onChange={(value) => setIndicatorPiLine(indicator.code, objectiveIndex, value)}
                    inputRef={getObjectiveInputRef(objectiveIndex)}
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            className="objective-add-btn"
            onClick={() => addIndicatorPiLine(indicator.code)}
          >
            <Plus size={15} aria-hidden="true" />
            <span>Add another objective</span>
          </button>
        </div>

        <div className="objective-modal-footer">
          <div className={`objective-status-badge ${validCount > 0 ? 'is-valid' : 'is-empty'}`}>
            {validCount > 0 ? (
              <>
                <Check size={14} strokeWidth={2.8} />
                <span>{validCount} {validCount === 1 ? 'objective' : 'objectives'} entered</span>
              </>
            ) : (
              <span>No objectives entered yet</span>
            )}
          </div>
          <div className="objective-footer-actions">
            <button type="button" className="btn-objective-cancel" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-objective-done"
              onClick={() => {
                onClose();
                onSelect();
              }}
            >
              <Check size={16} strokeWidth={2.6} />
              <span>Done</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
