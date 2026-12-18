import { useEffect, useRef } from 'react';
import { Clock3, FileText, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import NetlifyErrorBar from '../components/NetlifyErrorBar';
import './styles/draft-library.css';

function formatUpdatedAt(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Saved recently';
  return `Last saved ${date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })}`;
}

export default function DraftLibrary({
  isOpen,
  drafts,
  activeDraftId,
  isLoading,
  error,
  errorAction,
  busyDraftId,
  onNew,
  onResume,
  onDelete,
  onRefresh,
  onClose,
}) {
  const drawerRef = useRef(null);
  const closeButtonRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return undefined;

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab' || !drawerRef.current) return;
      const focusable = drawerRef.current.querySelectorAll(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable.length) {
        event.preventDefault();
        drawerRef.current.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [isOpen]);

  return (
    <div
      className="lesson-plan-draft-drawer"
      data-open={isOpen}
      aria-hidden={!isOpen}
      inert={!isOpen}
    >
      <button
        type="button"
        className="lesson-plan-draft-backdrop"
        tabIndex={-1}
        aria-label="Close lesson-plan drafts"
        aria-hidden="true"
        onClick={onClose}
      />
      <section
        ref={drawerRef}
        id="lesson-plan-draft-library"
        className="lesson-plan-draft-library"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lesson-plan-drafts-title"
        tabIndex={-1}
      >
        <header className="lesson-plan-draft-library-heading">
          <div>
            <span className="lesson-plan-draft-library-eyebrow">Autosaved work</span>
            <h2 id="lesson-plan-drafts-title">Lesson-plan drafts</h2>
            <p>Resume an attempt at the exact step where you left off, or start a separate plan.</p>
          </div>
          <div className="lesson-plan-draft-library-actions">
            <button
              ref={closeButtonRef}
              type="button"
              className="lesson-plan-draft-secondary lesson-plan-draft-close"
              onClick={onClose}
            >
              <X size={17} aria-hidden="true" />
              Close
            </button>
            <button type="button" className="lesson-plan-draft-secondary" onClick={onRefresh} disabled={isLoading}>
              <RefreshCw size={16} aria-hidden="true" />
              Refresh
            </button>
            <button type="button" className="lesson-plan-draft-primary" onClick={onNew}>
              <Plus size={17} aria-hidden="true" />
              New lesson plan
            </button>
          </div>
        </header>

        {error && (
          <NetlifyErrorBar
            inline
            error={error}
            primaryAction={errorAction || { label: 'Refresh drafts', onClick: onRefresh }}
          />
        )}

        {isLoading ? (
          <p className="lesson-plan-draft-empty" role="status">Loading your saved drafts...</p>
        ) : drafts.length === 0 ? (
          <div className="lesson-plan-draft-empty">
            <span className="lesson-plan-draft-empty-icon" aria-hidden="true"><FileText size={22} /></span>
            <strong>No in-progress drafts yet</strong>
            <span>Start a lesson plan and each step will be saved as you work.</span>
            <button type="button" className="lesson-plan-draft-primary" onClick={onNew}>
              <Plus size={17} aria-hidden="true" />
              Start a lesson plan
            </button>
          </div>
        ) : (
          <div className="lesson-plan-draft-list">
            {drafts.map((draft) => {
              const isCurrent = draft.id === activeDraftId;
              const isBusy = draft.id === busyDraftId;
              return (
                <article className="lesson-plan-draft-card" key={draft.id}>
                  <div className="lesson-plan-draft-card-copy">
                    <div className="lesson-plan-draft-card-title-row">
                      <h3>{draft.title || 'New lesson-plan draft'}</h3>
                      {isCurrent && <span className="lesson-plan-draft-current">Current</span>}
                    </div>
                    <p>{draft.material || 'Lesson plan'} · Step {draft.active_step || 1} of 9</p>
                    <span className="lesson-plan-draft-updated">
                      <Clock3 size={14} aria-hidden="true" />
                      {formatUpdatedAt(draft.updated_at)}
                    </span>
                  </div>
                  <div className="lesson-plan-draft-card-actions">
                    <button
                      type="button"
                      className="lesson-plan-draft-resume"
                      onClick={() => onResume(draft.id)}
                      disabled={isBusy}
                    >
                      {isBusy ? 'Opening...' : isCurrent ? 'Continue' : 'Resume'}
                    </button>
                    <button
                      type="button"
                      className="lesson-plan-draft-delete"
                      onClick={() => onDelete(draft)}
                      disabled={isBusy}
                      aria-label={`Delete ${draft.title || 'lesson-plan draft'}`}
                    >
                      <Trash2 size={17} aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
