import {
  Presentation,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Moon,
  X,
  SettingsIcon
} from 'lucide-react';
import ProjectionTimer from './ProjectionTimer';

export default function ProjectionNavbar({
  batch,
  currentIndex,
  totalQuestions,
  revealedMap,
  onNavigate,
  timerRunning,
  timerSeconds,
  onToggleTimer,
  onExtendTimer,
  isBlackout,
  onToggleBlackout,
  isFullscreen,
  onToggleFullscreen,
  showSettings,
  onToggleSettings,
  onClose,
  contrastMode,
  colorBlindnessMode
}) {
  const hasActiveModifiers = contrastMode !== 'medium' || colorBlindnessMode !== 'none';

  return (
    <header className="projection-smart-navbar">
      {/* Left: Brand & Academic Context */}
      <div className="projection-navbar-left">
        <div className="projection-navbar-brand">
          <Presentation size={19} className="projection-brand-icon" aria-hidden="true" />
          <span className="projection-brand-text">Classroom Stage</span>
        </div>

        <span className="projection-navbar-divider" aria-hidden="true">/</span>

        <span className="projection-navbar-context" title="Active Subject & Grade">
          {[batch?.indicator?.subject, batch?.indicator?.level]
            .filter(Boolean)
            .join(' · ') || 'Genesis Learn'}
        </span>
      </div>

      {/* Center: Smart Question Matrix / Breadcrumb Bar */}
      <div className="projection-navbar-center" role="navigation" aria-label="Question Navigator">
        <div className="projection-matrix-track">
          {batch?.questions?.map((q, idx) => {
            const isActive = idx === currentIndex;
            const isRevealed = Boolean(revealedMap[idx]);

            return (
              <button
                key={q.id ?? idx}
                type="button"
                className={`projection-matrix-pill ${isActive ? 'is-active' : ''} ${isRevealed ? 'is-revealed' : ''}`}
                onClick={() => onNavigate(idx)}
                title={`Question ${idx + 1}: ${String(q.question_text || '').substring(0, 45)}...`}
                aria-label={`Jump to question ${idx + 1}${isRevealed ? ' (Answered)' : ''}`}
                aria-current={isActive ? 'step' : undefined}
              >
                <span className="projection-matrix-num">{idx + 1}</span>
                {isRevealed && <span className="projection-matrix-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Controls & Settings Toggle */}
      <div className="projection-navbar-right">
        {/* Pacing Timer */}
        <ProjectionTimer
          timerRunning={timerRunning}
          timerSeconds={timerSeconds}
          onToggleTimer={onToggleTimer}
          onExtendTimer={onExtendTimer}
        />

        <div className="projection-navbar-actions">
          {/* Blackout / Whiteboard Curtain */}
          <button
            type="button"
            className={`projection-nav-action-btn ${isBlackout ? 'is-active' : ''}`}
            onClick={onToggleBlackout}
            title="Blackout Screen / Focus on Board (B)"
            aria-label="Toggle screen blackout for classroom discussion"
          >
            <Moon size={16} />
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            className={`projection-nav-action-btn ${isFullscreen ? 'is-active' : ''}`}
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen (F)' : 'Enter Fullscreen (F)'}
            aria-label="Toggle fullscreen"
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>

          {/* Dedicated Settings Tray Toggle */}
          <button
            type="button"
            className={`projection-nav-action-btn projection-settings-trigger ${showSettings ? 'is-open' : ''} ${hasActiveModifiers ? 'has-badge' : ''}`}
            onClick={() => onToggleSettings(!showSettings)}
            title="Projection Settings (S)"
            aria-label="Toggle projection settings drawer"
            aria-expanded={showSettings}
          >
            <SlidersHorizontal size={16} />
            <span className="projection-settings-label"><SettingsIcon /></span>
            {hasActiveModifiers && (
              <span className="projection-settings-indicator-dot" title="Accessibility mode active" />
            )}
          </button>

          {/* Exit Modal Button */}
          <button
            type="button"
            className="projection-nav-action-btn projection-exit-btn"
            onClick={onClose}
            title="Exit Projection Mode (Esc)"
            aria-label="Exit projection mode"
          >
            <X size={18} />
          </button>
        </div>
      </div>
    </header>
  );
}
