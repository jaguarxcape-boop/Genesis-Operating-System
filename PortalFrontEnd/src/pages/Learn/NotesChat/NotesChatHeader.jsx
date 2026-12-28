import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardCheck,
  Copy,
  FileText,
  LayoutTemplate,
  Lock,
  MessageCircle,
  PanelLeftOpen,
  Printer,
  Rows3,
  SlidersHorizontal,
  Sparkles,
  SquarePen,
  Unlock,
} from 'lucide-react';

const LESSON_DURATIONS = [30, 40, 60];

const REFINE_PRESETS = [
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

export default function NotesChatHeader({
  sidebarOpen = true,
  onOpenSidebar,
  onNewNotes,
  meta = {},
  lessonMinutes = 40,
  onChangeLessonMinutes,
  viewMode = 'chat',
  onChangeViewMode,
  scanMode = false,
  onToggleScanMode,
  actionsOpen = false,
  onToggleActions,
  onCloseActions,
  isBusy = false,
  hasContent = true,
  chatEnabled = false,
  notesLocked = false,
  onToggleNotesLocked = null,
  copiedKey = '',
  isLearnShell = false,
  onRefinePreset,
  onGenerateQuiz,
  onGenerateBoardSummary,
  onCopyPlain,
  onCopyWhatsApp,
  onSwitchToClassic,
}) {
  const [infoOpen, setInfoOpen] = useState(false);
  const infoRef = useRef(null);
  const actionsRef = useRef(null);

  useEffect(() => {
    if (!infoOpen && !actionsOpen) return undefined;
    const handleOutside = (event) => {
      if (infoOpen && infoRef.current && !infoRef.current.contains(event.target)) {
        setInfoOpen(false);
      }
      if (actionsOpen && actionsRef.current && !actionsRef.current.contains(event.target)) {
        onCloseActions?.();
      }
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setInfoOpen(false);
        onCloseActions?.();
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
  }, [infoOpen, actionsOpen, onCloseActions]);

  const subtitleLabel = [meta.level, meta.subject].filter(Boolean).join(' ') || 'NaCCA';

  return (
    <header className="gptn-header">
      <div className="gptn-header-left">
        <div className={`gptn-header-sidebar-btns${sidebarOpen ? ' is-desktop-hidden' : ''}`}>
          <button
            type="button"
            className="gptn-icon-btn"
            onClick={onOpenSidebar}
            aria-label="Open sidebar"
            title="Open sidebar"
          >
            <PanelLeftOpen size={19} strokeWidth={1.8} aria-hidden="true" />
          </button>
          {onNewNotes && (
            <button
              type="button"
              className="gptn-icon-btn"
              onClick={onNewNotes}
              aria-label="New notes"
              title="New notes"
            >
              <SquarePen size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
        </div>

        <div ref={infoRef} className="gptn-popover-anchor">
          <button
            type="button"
            className="gptn-model-trigger"
            aria-expanded={infoOpen}
            aria-haspopup="dialog"
            onClick={() => {
              onCloseActions?.();
              setInfoOpen((prev) => !prev);
            }}
          >
            <span className="gptn-model-name">Genesis Notes</span>
            <span className="gptn-model-sub">{subtitleLabel}</span>
            <ChevronDown size={15} className="gptn-model-chevron" aria-hidden="true" />
          </button>

          {infoOpen && (
            <div className="gptn-info-popover" role="dialog" aria-label="Curriculum indicator details">
              <div className="gptn-info-section">
                <div className="gptn-popover-heading">NaCCA Indicator</div>
                <div className="gptn-info-code-row">
                  {meta.indicatorCode && <span className="gptn-code-plain">{meta.indicatorCode}</span>}
                  <span className="gptn-silent-tag">NaCCA Grounded</span>
                </div>
                {(meta.strandName || meta.subStrandName) && (
                  <p className="gptn-info-crumb">
                    {[meta.strandName, meta.subStrandName].filter(Boolean).join(' › ')}
                  </p>
                )}
                {meta.indicatorDescription && (
                  <p className="gptn-info-desc">{meta.indicatorDescription}</p>
                )}
              </div>

              <div className="gptn-popover-divider" role="separator" />

              <div className="gptn-info-section">
                <div className="gptn-popover-heading">Lesson pacing</div>
                <div className="gptn-duration-seg" role="group" aria-label="Lesson duration">
                  {LESSON_DURATIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      className={`gptn-duration-btn${lessonMinutes === mins ? ' is-active' : ''}`}
                      aria-pressed={lessonMinutes === mins}
                      onClick={() => onChangeLessonMinutes?.(mins)}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="gptn-header-right">
        <div ref={actionsRef} className="gptn-popover-anchor">
          <button
            type="button"
            className={`gptn-actions-trigger${actionsOpen ? ' is-open' : ''}`}
            aria-expanded={actionsOpen}
            aria-haspopup="menu"
            onClick={() => {
              setInfoOpen(false);
              onToggleActions?.();
            }}
          >
            <SlidersHorizontal size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>Actions</span>
            <ChevronDown size={14} className={`gptn-chevron${actionsOpen ? ' is-rotated' : ''}`} aria-hidden="true" />
          </button>

          {actionsOpen && (
            <div className="gptn-actions-popover" role="menu" aria-label="Study note actions">
              <div className="gptn-menu-section">
                <div className="gptn-popover-heading">View</div>
                <div className="gptn-view-seg" role="group" aria-label="Viewing mode">
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={viewMode === 'chat'}
                    className={`gptn-view-seg-btn${viewMode === 'chat' ? ' is-selected' : ''}`}
                    onClick={() => {
                      onChangeViewMode?.('chat');
                      onCloseActions?.();
                    }}
                  >
                    <BookOpen size={14} aria-hidden="true" />
                    <span>Chat</span>
                  </button>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={viewMode === 'board'}
                    className={`gptn-view-seg-btn${viewMode === 'board' ? ' is-selected' : ''}`}
                    onClick={() => {
                      onChangeViewMode?.('board');
                      onCloseActions?.();
                    }}
                  >
                    <Rows3 size={14} aria-hidden="true" />
                    <span>Board</span>
                  </button>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={viewMode === 'print'}
                    className={`gptn-view-seg-btn${viewMode === 'print' ? ' is-selected' : ''}`}
                    onClick={() => {
                      onChangeViewMode?.('print');
                      onCloseActions?.();
                    }}
                  >
                    <FileText size={14} aria-hidden="true" />
                    <span>Print</span>
                  </button>
                </div>
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={scanMode}
                  className={`gptn-menu-item${scanMode ? ' is-selected' : ''}`}
                  onClick={() => {
                    onToggleScanMode?.();
                    onCloseActions?.();
                  }}
                >
                  <Rows3 size={15} aria-hidden="true" />
                  <span>Compact scan</span>
                  {scanMode && <Check size={14} className="gptn-menu-check" aria-hidden="true" />}
                </button>
              </div>

              {hasContent && (
                <>
                  {chatEnabled && (
                    <>
                      <div className="gptn-popover-divider" role="separator" />
                      <div className="gptn-menu-section">
                        <div className="gptn-popover-heading">Classroom Copilot</div>
                        <button
                          type="button"
                          role="menuitem"
                          className="gptn-menu-item"
                          disabled={isBusy}
                          onClick={() => {
                            onCloseActions?.();
                            onGenerateQuiz?.(5);
                          }}
                        >
                          <ClipboardCheck size={15} aria-hidden="true" />
                          <span>Create Class Exercise</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="gptn-menu-item"
                          disabled={isBusy}
                          onClick={() => {
                            onCloseActions?.();
                            onGenerateBoardSummary?.();
                          }}
                        >
                          <Rows3 size={15} aria-hidden="true" />
                          <span>15-Min Chalkboard Summary</span>
                        </button>
                        <button
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={notesLocked}
                          className={`gptn-menu-item${notesLocked ? ' is-selected' : ''}`}
                          onClick={() => {
                            onToggleNotesLocked?.();
                            onCloseActions?.();
                          }}
                        >
                          {notesLocked ? <Lock size={15} aria-hidden="true" /> : <Unlock size={15} aria-hidden="true" />}
                          <span>{notesLocked ? 'Notes locked (read-only)' : 'Lock notes'}</span>
                          {notesLocked && <Check size={14} className="gptn-menu-check" aria-hidden="true" />}
                        </button>
                        {!notesLocked && REFINE_PRESETS.slice(1).map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            role="menuitem"
                            className="gptn-menu-item"
                            disabled={isBusy}
                            onClick={() => {
                              onCloseActions?.();
                              onRefinePreset?.(preset.instruction);
                            }}
                          >
                            <Sparkles size={15} aria-hidden="true" />
                            <span>{preset.label}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  <div className="gptn-popover-divider" role="separator" />
                  <div className="gptn-menu-section">
                    <div className="gptn-popover-heading">Export &amp; Next</div>
                    <button
                      type="button"
                      role="menuitem"
                      className="gptn-menu-item"
                      onClick={() => {
                        onCopyPlain?.();
                        onCloseActions?.();
                      }}
                    >
                      {copiedKey === 'plain' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                      <span>{copiedKey === 'plain' ? 'Copied notes' : 'Copy notes'}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="gptn-menu-item"
                      onClick={() => {
                        onCopyWhatsApp?.();
                        onCloseActions?.();
                      }}
                    >
                      {copiedKey === 'whatsapp' ? <Check size={15} aria-hidden="true" /> : <MessageCircle size={15} aria-hidden="true" />}
                      <span>{copiedKey === 'whatsapp' ? 'Copied for WhatsApp' : 'Copy for WhatsApp'}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="gptn-menu-item"
                      onClick={() => {
                        onChangeViewMode?.('print');
                        onCloseActions?.();
                      }}
                    >
                      <Printer size={15} aria-hidden="true" />
                      <span>Export / Print</span>
                    </button>
                    {isLearnShell && (
                      <Link
                        to="/create?type=lesson_plan"
                        role="menuitem"
                        className="gptn-menu-item"
                        onClick={() => onCloseActions?.()}
                      >
                        <CalendarDays size={15} aria-hidden="true" />
                        <span>Build Lesson Plan</span>
                      </Link>
                    )}
                    {isLearnShell && (
                      <Link
                        to="/ai-coach?mode=single"
                        role="menuitem"
                        className="gptn-menu-item"
                        onClick={() => onCloseActions?.()}
                      >
                        <ClipboardCheck size={15} aria-hidden="true" />
                        <span>Full Class Quiz</span>
                      </Link>
                    )}
                  </div>
                </>
              )}

              {onSwitchToClassic && (
                <>
                  <div className="gptn-popover-divider" role="separator" />
                  <div className="gptn-menu-section">
                    <button
                      type="button"
                      role="menuitem"
                      className="gptn-menu-item"
                      onClick={() => {
                        onCloseActions?.();
                        onSwitchToClassic();
                      }}
                    >
                      <LayoutTemplate size={15} aria-hidden="true" />
                      <span>Classic View</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
