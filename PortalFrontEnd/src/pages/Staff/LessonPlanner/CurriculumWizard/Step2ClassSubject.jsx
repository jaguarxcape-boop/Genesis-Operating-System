import { AlertCircle, ArrowLeft, BookOpen, Check } from 'lucide-react';

export default function Step2ClassSubject({
  selectedLevel,
  selectedSubject,
  levelOptions,
  subjectOptions,
  isChangingLevel,
  levelSelectRef,
  handleLevelChange,
  handleSubjectChange,
  setIsChangingLevel,
  goToStep,
}) {
  return (
    <div className="wizard-step-container">
      <div className="step-section-heading">
        <h2 className="step-section-title">Which class and subject?</h2>
        <p className="step-section-desc">Choose a class and subject. Selecting a subject takes you straight to the academic week.</p>
      </div>

      <div className="compact-form-stack">
        <div className="compact-field-card">
          <div className="field-card-label-row">
            <div className="field-card-icon field-card-icon--blue">
              <BookOpen size={18} />
            </div>
            <span className="field-card-title">Subject &amp; Class Level</span>
            {selectedLevel && selectedSubject ? (
              <span className="field-card-pill field-card-pill--success">
                <Check size={12} strokeWidth={2.8} /> {selectedLevel} &bull; {selectedSubject}
              </span>
            ) : (
              <span className="field-card-pill field-card-pill--red">
                <AlertCircle size={12} strokeWidth={2.4} /> * Required
              </span>
            )}
          </div>

          <div className="curriculum-choice-section" aria-labelledby="curriculum-level-label">
            <div className="curriculum-choice-heading">
              <span id="curriculum-level-label" className="selector-label">1. Choose a class</span>
              <span>{selectedLevel || 'Select your learners’ level'}</span>
            </div>
            <div className={`curriculum-level-grid${selectedLevel && !isChangingLevel ? ' is-collapsed' : ''}`} role="group" aria-labelledby="curriculum-level-label">
              {levelOptions.map((name, index) => (
                <button
                  type="button"
                  key={name}
                  ref={index === 0 ? levelSelectRef : undefined}
                  className={`curriculum-choice-card curriculum-level-card${selectedLevel === name ? ' is-selected' : ''}`}
                  aria-pressed={selectedLevel === name}
                  onClick={() => handleLevelChange(name)}
                >
                  {selectedLevel === name && <span className="curriculum-choice-mark" aria-hidden="true"><Check size={15} /></span>}
                  <span className="curriculum-level-number" aria-hidden="true">{name.match(/\d+/)?.[0] || name.slice(0, 1)}</span>
                  <span className="curriculum-choice-name">{name}</span>
                </button>
              ))}
            </div>
            {selectedLevel && !isChangingLevel && (
              <div className="curriculum-selected-level">
                <span><Check size={15} aria-hidden="true" /><strong>{selectedLevel}</strong> selected</span>
                <button type="button" onClick={() => setIsChangingLevel(true)}>Change class</button>
              </div>
            )}
          </div>

          <div className={`curriculum-choice-section${!selectedLevel ? ' is-locked' : ''}`} aria-labelledby="curriculum-subject-label">
            <div className="curriculum-choice-heading">
              <span id="curriculum-subject-label" className="selector-label">2. Choose a subject</span>
              <span>{selectedLevel ? `Choose from ${subjectOptions.length} subjects for ${selectedLevel}` : 'Choose a class to see its subjects'}</span>
            </div>
            {selectedLevel ? (
              <div className="curriculum-subject-grid" role="group" aria-labelledby="curriculum-subject-label">
                {subjectOptions.map((name) => (
                  <button type="button" key={name} className={`curriculum-choice-card curriculum-subject-card${selectedSubject === name ? ' is-selected' : ''}`} aria-pressed={selectedSubject === name} onClick={() => handleSubjectChange(name)}>
                    <span className="curriculum-subject-initial" aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
                    <span className="curriculum-choice-name">{name}</span>
                    {selectedSubject === name && <Check size={17} className="curriculum-subject-check" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            ) : (
              <div className="curriculum-subject-placeholder"><BookOpen size={18} /><span>Your class subjects will appear here.</span></div>
            )}
          </div>
        </div>
      </div>

      <div className="wizard-step-footer">
        <button type="button" className="btn-wizard-back" onClick={() => goToStep(1)}><ArrowLeft size={16} /><span>Back</span></button>
      </div>
    </div>
  );
}
