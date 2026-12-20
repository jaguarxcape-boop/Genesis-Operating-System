import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Atom,
  Calculator,
  CheckCircle2,
  Clock,
  EyeOff,
  Globe2,
  Landmark,
  Lightbulb,
  Orbit,
  Palette,
  Sparkles,
} from 'lucide-react';
import { STUDY_NOTES_FACTS } from './studyNotesFacts';
import './StudyNotesGeneratingView.css';

const THEME_ICONS = {
  geography: Globe2,
  science: Atom,
  space: Orbit,
  math: Calculator,
  history: Landmark,
  arts: Palette,
  tip: Lightbulb,
};

const HIDE_TIPS_STORAGE_KEY = 'genesis_study_notes_hide_tips';

const SECTION_CHIPS = [
  {
    id: 'definitions',
    label: 'Definitions',
    detail: 'Precise, context-rich meanings for key terms rather than bare dictionary fragments.',
  },
  {
    id: 'explanations',
    label: 'Deep Explanations',
    detail: 'Thorough step-by-step mechanisms, causes, effects, and real-life Ghanaian applications.',
  },
  {
    id: 'examples',
    label: 'Worked Examples',
    detail: 'Complete walkthroughs showing the setup, reasoning, and final conclusion.',
  },
  {
    id: 'misconceptions',
    label: 'Misconceptions',
    detail: 'Common learner mistakes explained clearly so you can address them before they stick.',
  },
  {
    id: 'questions',
    label: 'Review Questions',
    detail: 'Multi-level check-for-understanding questions with concise answer guidance.',
  },
];

function formatElapsed(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export default function StudyNotesGeneratingView({ hasSourceMaterial = false }) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [selectedChipId, setSelectedChipId] = useState('explanations');
  const [factIndex, setFactIndex] = useState(() => (
    Math.floor(Math.random() * STUDY_NOTES_FACTS.length)
  ));
  const [tipsHidden, setTipsHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDE_TIPS_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const steps = useMemo(() => [
    'Verifying NaCCA content standard & indicator scope',
    hasSourceMaterial
      ? 'Analyzing your uploaded source material'
      : 'Mapping core concepts & key definitions',
    'Writing detailed explanations, worked examples & misconceptions',
    'Assembling key terms, review questions & printable layout',
  ], [hasSourceMaterial]);

  // Advance stages smoothly while waiting for the API response.
  const activeStepIndex = elapsedSeconds < 2 ? 0 : elapsedSeconds < 6 ? 1 : elapsedSeconds < 16 ? 2 : 3;
  const progressPercent = Math.min(92, Math.round(18 + elapsedSeconds * 3.4));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (tipsHidden) return undefined;
    const rotator = window.setInterval(() => {
      setFactIndex((prev) => (prev + 1) % STUDY_NOTES_FACTS.length);
    }, 9000);
    return () => window.clearInterval(rotator);
  }, [tipsHidden]);

  const toggleTipsHidden = (hidden) => {
    setTipsHidden(hidden);
    try {
      localStorage.setItem(HIDE_TIPS_STORAGE_KEY, String(hidden));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  };

  const activeChip = SECTION_CHIPS.find((chip) => chip.id === selectedChipId) || SECTION_CHIPS[0];
  const currentFact = STUDY_NOTES_FACTS[factIndex];
  const FactThemeIcon = THEME_ICONS[currentFact.theme] || Lightbulb;

  return (
    <div className="sn-generating-wrap">
      <div className="sn-progress-meta">
        <div className="sn-progress-track" role="progressbar" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100}>
          <span className="sn-progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>
        <span className="sn-elapsed-badge" aria-live="off">
          <Clock size={13} aria-hidden="true" />
          <span>{formatElapsed(elapsedSeconds)} · Usually 15–30s</span>
        </span>
      </div>

      <div className="skeleton-steps sn-steps-list">
        {steps.map((label, index) => {
          const isDone = index < activeStepIndex;
          const isActive = index === activeStepIndex;
          const stateClass = isDone
            ? 'sk-step--done'
            : isActive
              ? 'sk-step--active sk-step--spin'
              : 'sk-step--pending';
          return (
            <div key={label} className={`sk-step ${stateClass}`}>
              {isDone ? <CheckCircle2 size={16} aria-hidden="true" /> : <Clock size={16} aria-hidden="true" />}
              <span>{label}</span>
            </div>
          );
        })}
      </div>

      <div className="sn-chips-card" aria-label="What is being included in your study notes">
        <div className="sn-chips-header">
          <Sparkles size={14} aria-hidden="true" />
          <span>Included in your study notes (tap to preview):</span>
        </div>
        <div className="sn-chips-row" role="tablist" aria-label="Study notes sections">
          {SECTION_CHIPS.map((chip, idx) => {
            const unlocked = activeStepIndex >= Math.min(3, Math.floor(idx / 2));
            const selected = chip.id === selectedChipId;
            return (
              <button
                key={chip.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`sn-chip${selected ? ' is-selected' : ''}${unlocked ? ' is-unlocked' : ''}`}
                onClick={() => setSelectedChipId(chip.id)}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
        <p className="sn-chip-detail" role="status" aria-live="polite">
          {activeChip.detail}
        </p>
      </div>

      {!tipsHidden ? (
        <aside className="sn-fact-card" aria-label="Did you know and teaching tips">
          <div className={`sn-fact-thumb${!currentFact.image ? ` is-themed is-theme-${currentFact.theme}` : ''}`}>
            {currentFact.image ? (
              <img src={currentFact.image} alt={currentFact.imageAlt} />
            ) : (
              <div className="sn-fact-illustration" aria-hidden="true">
                <FactThemeIcon size={38} strokeWidth={1.75} />
              </div>
            )}
          </div>
          <div className="sn-fact-body">
            <div className="sn-fact-topline">
              <span className="sn-fact-badge">
                <Lightbulb size={13} aria-hidden="true" />
                <span>{currentFact.category}</span>
              </span>
              <button
                type="button"
                className="sn-fact-hide"
                onClick={() => toggleTipsHidden(true)}
                aria-label="Hide tips"
              >
                <EyeOff size={13} aria-hidden="true" />
                <span>Hide tips</span>
              </button>
            </div>
            <strong className="sn-fact-title">{currentFact.title}</strong>
            <p className="sn-fact-text">{currentFact.body}</p>
            <div className="sn-fact-actions">
              <button
                type="button"
                className="sn-fact-next"
                onClick={() => setFactIndex((prev) => (prev + 1) % STUDY_NOTES_FACTS.length)}
              >
                <span>Next fact</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        </aside>
      ) : (
        <div className="sn-fact-restore">
          <button
            type="button"
            className="sn-fact-restore-btn"
            onClick={() => toggleTipsHidden(false)}
          >
            <Lightbulb size={14} aria-hidden="true" />
            <span>Show fun facts &amp; tips while waiting</span>
          </button>
        </div>
      )}
    </div>
  );
}
