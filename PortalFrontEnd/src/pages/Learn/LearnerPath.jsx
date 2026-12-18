import { BookOpen, ClipboardList, Clock3, ListFilter, PencilLine, Route, Sprout } from 'lucide-react';

const STEPS = [
  { id: 'topic', title: 'Choose a topic', description: 'Pick what you want to learn.', Icon: ListFilter },
  { id: 'practice', title: 'Quick practice', description: 'Try a few warm-up questions.', Icon: PencilLine },
  { id: 'review', title: 'Review & plan', description: 'Choose what to work on.', Icon: ClipboardList },
  { id: 'lesson', title: 'Guided lesson', description: 'Learn one objective at a time.', Icon: BookOpen },
  { id: 'next', title: 'Keep growing', description: 'Take another step when you’re ready.', Icon: Sprout },
];

export default function LearnerPath({ current }) {
  const active = current === 'objectives' ? 'review' : current;
  const activeIndex = Math.max(0, STEPS.findIndex(({ id }) => id === active));
  return (
    <aside className="learner-path" aria-label="Your learning path">
      <div className="learner-path-heading">
        <span className="learner-path-heading-icon"><Route size={21} aria-hidden="true" /></span>
        <div><h2>Your learning path</h2><p>Small steps make big things.</p></div>
      </div>
      <div className="learner-path-mobile" aria-label={`Step ${activeIndex + 1} of ${STEPS.length}: ${STEPS[activeIndex].title}`}>
        <div><strong>Step {activeIndex + 1} of {STEPS.length}</strong><span>{STEPS[activeIndex].title}</span></div>
        <progress value={activeIndex + 1} max={STEPS.length} aria-hidden="true" />
      </div>
      <ol>
        {STEPS.map(({ id, title, description, Icon }, index) => {
          const state = index < activeIndex ? 'is-complete' : index === activeIndex ? 'is-current' : 'is-upcoming';
          const status = index < activeIndex ? 'Done' : index === activeIndex ? 'You’re here' : index === activeIndex + 1 ? 'Up next' : 'Coming up';
          return (
          <li key={id} className={state} aria-current={id === active ? 'step' : undefined}>
            <span className="learner-path-icon"><Icon size={18} aria-hidden="true" /></span>
            <span className="learner-path-copy"><strong>{title}</strong><small>{description}</small></span>
            <span className="learner-path-current">{status}</span>
          </li>
          );
        })}
      </ol>
      <p className="learner-path-footnote"><Clock3 size={16} aria-hidden="true" /> Learn at your own pace</p>
    </aside>
  );
}

export function LearnerProgress({ label, value, max, caption, className = '' }) {
  return (
    <div className={`learner-progress ${className}`.trim()}>
      <div className="learner-progress-heading">{caption && <span className="learner-progress-caption">{caption}</span>}<span>{label}</span></div>
      <progress aria-label={label} value={value} max={max} />
    </div>
  );
}
