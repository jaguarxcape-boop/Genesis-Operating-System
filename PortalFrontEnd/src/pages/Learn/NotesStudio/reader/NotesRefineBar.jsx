import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  CheckCircle2,
  LoaderCircle,
  Plus,
  Sparkles,
} from 'lucide-react';

const REFINE_MENU_ITEMS = [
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

export default function NotesRefineBar({
  isRefining = false,
  isFinalized = false,
  errorMessage = '',
  onFinalize,
  onSubmitInstruction,
}) {
  const [draft, setDraft] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleOutside = (event) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const handleSubmit = (instruction) => {
    const clean = String(instruction || '').trim();
    if (!clean || isRefining) return;
    setMenuOpen(false);
    onSubmitInstruction?.(clean);
    setDraft('');
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSubmit(draft);
    }
  };

  return (
    <section className="lns-chat-composer-wrap" aria-label="Message Genesis AI about these notes">
      {errorMessage && (
        <div className="lns-composer-error" role="alert">
          <AlertCircle size={14} aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form
        className="lns-chat-composer"
        onSubmit={(event) => {
          event.preventDefault();
          handleSubmit(draft);
        }}
      >
        <div ref={menuWrapRef} className="lns-composer-plus-wrap">
          <button
            type="button"
            className={`lns-composer-plus-btn${menuOpen ? ' is-open' : ''}`}
            disabled={isRefining}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="Quick refine actions"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <Plus size={18} aria-hidden="true" />
          </button>

          {menuOpen && (
            <div className="lns-composer-popover" role="menu" aria-label="Quick refinements">
              {REFINE_MENU_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  className="lns-composer-popover-item"
                  disabled={isRefining}
                  onClick={() => handleSubmit(item.instruction)}
                >
                  <Sparkles size={14} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              ))}
              {!isFinalized && onFinalize && (
                <>
                  <div className="lns-popover-divider" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    className="lns-composer-popover-item is-finalize"
                    disabled={isRefining}
                    onClick={() => {
                      setMenuOpen(false);
                      onFinalize();
                    }}
                  >
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <span>Finalize notes (I&apos;m ready)</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <textarea
          className="lns-chat-composer-input"
          rows={1}
          maxLength={600}
          value={draft}
          disabled={isRefining}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Message Genesis AI to adjust these notes, or say “I’m ready” to finalize…"
          aria-label="Message Genesis AI"
        />

        <button
          type="submit"
          className="lns-chat-send-btn"
          disabled={isRefining || !draft.trim()}
          aria-label={isRefining ? 'Refining notes' : 'Send message'}
        >
          {isRefining ? (
            <LoaderCircle size={17} className="lns-spin" aria-hidden="true" />
          ) : (
            <ArrowUp size={18} aria-hidden="true" />
          )}
        </button>
      </form>
    </section>
  );
}
