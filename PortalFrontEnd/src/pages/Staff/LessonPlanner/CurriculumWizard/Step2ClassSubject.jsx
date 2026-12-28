import { useEffect, useRef } from 'react';
import { BookOpen, Check } from 'lucide-react';

export default function Step2ClassSubject({
  selectedLevel,
  selectedSubject,
  selectedLanguageVariant,
  handleLanguageVariantChange,
  levelOptions,
  subjectOptions,
  isChangingLevel,
  levelSelectRef,
  handleLevelChange,
  handleSubjectChange,
  setIsChangingLevel,
  progressStepIndex = 1,
}) {
  const languageVariantSectionRef = useRef(null);
  const prevSubjectRef = useRef(selectedSubject);

  useEffect(() => {
    const justSelectedGhanaian =
      prevSubjectRef.current !== 'Ghanaian Language' &&
      selectedSubject === 'Ghanaian Language';
    const needsVariantChoice =
      selectedSubject === 'Ghanaian Language' && !selectedLanguageVariant;

    prevSubjectRef.current = selectedSubject;

    if (!justSelectedGhanaian && !needsVariantChoice) return undefined;

    const frame = window.requestAnimationFrame(() => {
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      languageVariantSectionRef.current?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'center',
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [selectedSubject, selectedLanguageVariant]);

  return (
    <div className="wizard-step-container class-subject-step">
      <header className="class-subject-intro">
        <p className="class-subject-eyebrow">Step {progressStepIndex + 1} · Curriculum calibration</p>
        <h1>Choose your class and subject</h1>
        <p>Pick the learners and subject you’re planning for. You can change these choices later.</p>
      </header>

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

        {selectedSubject === 'Ghanaian Language' && (
          <section ref={languageVariantSectionRef} className="curriculum-choice-section class-subject-section-card" aria-labelledby="curriculum-language-variant-label">
            <div className="curriculum-choice-heading">
              <span id="curriculum-language-variant-label" className="selector-label">3. Choose the Ghanaian language</span>
              <span>Use the exact language variety taught in this class.</span>
            </div>
            <div className="curriculum-subject-grid" role="group" aria-labelledby="curriculum-language-variant-label">
              {[
                { value: 'Asante Twi', label: 'Asante Twi' },
                { value: 'Akuapem Twi', label: 'Akuapem Twi' },
                { value: 'Fante', label: 'Fante' },
              ].map((option) => (
                <button
                  type="button"
                  key={option.value}
                  className={`curriculum-choice-card curriculum-subject-card${selectedLanguageVariant === option.value ? ' is-selected' : ''}`}
                  aria-pressed={selectedLanguageVariant === option.value}
                  onClick={() => handleLanguageVariantChange(option.value)}
                >
                  <span className="curriculum-subject-initial" aria-hidden="true">{option.label.charAt(0).toUpperCase()}</span>
                  <span className="curriculum-choice-name">{option.label}</span>
                  {selectedLanguageVariant === option.value && <Check size={17} className="curriculum-subject-check" aria-hidden="true" />}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      <aside className="class-subject-tip">
        <BookOpen size={18} aria-hidden="true" />
        <p><strong>Helpful tip</strong> Choose the class and subject for this material. You can create materials for other subjects anytime.</p>
      </aside>

    </div>
  );
}
