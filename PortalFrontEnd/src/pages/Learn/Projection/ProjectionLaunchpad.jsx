import { useState, useEffect } from 'react';
import {
  Presentation,
  ClipboardCheck,
  Zap,
  ArrowRight,
  X,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  SlidersHorizontal,
  Lock
} from 'lucide-react';

const MODES = [
  {
    id: 'interactive',
    title: 'Interactive Stage',
    category: 'Classroom Discussion',
    icon: Presentation,
    description: 'Teacher-guided presentation. Discuss questions with the class, eliminate distractors, and reveal answers on demand.',
    features: [
      'Immediate answer reveal on demand',
      'Distractor elimination for debate',
      'Duolingo-style audio feedback'
    ],
    specLabel: 'Pace & Control',
    specIcon: SlidersHorizontal,
    specValue: 'Teacher Remote / Keyboard'
  },
  {
    id: 'test',
    title: 'Test & Assessment',
    category: 'Formal Exam Mode',
    icon: ClipboardCheck,
    description: 'Simulate a formal test. Students answer blindly with answers strictly locked until the full test is submitted.',
    features: [
      'Answers locked until final submission',
      'Mandatory completion with "I don\'t know" skip',
      'Full class scorecard & review walkthrough'
    ],
    specLabel: 'Answer Visibility',
    specIcon: Lock,
    specValue: 'Strict Blind Submission'
  },
  {
    id: 'timed',
    title: 'Timed Challenge',
    category: 'Speed & Pacing',
    icon: Zap,
    description: 'High-tempo retrieval drill. Built for BECE & WASSCE pacing with countdown timer pressure per question.',
    features: [
      'Countdown timer per question',
      'Urgency visual cues & auto-evaluation',
      'Exam speed & fluency training'
    ],
    specLabel: 'Time per question',
    specIcon: Clock,
    specValue: null // Renders duration pills
  }
];

