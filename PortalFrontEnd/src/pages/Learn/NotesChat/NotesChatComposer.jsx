import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  LoaderCircle,
  Plus,
  Sparkles,
  Square,
} from 'lucide-react';

const COMPOSER_QUICK_ACTIONS = [
  {
    id: 'chalkboard',
    label: 'Shorten for chalkboard',
    instruction: 'Shorten these notes so pupils can copy them cleanly from the chalkboard in 15 minutes while keeping every core NaCCA concept.',
  },
  {
    id: 'simpler',
    label: 'Simpler English',
    instruction: 'Rewrite these notes in simpler, clearer English appropriate for struggling readers at this grade level.',
  },
  {
    id: 'ghana',
    label: 'Add Ghanaian example',
    instruction: 'Add relatable everyday Ghanaian examples to make the explanations easier for learners to picture.',
  },
  {
    id: 'detail',
    label: 'More detailed',
    instruction: 'Expand the core explanations with clearer step-by-step detail.',
  },
];

export default function NotesChatComposer({
  isBusy = false,
  isGenerating = false,
  isStreaming = false,
  isFinalized = false,
  chatEnabled = false,
  errorMessage = '',
  showScrollDown = false,
  onScrollDown,
  onStop = null,
  onFinalize,
  onSubmitInstruction,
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
    if (!clean || isBusy) return;
    setPlusOpen(false);
    setDraft('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.overflowY = 'hidden';
    }
    onSubmitInstruction?.(clean);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSubmit(draft);
    }
  };

  const canStop = Boolean((isGenerating || isStreaming) && onStop);
  const inputLocked = isBusy || isGenerating || isStreaming;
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

  const placeholderText = isGenerating
    ? 'Thinking through your study notes…'
    : isStreaming
      ? 'Streaming your study notes…'
      : 'Ask to refine notes, or say “I’m ready”…';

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
            aria-label="Ask to adjust these notes"
          />

          <div className="gptn-composer-toolbar">
            <div ref={plusRef} className="gptn-popover-anchor">
              <button
                type="button"
                className={`gptn-plus-btn${plusOpen ? ' is-open' : ''}`}
                disabled={inputLocked}
                aria-expanded={plusOpen}
                aria-haspopup="menu"
                aria-label="Quick refine options"
                title="Quick refine options"
                onClick={() => setPlusOpen((prev) => !prev)}
              >
                <Plus size={19} strokeWidth={1.9} aria-hidden="true" />
              </button>

              {plusOpen && (
                <div className="gptn-plus-popover" role="menu" aria-label="Quick refinements">
                  {COMPOSER_QUICK_ACTIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      className="gptn-menu-item"
                      disabled={isBusy}
                      onClick={() => handleSubmit(item.instruction)}
                    >
                      <Sparkles size={15} aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  ))}
                  {!isFinalized && onFinalize && (
                    <>
                      <div className="gptn-popover-divider" role="separator" />
                      <button
                        type="button"
                        role="menuitem"
                        className="gptn-menu-item is-finalize"
                        disabled={isBusy}
                        onClick={() => {
                          setPlusOpen(false);
                          onFinalize();
                        }}
                      >
                        <CheckCircle2 size={15} aria-hidden="true" />
                        <span>Finalize notes (I&apos;m ready)</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {canStop ? (
              <button
                type="button"
                className="gptn-stop-btn"
                onClick={onStop}
                aria-label={isGenerating ? 'Stop generating notes' : 'Show full notes now'}
                title={isGenerating ? 'Stop generating' : 'Show full notes now'}
              >
                <Square size={12} fill="currentColor" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="submit"
                className="gptn-send-btn"
                disabled={!canSend}
                aria-label={isBusy ? 'Updating notes' : 'Send message'}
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
