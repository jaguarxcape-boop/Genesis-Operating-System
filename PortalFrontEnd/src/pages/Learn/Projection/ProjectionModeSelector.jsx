import { Presentation, ClipboardCheck, Zap } from 'lucide-react';

export const PROJECTION_MODES = [
  {
    id: 'interactive',
    label: 'Interactive Stage',
    shortLabel: 'Interactive',
    icon: Presentation,
    tooltip: 'Guided teaching mode: live reveal, distractor elimination, classroom discussion'
  },
  {
    id: 'test',
    label: 'Test & Assessment',
    shortLabel: 'Test Mode',
    icon: ClipboardCheck,
    tooltip: 'Exam mode: blind selection, "I don\'t know" skip, locked answers until submission'
  },
  {
    id: 'timed',
    label: 'Timed Challenge',
    shortLabel: 'Timed Sprint',
    icon: Zap,
    tooltip: 'Paced sprint: countdown timer per question, exam pacing pressure'
  }
];

export default function ProjectionModeSelector({
  currentMode,
  onChangeMode,
  disabled = false
}) {
  return (
    <div
      className="projection-mode-selector"
      role="radiogroup"
      aria-label="Projection Presentation Mode"
    >
      {PROJECTION_MODES.map((mode) => {
        const Icon = mode.icon;
        const isActive = currentMode === mode.id;

        return (
          <button
            key={mode.id}
            type="button"
            role="radio"
            aria-checked={isActive}
            disabled={disabled}
            className={`projection-mode-btn ${isActive ? 'is-active' : ''}`}
            onClick={() => {
              if (!isActive) {
                onChangeMode(mode.id);
              }
            }}
            title={mode.tooltip}
            aria-label={`${mode.label}: ${mode.tooltip}`}
          >
            <Icon size={14} className="projection-mode-icon" aria-hidden="true" />
            <span className="projection-mode-label">{mode.label}</span>
            <span className="projection-mode-short-label">{mode.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