export default function ProjectionLaunchpad({
  batch,
  onSelectMode,
  onClose,
  defaultDuration = 45,
  onChangeDefaultDuration,
  subjective = false,
}) {
  const [selectedModeId, setSelectedModeId] = useState('interactive');
  const [timedDuration, setTimedDuration] = useState(defaultDuration);

  const totalQuestions = batch?.questions?.length || 0;
  const contextLabel = [batch?.indicator?.subject, batch?.indicator?.level]
    .filter(Boolean)
    .join(' · ') || 'Genesis Learn';

  const handleLaunch = (modeId) => {
    const targetMode = subjective ? 'interactive' : (modeId || selectedModeId);
    if (targetMode === 'timed' && onChangeDefaultDuration) {
      onChangeDefaultDuration(timedDuration);
    }
    onSelectMode(targetMode, timedDuration);
  };

  // Keyboard shortcut listener for remote clicker & number keys (1, 2, 3, Enter)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;

      if (e.key === '1') {
        setSelectedModeId('interactive');
      } else if (!subjective && e.key === '2') {
        setSelectedModeId('test');
      } else if (!subjective && e.key === '3') {
        setSelectedModeId('timed');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleLaunch(selectedModeId);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedModeId, timedDuration, subjective]);

  const availableModes = subjective ? MODES.filter((mode) => mode.id === 'interactive') : MODES;
  const selectedMode = availableModes.find((m) => m.id === selectedModeId) || availableModes[0];

  return (
    <div className="projection-launchpad-overlay" role="dialog" aria-modal="true" aria-labelledby="launchpad-title">
      <div className={`projection-launchpad-container${subjective ? ' is-subjective' : ''}`}>
        {/* Header */}
        <div className="projection-launchpad-header">
          <div className="projection-launchpad-brand">
            <div className="projection-launchpad-icon-wrap" aria-hidden="true">
              <Presentation size={22} />
            </div>
            <div className="projection-launchpad-title-block">
              <div className="projection-launchpad-kicker">
                <span>{contextLabel}</span>
                <span className="projection-launchpad-dot">•</span>
                <span>{totalQuestions} Questions</span>
              </div>
              <h2 id="launchpad-title" className="projection-launchpad-title">
                Select Classroom Projection Mode
              </h2>
            </div>
          </div>

          <button
            type="button"
            className="projection-launchpad-close"
            onClick={onClose}
            aria-label="Close projection setup"
            title="Cancel and return (Esc)"
          >
            <X size={20} />
          </button>
        </div>

        {/* Unified single-instance subtitle */}
        <p className="projection-launchpad-subtitle">
          {subjective
            ? 'Present each written question, invite learners to solve it, then reveal the model answer and marking guide.'
            : <>Choose how questions are delivered to the class. <strong>Projection mode is locked while answering</strong> to preserve assessment integrity.</>}
        </p>

        {/* 3-Card Mode Selection Grid */}
        <div className="projection-launchpad-grid" role="radiogroup" aria-label="Select Projection Mode">
          {availableModes.map((mode, idx) => {
            const Icon = mode.icon;
            const isSelected = selectedModeId === mode.id;
            const SpecIcon = mode.specIcon;
            const modeDescription = subjective
              ? 'Teacher-guided presentation. Give learners time to solve each written question, then reveal its model answer and marking guide.'
              : mode.description;
            const modeFeatures = subjective
              ? ['Show the question and available marks', 'Reveal worked answers when ready', 'Review the step-by-step marking guide']
              : mode.features;

            return (
              <div
                key={mode.id}
                className={`projection-launchpad-card ${isSelected ? 'is-selected' : ''} ${mode.id}`}
                onClick={() => setSelectedModeId(mode.id)}
                role="radio"
                aria-checked={isSelected}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedModeId(mode.id);
                  }
                }}
              >
                {/* Top Row: Mode Icon & Clean Selection Indicator */}
                <div className="projection-card-top">
                  <div className={`projection-card-mode-icon is-${mode.id}`}>
                    <Icon size={20} />
                  </div>

                  <div className="projection-card-status-slot">
                    <span className="projection-card-shortcut-num" title={`Press ${idx + 1} to select`}>
                      {idx + 1}
                    </span>
                    <div className={`projection-card-select-badge ${isSelected ? 'is-selected' : ''}`}>
                      {isSelected ? (
                        <CheckCircle2 size={20} className="projection-select-icon-filled" />
                      ) : (
                        <Circle size={20} className="projection-select-icon-hollow" />
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Title & Description */}
                <div className="projection-card-content">
                  <span className="projection-card-kicker-tag">{subjective ? 'Written-response discussion' : mode.category}</span>
                  <h3 className="projection-card-name">{mode.title}</h3>
                  <p className="projection-card-desc">{modeDescription}</p>
                </div>

                {/* Feature Checklist */}
                <ul className="projection-card-feature-list" role="list">
                  {modeFeatures.map((feat, i) => (
                    <li key={i} className="projection-card-feature-item">
                      <Check size={14} className="projection-feature-check" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                {/* Equalized Delivery Specs Slot (Uniform across all 3 cards) */}
                <div className="projection-launchpad-spec-dock">
                  <div className="projection-spec-header">
                    <SpecIcon size={13} className="projection-spec-icon" />
                    <span>{subjective ? 'Pace & control' : mode.specLabel}:</span>
                  </div>

                  {mode.id === 'timed' ? (
                    <div
                      className="projection-duration-pills"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {[30, 45, 60, 90].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          className={`projection-duration-pill ${timedDuration === sec ? 'is-active' : ''}`}
                          onClick={() => setTimedDuration(sec)}
                          aria-label={`${sec} seconds per question`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="projection-spec-pill-badge">
                      <span>{subjective ? 'Teacher-led reveal' : mode.specValue}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer: Command Center with single Launch CTA & Presentation clicker shortcuts */}
        <div className="projection-launchpad-footer">
          <div className="projection-launchpad-tip" aria-label="Keyboard shortcuts">
            <span className="projection-tip-label">Shortcut:</span>
            <span className="projection-kbd-group">
              {!subjective && <>
              <kbd className="projection-kbd-chip">1</kbd>
              <kbd className="projection-kbd-chip">2</kbd>
              <kbd className="projection-kbd-chip">3</kbd>
              <span className="projection-kbd-text">to select</span>
              </>}
              <span className="projection-kbd-dot">•</span>
              <kbd className="projection-kbd-chip">↵ Enter</kbd>
              <span className="projection-kbd-text">to launch</span>
            </span>
          </div>

          <div className="projection-launchpad-footer-actions">
            <button
              type="button"
              className="projection-launchpad-cancel-btn"
              onClick={onClose}
            >
              Cancel
            </button>

            <button
              type="button"
              className={`projection-launchpad-primary-start-btn is-${selectedModeId}`}
              onClick={() => handleLaunch(selectedModeId)}
              title={`Launch ${selectedMode.title}`}
            >
              <span>Launch {selectedMode.title}</span>
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
