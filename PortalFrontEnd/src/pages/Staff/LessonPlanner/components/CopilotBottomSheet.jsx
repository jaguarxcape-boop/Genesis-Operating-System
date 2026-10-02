import React from 'react';
import {
  Sparkles,
  Clock,
  BookOpen,
  CheckCircle2,
  Award,
  Zap,
  Loader2,
  X
} from 'lucide-react';

export default function CopilotBottomSheet({
  isOpen,
  onClose,
  currentPlanData,
  copilotLoadingAction,
  handleCopilotAction,
  copilotMessage
}) {
  if (!isOpen) return null;

  const indicatorCode = currentPlanData?.curriculum_metadata?.indicator_code || 'B5.1.1.1.1';
  const indicatorDesc = currentPlanData?.curriculum_metadata?.indicator_description || 'Authoritative NaCCA learning outcome indicator.';

  return (
    <div className="copilot-bottom-sheet-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label="AI Pedagogical Copilot">
      <div className="copilot-bottom-sheet-content" onClick={(e) => e.stopPropagation()}>
        {/* Drag Handle Bar */}
        <div className="bottom-sheet-handle-bar">
          <div className="bottom-sheet-handle" />
        </div>

        {/* Header */}
        <div className="bottom-sheet-header">
          <div className="bottom-sheet-title">
            <Sparkles size={20} className="text-gold" />
            <span>AI Pedagogical Copilot</span>
          </div>
          <button type="button" className="bottom-sheet-close" onClick={onClose} aria-label="Close Copilot">
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="bottom-sheet-body">
          {/* NaCCA Standards Card */}
          <div className="bottom-sheet-nacca-card">
            <div className="nacca-card-header">
              <Award size={16} className="text-gold" />
              <span className="nacca-code">{indicatorCode}</span>
            </div>
            <p className="nacca-desc">{indicatorDesc}</p>
          </div>

          {/* Toast Message inside sheet */}
          {copilotMessage && (
            <div className="copilot-toast-msg">
              <CheckCircle2 size={16} />
              <span>{copilotMessage}</span>
            </div>
          )}

          <div className="copilot-action-group-title">
            <Zap size={16} /> Quick AI Enhancements
          </div>

          {/* Action Chips Grid */}
          <div className="copilot-sheet-chip-grid">
            <button
              type="button"
              className={`copilot-action-chip ${copilotLoadingAction === 'differentiate' ? 'is-loading' : ''}`}
              disabled={!!copilotLoadingAction}
              onClick={() => handleCopilotAction('differentiate')}
            >
              {copilotLoadingAction === 'differentiate' ? (
                <Loader2 size={16} className="spin-icon" />
              ) : (
                <Sparkles size={16} />
              )}
              <span>Differentiate for Slow Learners</span>
            </button>

            <button
              type="button"
              className={`copilot-action-chip ${copilotLoadingAction === 'warmup_game' ? 'is-loading' : ''}`}
              disabled={!!copilotLoadingAction}
              onClick={() => handleCopilotAction('warmup_game')}
            >
              {copilotLoadingAction === 'warmup_game' ? (
                <Loader2 size={16} className="spin-icon" />
              ) : (
                <Clock size={16} />
              )}
              <span>Generate 5-min Warmup Game</span>
            </button>

            <button
              type="button"
              className={`copilot-action-chip ${copilotLoadingAction === 'ghana_context' ? 'is-loading' : ''}`}
              disabled={!!copilotLoadingAction}
              onClick={() => handleCopilotAction('ghana_context')}
            >
              {copilotLoadingAction === 'ghana_context' ? (
                <Loader2 size={16} className="spin-icon" />
              ) : (
                <BookOpen size={16} />
              )}
              <span>Add Local Ghana Context</span>
            </button>

            <button
              type="button"
              className={`copilot-action-chip ${copilotLoadingAction === 'exit_tickets' ? 'is-loading' : ''}`}
              disabled={!!copilotLoadingAction}
              onClick={() => handleCopilotAction('exit_tickets')}
            >
              {copilotLoadingAction === 'exit_tickets' ? (
                <Loader2 size={16} className="spin-icon" />
              ) : (
                <CheckCircle2 size={16} />
              )}
              <span>Generate 3 Exit Tickets</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
