import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, CheckCircle, ArrowLeft, CircleHelp, MessageCircle, Mic, Volume2 } from 'lucide-react';

export default function ProjectionFooter({
  currentIndex,
  totalQuestions,
  onPrev,
  onNext,
  // Three Modes Props
  mode = 'interactive',
  isReviewMode = false,
  onBackToSummary,
  canSubmitTest = false,
  unresolvedCount = 0,
  onSubmitTest,
  showInteractiveFinish = false,
  onFinishInteractive,
  showMobileVoiceTutor = false,
  voiceTutorActive = false,
  voiceTutorActionsOpen = false,
  voiceTutorSelectedAction = null,
  voiceTutorSheetOpen = false,
  voiceTutorTriggerRef,
  onOpenVoiceTutor,
  onToggleVoiceTutorActions,
  onStartVoiceTutorGesture,
  onSelectVoiceTutorAction,
}) {
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === totalQuestions - 1;
  const isTest = mode === 'test';
  const voiceTutorActionsRef = useRef(null);
  const voiceTutorPointerRef = useRef(null);
  const suppressVoiceTutorClickRef = useRef(false);
  const [isVoiceTutorGestureActive, setIsVoiceTutorGestureActive] = useState(false);
  const [voiceTutorGestureAction, setVoiceTutorGestureAction] = useState(null);

  const getVoiceTutorActionAtPoint = (x, y) => {
    const buttons = voiceTutorActionsRef.current?.querySelectorAll('[data-voice-tutor-action]');
    if (!buttons) return null;
    for (const button of buttons) {
      const bounds = button.getBoundingClientRect();
      if (x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom) {
        return button.dataset.voiceTutorAction || null;
      }
    }
    return null;
  };

  const handleVoiceTutorPointerDown = (event) => {
    if (voiceTutorActive || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    voiceTutorPointerRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleVoiceTutorPointerMove = (event) => {
    const pointer = voiceTutorPointerRef.current;
    if (!pointer || pointer.id !== event.pointerId) return;

    if (!pointer.active && Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) >= 10) {
      pointer.active = true;
      suppressVoiceTutorClickRef.current = true;
      setIsVoiceTutorGestureActive(true);
      onStartVoiceTutorGesture?.();
    }

    if (pointer.active) {
      event.preventDefault();
      setVoiceTutorGestureAction(getVoiceTutorActionAtPoint(event.clientX, event.clientY));
    }
  };

  const handleVoiceTutorPointerUp = (event) => {
    const pointer = voiceTutorPointerRef.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    voiceTutorPointerRef.current = null;
    const dragged = pointer.active || Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) >= 10;
    if (!dragged) return;

    if (!pointer.active) {
      suppressVoiceTutorClickRef.current = true;
      onStartVoiceTutorGesture?.();
    }
    const action = getVoiceTutorActionAtPoint(event.clientX, event.clientY);
    setIsVoiceTutorGestureActive(false);
    setVoiceTutorGestureAction(null);
    if (action) onSelectVoiceTutorAction(action);
    window.setTimeout(() => {
      suppressVoiceTutorClickRef.current = false;
    }, 0);
  };

  const handleVoiceTutorPointerCancel = (event) => {
    const pointer = voiceTutorPointerRef.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    voiceTutorPointerRef.current = null;
    if (pointer.active) {
      setIsVoiceTutorGestureActive(false);
      setVoiceTutorGestureAction(null);
    }
  };

  return (
    <footer className={`projection-smart-footer${voiceTutorActionsOpen || voiceTutorSelectedAction ? ' is-voice-actions-open' : ''}`}>
      {/* Previous Question Button */}
      <div className="projection-footer-nav-slot left">
        <button
          type="button"
          className="projection-footer-nav-btn"
          onClick={onPrev}
          disabled={isFirst}
          title="Previous Question (← or PageUp)"
          aria-label="Previous question"
        >
          <ChevronLeft size={20} />
          <span>Previous</span>
        </button>
      </div>

      {/* Center Slot: Stage Question Position & Back to Summary if in Review */}
      <div className={`projection-footer-center-slot${showMobileVoiceTutor ? ' has-mobile-voice-tutor' : ''}`}>
        {isReviewMode ? (
          <button
            type="button"
            className="projection-footer-summary-return-btn"
            onClick={onBackToSummary}
            title="Return to overall score summary"
          >
            <ArrowLeft size={15} />
            <span>Back to Scorecard</span>
          </button>
        ) : (
          <div className="projection-footer-counter" aria-live="polite">
            <span>Question {currentIndex + 1} of {totalQuestions}</span>
          </div>
        )}
        {showMobileVoiceTutor && (
          <button
            ref={voiceTutorTriggerRef}
            type="button"
            className={`projection-footer-voice-btn${voiceTutorActive ? ' is-active' : ''}${voiceTutorActionsOpen ? ' is-menu-open' : ''}${isVoiceTutorGestureActive ? ' is-gesture-active' : ''}`}
            onClick={() => {
              if (suppressVoiceTutorClickRef.current) {
                suppressVoiceTutorClickRef.current = false;
                return;
              }
              if (voiceTutorActive) onOpenVoiceTutor();
              else onToggleVoiceTutorActions();
            }}
            onPointerDown={handleVoiceTutorPointerDown}
            onPointerMove={handleVoiceTutorPointerMove}
            onPointerUp={handleVoiceTutorPointerUp}
            onPointerCancel={handleVoiceTutorPointerCancel}
            aria-label={voiceTutorActive ? 'Open active AI voice tutor' : 'Choose tutor help. Tap to open options or drag to select.'}
            aria-expanded={voiceTutorActive ? voiceTutorSheetOpen : voiceTutorActionsOpen}
            aria-controls={voiceTutorActive ? 'projection-voice-mobile-sheet-title' : 'projection-mobile-voice-actions'}
            title={voiceTutorActive ? 'Open AI voice tutor' : 'Tap or drag to choose tutor help'}
          >
            {voiceTutorActive
              ? <Mic size={20} aria-hidden="true" />
              : <CircleHelp size={20} aria-hidden="true" />}
            <span className="projection-footer-voice-status" aria-hidden="true" />
          </button>
        )}
        {showMobileVoiceTutor && (
          <div
            ref={voiceTutorActionsRef}
            id="projection-mobile-voice-actions"
            className={`projection-footer-voice-actions${voiceTutorActionsOpen ? ' is-open' : ''}${isVoiceTutorGestureActive ? ' is-gesture-active' : ''}`}
            role="group"
            aria-label="AI voice tutor actions"
            aria-hidden={!voiceTutorActionsOpen}
            inert={!voiceTutorActionsOpen}
          >
            <button type="button" data-voice-tutor-action="voice" className={`${voiceTutorSelectedAction === 'voice' ? 'is-selected' : ''}${voiceTutorGestureAction === 'voice' ? ' is-gesture-target' : ''}`} onClick={() => onSelectVoiceTutorAction('voice')} aria-label="Talk to the AI voice tutor" title="Talk to tutor">
              <span className="projection-footer-voice-action-icon"><Mic size={19} aria-hidden="true" /></span>
              <span className="projection-footer-voice-action-label">Talk to tutor</span>
            </button>
            <button type="button" data-voice-tutor-action="read" className={`${voiceTutorSelectedAction === 'read' ? 'is-selected' : ''}${voiceTutorGestureAction === 'read' ? ' is-gesture-target' : ''}`} onClick={() => onSelectVoiceTutorAction('read')} aria-label="Read the question aloud" title="Read aloud">
              <span className="projection-footer-voice-action-icon"><Volume2 size={19} aria-hidden="true" /></span>
              <span className="projection-footer-voice-action-label">Read aloud</span>
            </button>
            <button type="button" data-voice-tutor-action="chat" className={`${voiceTutorSelectedAction === 'chat' ? 'is-selected' : ''}${voiceTutorGestureAction === 'chat' ? ' is-gesture-target' : ''}`} onClick={() => onSelectVoiceTutorAction('chat')} aria-label="Ask the tutor by text" title="Ask by text">
              <span className="projection-footer-voice-action-icon"><MessageCircle size={19} aria-hidden="true" /></span>
              <span className="projection-footer-voice-action-label">Ask by text</span>
            </button>
          </div>
        )}
      </div>

      {/* Right Slot: Next Question Button & Test Submit Button */}
      <div className="projection-footer-nav-slot right">
        {isTest && !isReviewMode && onSubmitTest && (
          <button
            type="button"
            className={`projection-footer-submit-btn ${canSubmitTest ? 'is-ready' : 'is-disabled'}`}
            onClick={onSubmitTest}
            title={
              canSubmitTest
                ? 'Submit test and reveal score summary (Enter on last question)'
                : `Cannot submit: ${unresolvedCount} questions still need an answer or "I don't know" skip`
            }
            aria-label={
              canSubmitTest
                ? 'Submit completed test'
                : `Submit test disabled. ${unresolvedCount} questions remaining.`
            }
          >
            <CheckCircle size={17} />
            <span>
              {canSubmitTest
                ? 'Submit Test'
                : `Submit (${unresolvedCount} left)`}
            </span>
          </button>
        )}

        {showInteractiveFinish ? (
          <button
            type="button"
            className="projection-footer-finish-btn"
            onClick={onFinishInteractive}
            title="Finish this interactive session"
          >
            <span>Finish</span>
            <CheckCircle size={18} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className="projection-footer-nav-btn is-next"
            onClick={onNext}
            disabled={isLast}
            title="Next Question (→, Space, or PageDown)"
            aria-label="Next question"
          >
            <span>Next</span>
            <ChevronRight size={20} />
          </button>
        )}
      </div>
    </footer>
  );
}
