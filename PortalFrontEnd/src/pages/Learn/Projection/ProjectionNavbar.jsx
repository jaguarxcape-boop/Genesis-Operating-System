import {
  Presentation,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Moon,
  X,
  Settings as SettingsIcon,
  HelpCircle,
  CheckCircle2,
  XCircle,
  FileCheck,
  Zap
} from 'lucide-react';

export default function ProjectionNavbar({
  batch,
  currentIndex,
  totalQuestions,
  revealedMap = {},
  onNavigate,
  isBlackout,
  onToggleBlackout,
  isFullscreen,
  onToggleFullscreen,
  showSettings,
  onToggleSettings,
  onClose,
  contrastMode,
  colorBlindnessMode,
  // Three Modes Props
  mode = 'interactive',
  onChangeMode,
  testAnswers = {},
  testSkipped = {},
  isReviewMode = false,
  unansweredHighlightIndices = new Set(),
  isTestSubmitted = false,
  isSessionComplete = false
}) {
  const hasActiveModifiers = contrastMode !== 'medium' || colorBlindnessMode !== 'none';

  // Test mode metrics
  const isTest = mode === 'test';
  let resolvedCount = 0;
  if (isTest && !isReviewMode) {
    batch?.questions?.forEach((_, idx) => {
      if (testAnswers[idx] || testSkipped[idx]) {
        resolvedCount += 1;
      }
    });
  }

  return (
    <header className={`projection-smart-navbar${isSessionComplete ? ' is-session-complete' : ''}`}>
      {/* Left: Brand, Context & Mode Selector */}
      <div className="projection-navbar-left">
        <div className="projection-navbar-brand">
          <Presentation size={19} className="projection-brand-icon" aria-hidden="true" />
          <span className="projection-brand-text">Classroom Stage</span>
        </div>

        <span className="projection-navbar-divider" aria-hidden="true">/</span>

        <span className="projection-navbar-context" title="Active Subject & Grade">
          {[batch?.indicator?.subject, batch?.indicator?.level]
            .filter(Boolean)
            .join(' · ') || 'GenesisOs AI Coach'}
        </span>

        {/* Active Locked Mode Indicator (Locked during answering session) */}
        {!isReviewMode && (
          <div className={`projection-navbar-mode-badge is-${mode}`} title={`Active mode: ${mode} (locked while answering)`}>
            {mode === 'test' ? (
              <>
                <FileCheck size={14} />
                <span>Test Mode</span>
              </>
            ) : mode === 'timed' ? (
              <>
                <Zap size={14} />
                <span>Timed Sprint</span>
              </>
            ) : (
              <>
                <Presentation size={14} />
                <span>Interactive</span>
              </>
            )}
          </div>
        )}

        {/* Review Mode Badge */}
        {isReviewMode && (
          <div className="projection-navbar-review-tag">
            <FileCheck size={14} />
            <span>Answer Walkthrough</span>
          </div>
        )}
      </div>

      {/* Center: Smart Question Matrix / Breadcrumb Bar */}
      {!isSessionComplete && (
        <div className="projection-navbar-center" role="navigation" aria-label="Question Navigator">
        <div className="projection-matrix-track">
          {batch?.questions?.map((q, idx) => {
            const isActive = idx === currentIndex;
            const isRevealed = Boolean(revealedMap[idx]);

            // Test mode state for this question
            const hasAnswer = Boolean(testAnswers[idx]);
            const isQuestionSkipped = Boolean(testSkipped[idx]);
            const isHighlightMissing = unansweredHighlightIndices.has(idx);

            // Review mode state
            let reviewClass = '';
            if (isReviewMode) {
              if (isQuestionSkipped) reviewClass = 'is-review-skipped';
              else if (testAnswers[idx] === q.correct_answer) reviewClass = 'is-review-correct';
              else reviewClass = 'is-review-incorrect';
            }

            let pillClasses = `projection-matrix-pill ${isActive ? 'is-active' : ''} ${reviewClass}`;

            if (mode === 'interactive') {
              if (isRevealed) pillClasses += ' is-revealed';
            } else if (mode === 'test' && !isReviewMode) {
              if (hasAnswer) pillClasses += ' is-test-answered';
              if (isQuestionSkipped) pillClasses += ' is-test-skipped';
              if (isHighlightMissing) pillClasses += ' is-highlight-missing';
            }

            return (
              <button
                key={q.id ?? idx}
                type="button"
                className={pillClasses}
                onClick={() => onNavigate(idx)}
                title={`Question ${idx + 1}: ${String(q.question_text || '').substring(0, 45)}...`}
                aria-label={`Jump to question ${idx + 1}${
                  isReviewMode
                    ? isQuestionSkipped
                      ? ' (Skipped)'
                      : testAnswers[idx] === q.correct_answer
                        ? ' (Correct)'
                        : ' (Incorrect)'
                    : isTest
                      ? hasAnswer
                        ? ' (Answered)'
                        : isQuestionSkipped
                          ? ' (Skipped)'
                          : ' (Unanswered)'
                      : isRevealed
                        ? ' (Revealed)'
                        : ''
                }`}
                aria-current={isActive ? 'step' : undefined}
              >
                <span className="projection-matrix-num">{idx + 1}</span>

                {/* Interactive Mode Revealed Dot */}
                {mode === 'interactive' && isRevealed && (
                  <span className="projection-matrix-dot" aria-hidden="true" />
                )}

                {/* Test Mode Indicator Icons/Dots */}
                {mode === 'test' && !isReviewMode && (
                  <>
                    {hasAnswer && <span className="projection-matrix-answered-dot" aria-hidden="true" />}
                    {isQuestionSkipped && (
                      <span className="projection-matrix-skipped-icon" aria-hidden="true">
                        <HelpCircle size={10} />
                      </span>
                    )}
                  </>
                )}

                {/* Review Mode Mini Icons */}
                {isReviewMode && (
                  <span className="projection-matrix-review-icon" aria-hidden="true">
                    {isQuestionSkipped ? (
                      <HelpCircle size={10} />
                    ) : testAnswers[idx] === q.correct_answer ? (
                      <CheckCircle2 size={10} />
                    ) : (
                      <XCircle size={10} />
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Test Mode Completion Counter */}
        {isTest && !isReviewMode && totalQuestions > 0 && (
          <div className="projection-test-progress-pill" title="Test Progress">
            <span>{resolvedCount} / {totalQuestions} Done</span>
          </div>
        )}
        </div>
      )}

      {/* Right: Controls & Settings Toggle */}
      <div className="projection-navbar-right">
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
            <span className="projection-settings-label"><SettingsIcon size={14} /></span>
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
