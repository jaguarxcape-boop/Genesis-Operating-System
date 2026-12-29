import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ClipboardCheck,
  LoaderCircle,
  Lock,
  MessageSquare,
  PencilLine,
  Plus,
  Rows3,
  Sparkles,
  Square,
} from 'lucide-react';

const COMPOSER_QUICK_ACTIONS = [
  {
    id: 'simpler',
    label: 'Simpler English',
    kind: 'edit_message',
    requiresEdit: true,
    instruction: 'Rewrite the main explanation in simpler, clearer English appropriate for struggling readers at this grade level.',
  },
  {
    id: 'ghana',
    label: 'Add Ghanaian example',
    kind: 'append_example',
    requiresEdit: true,
    instruction: 'Add one relatable everyday Ghanaian example (e.g. market, farm, home, or school yard) to help learners picture this concept.',
  },
  {
    id: 'chalkboard15',
    label: '15-Min Chalkboard',
    kind: 'board_summary',
    requiresEdit: false,
  },
  {
    id: 'exercise',
    label: '5-Q Class Exercise',
    kind: 'generate_quiz',
    requiresEdit: false,
    questionCount: 5,
  },
];

export default function NotesChatComposer({
  isBusy = false,
  isGenerating = false,
  isStreaming = false,
  isChatStreaming = false,
  chatEnabled = false,
  chatMode = 'ask',
  onChangeChatMode = null,
  notesLocked = false,
  chatTurnsCount = 0,
  errorMessage = '',
  showScrollDown = false,
  onScrollDown,
  onStop = null,
  onSubmitInstruction,
  onQuickAction,
}) {
  const [draft, setDraft] = useState('');
  const [plusOpen, setPlusOpen] = useState(false);
  const plusRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    if (!plusOpen) return undefined;
    const handleOutside = (event) => {
      if (plusRef.current && !plusRef.current.contains(event.target)) {
        setPlusOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setPlusOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey, true);
    };
  }, [plusOpen]);

  const resizeTextarea = (el) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    el.style.overflowY = el.scrollHeight > 160 ? 'auto' : 'hidden';
  };

  const handleSubmit = (instruction) => {
    const clean = String(instruction || '').trim();
    if (!clean || isBusy || isChatStreaming) return;
    setPlusOpen(false);
    setDraft('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.overflowY = 'hidden';
    }
    onSubmitInstruction?.(clean);
  };

  const handleQuickItem = (item) => {
    if (isBusy || isChatStreaming || isGenerating || isStreaming) return;
    if (notesLocked && item.requiresEdit) return;
    setPlusOpen(false);
    if (item.kind === 'message') {
      handleSubmit(item.instruction);
      return;
    }
    onQuickAction?.(item);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSubmit(draft);
    }
  };

  const canStop = Boolean((isGenerating || isStreaming || isChatStreaming) && onStop);
  const inputLocked = isBusy || isGenerating || isStreaming || isChatStreaming;
  const canSend = !inputLocked && Boolean(draft.trim());

  if (!chatEnabled) {
    if (!canStop && !showScrollDown) {
      return null;
    }
    return (
      <div className={`gptn-composer-dock is-minimal${canStop ? ' has-stop' : ''}`}>
        <div className="gptn-composer-inner">
          {showScrollDown && (
            <button
              type="button"
              className="gptn-scroll-down-btn"
              onClick={onScrollDown}
              aria-label="Scroll to latest content"
              title="Scroll to bottom"
            >
              <ArrowDown size={16} aria-hidden="true" />
            </button>
          )}
          {canStop && (
            <button
              type="button"
              className="gptn-stop-float-btn"
              onClick={onStop}
              aria-label={isGenerating ? 'Stop generating notes' : 'Show full notes now'}
              title={isGenerating ? 'Stop generating' : 'Show full notes now'}
            >
              <Square size={11} fill="currentColor" aria-hidden="true" />
              <span>{isGenerating ? 'Stop generating' : 'Skip animation'}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const effectiveMode = notesLocked ? 'ask' : chatMode;
  const visibleQuickActions = notesLocked
    ? COMPOSER_QUICK_ACTIONS.filter((item) => !item.requiresEdit)
    : COMPOSER_QUICK_ACTIONS;
  const showStarterChips = chatTurnsCount === 0 && !inputLocked;
  const placeholderText = isGenerating
    ? 'Thinking through your study notes…'
    : isStreaming
      ? 'Streaming your study notes…'
      : isChatStreaming
        ? (effectiveMode === 'edit' ? 'Drafting proposed edit…' : 'Answering your question…')
        : notesLocked
          ? 'Notes locked — ask any question about this lesson…'
          : effectiveMode === 'edit'
            ? 'Describe a section edit to preview (e.g. Replace Example 1)…'
            : 'Ask a question about these notes…';

  return (
    <div className="gptn-composer-dock">
      <div className="gptn-composer-inner">
        {showScrollDown && (
          <button
            type="button"
            className="gptn-scroll-down-btn"
            onClick={onScrollDown}
            aria-label="Scroll to latest message"
            title="Scroll to bottom"
          >
            <ArrowDown size={16} aria-hidden="true" />
          </button>
        )}

        {errorMessage && (
          <div className="gptn-composer-error" role="alert">
            <AlertCircle size={14} aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {showStarterChips && (
          <div className="gptn-starter-chips" role="group" aria-label="Quick classroom actions">
            {visibleQuickActions.map((item) => (
              <button
                key={item.id}
                type="button"
                className="gptn-starter-chip"
                onClick={() => handleQuickItem(item)}
              >
                {item.kind === 'generate_quiz' ? (
                  <ClipboardCheck size={13} aria-hidden="true" />
                ) : item.kind === 'board_summary' ? (
                  <Rows3 size={13} aria-hidden="true" />
                ) : (
                  <Sparkles size={13} aria-hidden="true" />
                )}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}

        <form
          className="gptn-composer-pill"
          onSubmit={(event) => {
            event.preventDefault();
            handleSubmit(draft);
          }}
        >
          <textarea
            ref={textareaRef}
            className="gptn-composer-textarea"
            rows={1}
            maxLength={600}
            value={draft}
            disabled={inputLocked}
            onChange={(event) => {
              setDraft(event.target.value);
              resizeTextarea(event.target);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholderText}
            aria-label="Ask a question or request a study-note edit"
          />

          <div className="gptn-composer-toolbar">
            <div className="gptn-toolbar-left">
              <div ref={plusRef} className="gptn-popover-anchor">
                <button
                  type="button"
                  className={`gptn-plus-btn${plusOpen ? ' is-open' : ''}`}
                  disabled={inputLocked}
                  aria-expanded={plusOpen}
                  aria-haspopup="menu"
                  aria-label="Quick classroom actions"
                  title="Quick classroom actions"
                  onClick={() => setPlusOpen((prev) => !prev)}
                >
                  <Plus size={19} strokeWidth={1.9} aria-hidden="true" />
                </button>

                {plusOpen && (
                  <div className="gptn-plus-popover" role="menu" aria-label="Quick classroom actions">
                    {visibleQuickActions.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        className="gptn-menu-item"
                        disabled={inputLocked}
                        onClick={() => handleQuickItem(item)}
                      >
                        {item.kind === 'generate_quiz' ? (
                          <ClipboardCheck size={15} aria-hidden="true" />
                        ) : item.kind === 'board_summary' ? (
                          <Rows3 size={15} aria-hidden="true" />
                        ) : (
                          <Sparkles size={15} aria-hidden="true" />
                        )}
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="gptn-mode-seg" role="group" aria-label="Chat interaction mode">
                <button
                  type="button"
                  className={`gptn-mode-btn${effectiveMode === 'ask' ? ' is-active' : ''}`}
                  aria-pressed={effectiveMode === 'ask'}
                  disabled={inputLocked}
                  title="Read-only Q&A — never modifies your study notes"
                  onClick={() => onChangeChatMode?.('ask')}
                >
                  <MessageSquare size={12} aria-hidden="true" />
                  <span>Ask</span>
                </button>
                <button
                  type="button"
                  className={`gptn-mode-btn${effectiveMode === 'edit' ? ' is-active' : ''}`}
                  aria-pressed={effectiveMode === 'edit'}
                  disabled={inputLocked || notesLocked}
                  title={notesLocked ? 'Unlock notes in Actions to propose edits' : 'Propose a section edit for your approval'}
                  onClick={() => onChangeChatMode?.('edit')}
                >
                  {notesLocked ? <Lock size={12} aria-hidden="true" /> : <PencilLine size={12} aria-hidden="true" />}
                  <span>Edit</span>
                </button>
              </div>
            </div>

            {canStop ? (
              <button
                type="button"
                className="gptn-stop-btn"
                onClick={onStop}
                aria-label={isChatStreaming ? 'Stop response' : isGenerating ? 'Stop generating notes' : 'Show full notes now'}
                title={isChatStreaming ? 'Stop response' : isGenerating ? 'Stop generating' : 'Show full notes now'}
              >
                <Square size={12} fill="currentColor" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="submit"
                className="gptn-send-btn"
                disabled={!canSend}
                aria-label={isBusy ? 'Working on request' : 'Send message'}
              >
                {isBusy ? (
                  <LoaderCircle size={16} className="gptn-spin" aria-hidden="true" />
                ) : (
                  <ArrowUp size={18} strokeWidth={2.2} aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </form>

        <p className="gptn-disclaimer">
          Genesis AI aligns notes to Ghana NaCCA indicators. Review before classroom use.
        </p>
      </div>
    </div>
  );
}
