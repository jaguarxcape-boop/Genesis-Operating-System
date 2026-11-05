import { BookOpen, Check } from 'lucide-react';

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
  visibleSteps,
  progressStepIndex,
  canGoToStep,
  stepCompleted,
}) {
  return (
    <div className="wizard-step-container class-subject-step">
      <header className="class-subject-intro">
        <p className="class-subject-eyebrow">Teacher workspace</p>
        <h1>Choose your class and subject</h1>
        <p>Pick the learners and subject you’re planning for. You can change these choices later.</p>
      </header>

      <section className="class-subject-progress" aria-label="Your progress">
        <div className="class-subject-progress-heading">
          <strong>Your progress</strong>
          <span>Step {progressStepIndex + 1} of {visibleSteps.length}</span>
        </div>
        <nav className="class-subject-progress-nav" aria-label="Lesson plan steps">
          <ol
            className="class-subject-progress-list"
            style={{
              gridTemplateColumns: `repeat(${visibleSteps.length}, minmax(86px, 1fr))`,
              minWidth: `${visibleSteps.length * 86}px`,
            }}
          >
            {visibleSteps.map((step, index) => {
              const isActive = step.id === 2;
              const isCompleted = stepCompleted(step.id);
              const canClick = canGoToStep(step.id);

              return (
                <li
                  className={`class-subject-progress-item${isActive ? ' is-active' : ''}${isCompleted ? ' is-completed' : ''}`}
                  key={step.id}
                >
                  <button
                    type="button"
                    className="class-subject-progress-step"
                    onClick={() => canClick && goToStep(step.id)}
                    disabled={!canClick}
                    aria-label={`Step ${index + 1}: ${step.label}`}
                    aria-current={isActive ? 'step' : undefined}
                  >
                    <span className="class-subject-progress-number" aria-hidden="true">
                      {isCompleted && !isActive ? <Check size={15} strokeWidth={2.8} /> : index + 1}
                    </span>
                    <span className="class-subject-progress-label">{step.label}</span>
                  </button>
                  {index < visibleSteps.length - 1 && (
                    <span
                      className={`class-subject-progress-connector${index < progressStepIndex ? ' is-completed' : ''}`}
                      aria-hidden="true"
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      </section>

      <div className="compact-form-stack class-subject-sections">
        <section className="curriculum-choice-section class-subject-section-card" aria-labelledby="curriculum-level-label">
            <div className="curriculum-choice-heading">
              <span id="curriculum-level-label" className="selector-label">1. Choose a class</span>
              <span>Choose the grade level. You can change this anytime.</span>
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
        </section>

        <section className={`curriculum-choice-section class-subject-section-card${!selectedLevel ? ' is-locked' : ''}`} aria-labelledby="curriculum-subject-label">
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
        </section>
      </div>

      <aside className="class-subject-tip">
        <BookOpen size={18} aria-hidden="true" />
        <p><strong>Helpful tip</strong> Choose the subject you’re teaching this week. You can create plans for other subjects later.</p>
      </aside>
    </div>
  );
}
