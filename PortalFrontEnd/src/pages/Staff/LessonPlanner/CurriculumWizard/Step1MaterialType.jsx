import { CalendarDays, Check, GraduationCap, Layers, Sparkles } from 'lucide-react';
import { useRef } from 'react';

export default function Step1MaterialType({
  visibleStepsCount,
  docType,
  handleDocTypeChange,
  goToStep,
}) {
  const optionsRef = useRef([]);
  const options = [
    { id: 'lesson_plan', label: 'Weekly Lesson Plan', badge: 'Teacher', Icon: CalendarDays, iconClass: 'icon--indigo', badgeClass: 'badge--indigo', title: 'Weekly Lesson Plan', description: 'Plan a week of teaching with learning objectives, lesson starters, activities and assessments based on your selected NaCCA indicators.', chips: ['1-5 Lessons', 'GES-aligned'] },
    { id: 'learner_notes', label: 'Study Notes & Exercises', badge: 'Learner', Icon: GraduationCap, iconClass: 'icon--emerald', badgeClass: 'badge--emerald', title: 'Study Notes & Exercises', description: 'Create learner-friendly explanations, summaries and practice questions for a selected NaCCA indicator.', chips: ['Study notes', 'Practice questions', 'Revision'] },
    { id: 'coverage_plan', label: 'Complete Indicator Guide', badge: 'Full coverage', Icon: Layers, iconClass: 'icon--purple', badgeClass: 'badge--purple', title: 'Complete Indicator Guide', description: 'Work through every curriculum exemplar under one indicator with detailed explanations and teaching guidance.', chips: ['All exemplars', 'Full coverage', 'Mastery support'] },
  ];

  const handleCardKeyDown = (event, index) => {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    let nextIndex = index;
    if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = options.length - 1;
    else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % options.length;
    else nextIndex = (index - 1 + options.length) % options.length;
    optionsRef.current[nextIndex]?.focus();
    handleDocTypeChange(options[nextIndex].id);
  };

  return (
    <div className="wizard-step-container">
      <div className="step-section-heading">
        <div className="step-section-badge">
          <Sparkles size={13} />
          <span>Step 1 of {visibleStepsCount}</span>
        </div>
        <h2 className="step-section-title">What would you like to create?</h2>
        <p className="step-section-desc">Choose the type of material you need. You can select your class and NaCCA indicator in the next steps.</p>
      </div>

      <div className="experience-types-grid" role="radiogroup" aria-label="Material types">
        {options.map(({ id, Icon, iconClass, badgeClass, badge, title, description, chips }, index) => {
          const selected = docType === id;
          return (
            <button
              key={id}
              ref={(element) => { optionsRef.current[index] = element; }}
              type="button"
              className={`experience-type-card card--${id.replace('_', '-')} ${selected ? 'is-active' : ''}`}
              role="radio"
              aria-checked={selected}
              aria-label={`${title}${badge ? `, ${badge}` : ''}`}
              tabIndex={selected || (!docType && index === 0) ? 0 : -1}
              onClick={() => handleDocTypeChange(id)}
              onKeyDown={(event) => handleCardKeyDown(event, index)}
              onDoubleClick={() => goToStep(2)}
            >
              <span className="card-top-row">
                <span className="card-top-identity">
                  <span className={`experience-type-icon ${iconClass}`}><Icon size={22} aria-hidden="true" /></span>
                  <span className={`card-audience-badge ${badgeClass}`}>{badge}</span>
                </span>
              </span>
              <span className="card-radio-indicator" aria-hidden="true">{selected && <Check size={13} strokeWidth={3} />}</span>
              <span className="card-main-row">
                <span className="card-copy-block">
                  <span className="experience-type-title">{title}</span>
                  <span className="experience-type-desc">{description}</span>
                </span>
              </span>
              <span className="card-feature-chips" aria-hidden="true">
                {chips.map((chip) => <span className="feature-chip" key={chip}>{chip}</span>)}
              </span>
            </button>
          );
        })}
      </div>

      <p className="selector-hint" role="status">
        {docType ? 'You can change this later.' : 'Choose a material type to continue.'}
      </p>
    </div>
  );
}
