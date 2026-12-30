import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  LoaderCircle,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Rows3,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import SelfCheckCard from '../NotesStudio/reader/blocks/SelfCheckCard';
import StreamingNoteText from './StreamingNoteText';
import NotesThinkingBlock from './NotesThinkingBlock';

const SECTION_MENU_ACTIONS = [
  {
    id: 'shorten',
    label: 'Shorten section',
    instruction: 'Shorten this section into crisp, easy-to-copy bullet points without losing key facts.',
  },
  {
    id: 'simpler',
    label: 'Simplify English',
    instruction: 'Rewrite this section in simpler, clearer English suited for younger or struggling readers.',
  },
  {
    id: 'example',
    label: 'Add Ghanaian example',
    instruction: 'Add one relatable everyday Ghanaian example to illustrate the key idea in this section.',
  },
];

function FlatWorkedExample({
  example,
  heading,
  timeRange,
  compact = false,
  defaultOpen = false,
  fieldPrefix = '',
  activeFieldId = '',
  isStreaming = false,
}) {
  const [expanded, setExpanded] = useState(!compact);
  const [showAnswer, setShowAnswer] = useState(defaultOpen);
  const [prevCompact, setPrevCompact] = useState(compact);

  if (prevCompact !== compact) {
    setPrevCompact(compact);
    setExpanded(!compact);
  }

  const hasSteps = Array.isArray(example?.steps) && example.steps.length > 0;
  const hasAnswer = Boolean(example?.answer);
  const question = example?.question || (!hasSteps && !hasAnswer ? example?.raw : '');
  const headFieldId = fieldPrefix.startsWith('sec-') ? `${fieldPrefix}-head` : '';
  const questionFieldId = fieldPrefix ? `${fieldPrefix}-q` : '';

  return (
    <div className="gptn-callout gptn-example-block">
      <div className="gptn-section-head">
        <div className="gptn-section-title-line">
          <h3 className="gptn-subheading">
            <StreamingNoteText
              value={heading}
              fieldId={headFieldId}
              activeFieldId={activeFieldId}
              isStreaming={isStreaming}
            />
          </h3>
          {timeRange && <span className="gptn-time-inline">{timeRange}</span>}
        </div>
        {compact && (
          <button
            type="button"
            className="gptn-inline-icon-btn"
            aria-expanded={expanded}
            aria-label={expanded ? `Collapse ${heading}` : `Expand ${heading}`}
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
          </button>
        )}
      </div>

      {expanded ? (
        <>
          {question && (
            <p className="gptn-example-question">
              <StreamingNoteText
                value={question}
                fieldId={questionFieldId}
                activeFieldId={activeFieldId}
                isStreaming={isStreaming}
              />
            </p>
          )}
          {hasSteps && (
            <ol className="gptn-ordered-list">
              {example.steps.map((step, idx) => (
                <li key={idx}>
                  <StreamingNoteText
                    value={step}
                    fieldId={fieldPrefix ? `${fieldPrefix}-s-${idx}` : ''}
                    activeFieldId={activeFieldId}
                    isStreaming={isStreaming}
                  />
                </li>
              ))}
            </ol>
          )}
          {example?.answerStreaming && isStreaming && (
            <div className="gptn-example-answer-wrap">
              <span className="gptn-answer-preparing" aria-live="polite">
                <EyeOff size={14} aria-hidden="true" />
                <span>Preparing answer…</span>
              </span>
            </div>
          )}
          {hasAnswer && !isStreaming && (
            <div className="gptn-example-answer-wrap">
              <button
                type="button"
                className="gptn-text-toggle-btn"
                aria-expanded={showAnswer}
                onClick={() => setShowAnswer((prev) => !prev)}
              >
                {showAnswer ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                <span>{showAnswer ? 'Hide answer' : 'Show answer'}</span>
              </button>
              {showAnswer && (
                <p className="gptn-example-answer">
                  <strong>Answer: </strong>
                  <StreamingNoteText value={example.answer} />
                </p>
              )}
            </div>
          )}
        </>
      ) : (
        question && <p className="gptn-compact-preview">{question}</p>
      )}
    </div>
  );
}

function FlatNoteSection({
  section,
  sectionIdx,
  timeRange = '',
  compact = false,
  chatEnabled = false,
  isHighlighted = false,
  isRefining = false,
  isStreaming = false,
  activeFieldId = '',
  speechSupported = false,
  isSpeakingThis = false,
  onToggleSpeak,
  onCopySection,
  onRefineSection,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(!compact);
  const [prevCompact, setPrevCompact] = useState(compact);
  const menuRef = useRef(null);

  if (prevCompact !== compact) {
    setPrevCompact(compact);
    setExpanded(!compact);
  }

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setMenuOpen(false);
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
  }, [menuOpen]);

  const points = Array.isArray(section.points) ? section.points : [];
  const isRule = section.kind === 'rule';
  const firstPreview = points.length > 0
    ? (typeof points[0] === 'string' ? points[0] : points[0]?.text || '')
    : '';
  const sectionPlain = [
    section.heading,
    ...points.map((p) => `- ${typeof p === 'string' ? p : p?.text || ''}`),
  ].join('\n');

  const handleCopy = () => {
    onCopySection?.(sectionPlain);
    setCopied(true);
    setMenuOpen(false);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section
      id={section.id}
      className={`gptn-section${menuOpen ? ' has-menu-open' : ''}${isHighlighted ? ' is-just-updated' : ''}`}
      tabIndex={-1}
    >
      <div className="gptn-section-head">
        <div className="gptn-section-title-line">
          <h2 className="gptn-heading">
            <StreamingNoteText
              value={section.heading}
              fieldId={`sec-${sectionIdx}-head`}
              activeFieldId={activeFieldId}
              isStreaming={isStreaming}
            />
          </h2>
          {timeRange && <span className="gptn-time-inline">{timeRange}</span>}
          {isRefining && (
            <span className="gptn-inline-status" aria-live="polite">
              <LoaderCircle size={12} className="gptn-spin" aria-hidden="true" />
              <span>Refining…</span>
            </span>
          )}
          {copied && !isRefining && (
            <span className="gptn-inline-status is-done" aria-live="polite">
              <Check size={12} aria-hidden="true" />
              <span>Copied</span>
            </span>
          )}
        </div>

        <div className="gptn-section-controls">
          <div ref={menuRef} className="gptn-popover-anchor">
            <button
              type="button"
              className={`gptn-section-more-btn${menuOpen || isSpeakingThis ? ' is-visible' : ''}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={`More actions for ${section.heading}`}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <MoreHorizontal size={16} aria-hidden="true" />
            </button>

            {menuOpen && (
              <div className="gptn-section-popover" role="menu" aria-label={`Actions for ${section.heading}`}>
                {chatEnabled && (
                  <>
                    {SECTION_MENU_ACTIONS.map((action) => (
                      <button
                        key={action.id}
                        type="button"
                        role="menuitem"
                        className="gptn-menu-item"
                        disabled={isRefining}
                        onClick={() => {
                          setMenuOpen(false);
                          onRefineSection?.(sectionIdx, action.instruction);
                        }}
                      >
                        <Sparkles size={14} aria-hidden="true" />
                        <span>{action.label}</span>
                      </button>
                    ))}
                    <div className="gptn-popover-divider" role="separator" />
                  </>
                )}
                <button
                  type="button"
                  role="menuitem"
                  className="gptn-menu-item"
                  onClick={handleCopy}
                >
                  {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  <span>Copy section</span>
                </button>
                {speechSupported && onToggleSpeak && (
                  <button
                    type="button"
                    role="menuitem"
                    className="gptn-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      onToggleSpeak();
                    }}
                  >
                    {isSpeakingThis ? <VolumeX size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
                    <span>{isSpeakingThis ? 'Stop reading' : 'Listen'}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {compact && (
            <button
              type="button"
              className="gptn-inline-icon-btn"
              aria-expanded={expanded}
              aria-label={expanded ? `Collapse ${section.heading}` : `Expand ${section.heading}`}
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
            </button>
          )}
        </div>
      </div>

      {!expanded ? (
        firstPreview && <p className="gptn-compact-preview">{firstPreview}</p>
      ) : isRule ? (
        <blockquote className="gptn-rule-quote">
          {points.map((point, idx) => (
            <p key={idx}>
              <StreamingNoteText
                value={typeof point === 'string' ? point : point.text}
                fieldId={`sec-${sectionIdx}-pt-${idx}`}
                activeFieldId={activeFieldId}
                isStreaming={isStreaming}
              />
            </p>
          ))}
        </blockquote>
      ) : (
        <ul className="gptn-bullet-list">
          {points.map((point, idx) => {
            const text = typeof point === 'string' ? point : point.text;
            const isMisconception = typeof point === 'object' && Boolean(point?.isMisconception);
            return (
              <li key={idx} className={isMisconception ? 'gptn-inline-note' : undefined}>
                <StreamingNoteText
                  value={text}
                  fieldId={`sec-${sectionIdx}-pt-${idx}`}
                  activeFieldId={activeFieldId}
                  isStreaming={isStreaming}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function NotesChatMessageStream({
  scrollRef,
  notesTopRef,
  chatEndRef,
  sidebarOpen = true,
  userPromptText = '',
  adapted,
  timeline = [],
  timeById,
  activeSectionId = '',
  highlightedSectionId = '',
  scanMode = false,
  undoStack = [],
  chatTurns = [],
  latestQuizTurnId = null,
  isBusy = false,
  isChatStreaming = false,
  chatBusyLabel = '',
  isGenerating = false,
  isThinking = isGenerating,
  isStreaming = false,
  isPostHocPaused = false,
  hasStreamed = false,
  chatEnabled = false,
  liveStreamStatus = 'idle',
  liveThinkingLabel = '',
  onRetryGeneration = null,
  onContinueGeneration = null,
  onContinueChatTurn = null,
  onRetryChatTurn = null,
  activeFieldId = '',
  thoughtSeconds = 0,
  thinkingExpanded = false,
  onToggleThinkingExpanded,
  thinkingMeta = null,
  autoRetryState = null,
  isGeneratingQuiz = false,
  refiningSectionIndex = null,
  quizCount = 5,
  copiedKey = '',
  speechSupported = false,
  activeSpeakingKey = '',
  revealedMap = {},
  statusMap = {},
  actionDockContent = null,
  onSelectSection,
  onJumpToSlot,
  onJumpToNotesTop,
  onCopyPlain,
  onCopySection,
  onToggleSpeak,
  onUndo,
  notesLocked = false,
  onApplyPatchProposal,
  onDismissPatchProposal,
  onInsertAnswerToNotes,
  onOpenBoardSummary,
  onToggleActions,
  onRefineSection,
  onChangeQuizCount,
  onGenerateQuiz,
  onToggleReveal,
  onRevealAll,
  onHideAll,
  onSetStatus,
}) {
  const { meta, sections, keyWords, examples, activity, summary, reviewQuestions } = adapted;
  const metaLine = [meta.level, meta.subject, meta.indicatorCode].filter(Boolean).join(' · ');
  const latestUndo = undoStack.length > 0 ? undoStack[undoStack.length - 1] : null;
  const activeUndoIds = new Set(undoStack.map((u) => String(u.id)));

  return (
    <div className="gptn-stream-shell">
      <div ref={scrollRef} className="gptn-stream-scroll">
        <div className="gptn-thread" role="log" aria-label="Study notes conversation">
          {/* Opening User Prompt */}
          <div className="gptn-msg gptn-msg-user">
            <div className="gptn-user-bubble">{userPromptText}</div>
          </div>

          {/* Primary Assistant Output — Flat Editorial Prose Directly on Canvas */}
          <article ref={notesTopRef} className="gptn-msg gptn-msg-assistant">
            <NotesThinkingBlock
              isThinking={isThinking}
              thoughtSeconds={thoughtSeconds}
              expanded={thinkingExpanded}
              onToggleExpanded={onToggleThinkingExpanded}
              meta={thinkingMeta || meta}
              autoRetryState={autoRetryState}
              liveLabel={liveThinkingLabel}
            />

            {!isThinking && (
              <>
                <div className="gptn-meta-line">
                  {metaLine && <span>{metaLine}</span>}
                </div>

                {(adapted.topic || meta.subStrandName || (!isStreaming && 'Study Notes')) && (
                  <h1 className="gptn-topic-title">
                    <StreamingNoteText
                      value={adapted.topic || meta.subStrandName || 'Study Notes'}
                      fieldId="topic"
                      activeFieldId={activeFieldId}
                      isStreaming={isStreaming}
                    />
                  </h1>
                )}

                {meta.indicatorDescription && (
                  <p className="gptn-learning-focus">
                    <strong>Learning focus:</strong>{' '}
                    <StreamingNoteText
                      value={meta.indicatorDescription}
                      fieldId="focus"
                      activeFieldId={activeFieldId}
                      isStreaming={isStreaming}
                    />
                  </p>
                )}

                {!isStreaming && timeline.length > 0 && (
                  <div
                    className={`gptn-timestamp-strip${sidebarOpen ? ' is-sidebar-open' : ''}${hasStreamed ? ' is-revealed' : ''}`}
                    aria-label="At-a-glance lesson timeline"
                  >
                    {timeline.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`gptn-timestamp-chip${activeSectionId === item.id ? ' is-active' : ''}`}
                        onClick={() => onSelectSection?.(item.id)}
                      >
                        <span className="gptn-timestamp-range">{item.timeRange}</span>
                        <span className="gptn-timestamp-label">{item.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="gptn-prose-stream">
                  {adapted.introduction && (
                    <section id="overview" className={`gptn-section${highlightedSectionId === 'overview' ? ' is-just-updated' : ''}`} tabIndex={-1}>
                      <div className="gptn-section-head">
                        <div className="gptn-section-title-line">
                          <h2 className="gptn-heading">Overview</h2>
                          {timeById?.get('overview') && (
                            <span className="gptn-time-inline">{timeById.get('overview')}</span>
                          )}
                        </div>
                      </div>
                      <p className="gptn-paragraph">
                        <StreamingNoteText
                          value={adapted.introduction}
                          fieldId="intro"
                          activeFieldId={activeFieldId}
                          isStreaming={isStreaming}
                        />
                      </p>
                    </section>
                  )}

                  {sections.map((section, sectionIdx) => {
                    if (section.kind === 'misconceptions') {
                      const items = Array.isArray(section.misconceptions) ? section.misconceptions : [];
                      if (!items.length) return null;
                      return (
                        <section key={section.id} id={section.id} className="gptn-section" tabIndex={-1}>
                          <div className="gptn-section-head">
                            <div className="gptn-section-title-line">
                              <h2 className="gptn-heading">
                                <StreamingNoteText
                                  value={section.heading || 'Common misconceptions'}
                                  fieldId={`sec-${sectionIdx}-head`}
                                  activeFieldId={activeFieldId}
                                  isStreaming={isStreaming}
                                />
                              </h2>
                              {timeById?.get(section.id) && (
                                <span className="gptn-time-inline">{timeById.get(section.id)}</span>
                              )}
                            </div>
                          </div>
                          <div className="gptn-compare-list">
                            {items.map((item, idx) => (
                              item.wrong ? (
                                <div key={idx} className="gptn-compare-grid">
                                  <div className="gptn-compare-col is-wrong">
                                    <span className="gptn-compare-label">Common mix-up</span>
                                    <p>
                                      <StreamingNoteText
                                        value={item.wrong}
                                        fieldId={`sec-${sectionIdx}-m-${idx}-w`}
                                        activeFieldId={activeFieldId}
                                        isStreaming={isStreaming}
                                      />
                                    </p>
                                  </div>
                                  <div className="gptn-compare-col is-right">
                                    <span className="gptn-compare-label">What is right</span>
                                    <p>
                                      <StreamingNoteText
                                        value={item.right}
                                        fieldId={`sec-${sectionIdx}-m-${idx}-r`}
                                        activeFieldId={activeFieldId}
                                        isStreaming={isStreaming}
                                      />
                                    </p>
                                  </div>
                                </div>
                              ) : (
                                <p key={idx} className="gptn-inline-note">
                                  <StreamingNoteText
                                    value={item.right || item.raw}
                                    fieldId={`sec-${sectionIdx}-m-${idx}-raw`}
                                    activeFieldId={activeFieldId}
                                    isStreaming={isStreaming}
                                  />
                                </p>
                              )
                            ))}
                          </div>
                        </section>
                      );
                    }

                    if (section.kind === 'table' && section.table?.columns?.length && section.table?.rows?.length) {
                      return (
                        <section key={section.id} id={section.id} className="gptn-section" tabIndex={-1}>
                          <div className="gptn-section-head">
                            <div className="gptn-section-title-line">
                              <h2 className="gptn-heading">
                                <StreamingNoteText
                                  value={section.table.caption || section.heading || 'Comparison'}
                                  fieldId={`sec-${sectionIdx}-head`}
                                  activeFieldId={activeFieldId}
                                  isStreaming={isStreaming}
                                />
                              </h2>
                              {timeById?.get(section.id) && (
                                <span className="gptn-time-inline">{timeById.get(section.id)}</span>
                              )}
                            </div>
                          </div>
                          <div className="gptn-table-wrap" role="region" aria-label={section.heading || 'Comparison table'} tabIndex={0}>
                            <table className="gptn-md-table">
                              <thead>
                                <tr>
                                  {section.table.columns.map((col, idx) => (
                                    <th key={idx} scope="col">
                                      <StreamingNoteText
                                        value={col}
                                        fieldId={`sec-${sectionIdx}-col-${idx}`}
                                        activeFieldId={activeFieldId}
                                        isStreaming={isStreaming}
                                      />
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {section.table.rows.map((row, rowIdx) => (
                                  <tr key={rowIdx}>
                                    {section.table.columns.map((_, colIdx) => (
                                      <td key={colIdx}>
                                        <StreamingNoteText
                                          value={row[colIdx] ?? ''}
                                          fieldId={`sec-${sectionIdx}-r-${rowIdx}-c-${colIdx}`}
                                          activeFieldId={activeFieldId}
                                          isStreaming={isStreaming}
                                        />
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </section>
                      );
                    }

                    if (section.kind === 'worked_example') {
                      return (
                        <section key={section.id} id={section.id} className="gptn-section" tabIndex={-1}>
                          <FlatWorkedExample
                            example={section.workedExample}
                            heading={section.heading || 'Worked Example'}
                            timeRange={timeById?.get(section.id) || ''}
                            compact={scanMode}
                            fieldPrefix={`sec-${sectionIdx}`}
                            activeFieldId={activeFieldId}
                            isStreaming={isStreaming}
                          />
                        </section>
                      );
                    }

                    const sectionSpeechText = `${section.heading}. ${(section.rawPoints || []).join(' ')}`;
                    return (
                      <FlatNoteSection
                        key={section.id}
                        section={section}
                        sectionIdx={sectionIdx}
                        timeRange={timeById?.get(section.id) || ''}
                        compact={scanMode}
                        chatEnabled={chatEnabled}
                        isHighlighted={highlightedSectionId === section.id}
                        isRefining={refiningSectionIndex === sectionIdx}
                        isStreaming={isStreaming}
                        activeFieldId={activeFieldId}
                        speechSupported={speechSupported}
                        isSpeakingThis={activeSpeakingKey === section.id}
                        onToggleSpeak={() => onToggleSpeak?.(section.id, sectionSpeechText)}
                        onCopySection={onCopySection}
                        onRefineSection={onRefineSection}
                      />
                    );
                  })}

                  {examples.length > 0 && (
                    <section id="examples" className={`gptn-section${highlightedSectionId === 'examples' ? ' is-just-updated' : ''}`} tabIndex={-1}>
                      <div className="gptn-section-head">
                        <div className="gptn-section-title-line">
                          <h2 className="gptn-heading">Worked Examples ({examples.length})</h2>
                          {timeById?.get('examples') && (
                            <span className="gptn-time-inline">{timeById.get('examples')}</span>
                          )}
                        </div>
                      </div>
                      <div className="gptn-examples-stack">
                        {examples.map((ex, idx) => (
                          <FlatWorkedExample
                            key={idx}
                            example={ex}
                            heading={`Example ${idx + 1}`}
                            compact={scanMode}
                            defaultOpen={false}
                            fieldPrefix={`ex-${idx}`}
                            activeFieldId={activeFieldId}
                            isStreaming={isStreaming}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  {activity && (
                    <section id="activity" className={`gptn-section${highlightedSectionId === 'activity' ? ' is-just-updated' : ''}`} tabIndex={-1}>
                      <div className="gptn-callout gptn-activity-callout">
                        <div className="gptn-section-head">
                          <div className="gptn-section-title-line">
                            <h2 className="gptn-heading">Try this activity</h2>
                            {timeById?.get('activity') && (
                              <span className="gptn-time-inline">{timeById.get('activity')}</span>
                            )}
                          </div>
                        </div>
                        <p className="gptn-paragraph">
                          <StreamingNoteText
                            value={activity}
                            fieldId="activity"
                            activeFieldId={activeFieldId}
                            isStreaming={isStreaming}
                          />
                        </p>
                      </div>
                    </section>
                  )}

                  {keyWords.length > 0 && (
                    <section id="key-words" className={`gptn-section${highlightedSectionId === 'key-words' ? ' is-just-updated' : ''}`} tabIndex={-1}>
                      <div className="gptn-section-head">
                        <div className="gptn-section-title-line">
                          <h2 className="gptn-heading">Key Words</h2>
                          {timeById?.get('key-words') && (
                            <span className="gptn-time-inline">{timeById.get('key-words')}</span>
                          )}
                        </div>
                      </div>
                      <dl className="gptn-glossary-list">
                        {keyWords.map((kw, idx) => (
                          <div key={idx} className="gptn-glossary-row">
                            <dt>
                              <StreamingNoteText
                                value={kw.term}
                                fieldId={`kw-${idx}-t`}
                                activeFieldId={activeFieldId}
                                isStreaming={isStreaming}
                              />
                              {kw.l1 && (
                                <span className="gptn-l1-note">
                                  {' ('}
                                  <StreamingNoteText
                                    value={kw.l1}
                                    fieldId={`kw-${idx}-l1`}
                                    activeFieldId={activeFieldId}
                                    isStreaming={isStreaming}
                                  />
                                  {')'}
                                </span>
                              )}
                            </dt>
                            <dd>
                              <StreamingNoteText
                                value={kw.meaning}
                                fieldId={`kw-${idx}-m`}
                                activeFieldId={activeFieldId}
                                isStreaming={isStreaming}
                              />
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  )}

                  {summary && (
                    <section id="summary" className={`gptn-section${highlightedSectionId === 'summary' ? ' is-just-updated' : ''}`} tabIndex={-1}>
                      <div className="gptn-section-head">
                        <div className="gptn-section-title-line">
                          <h2 className="gptn-heading">Summary</h2>
                          {timeById?.get('summary') && (
                            <span className="gptn-time-inline">{timeById.get('summary')}</span>
                          )}
                        </div>
                      </div>
                      <p className="gptn-paragraph">
                        <StreamingNoteText
                          value={summary}
                          fieldId="summary"
                          activeFieldId={activeFieldId}
                          isStreaming={isStreaming}
                        />
                      </p>
                    </section>
                  )}

                  {/* Preserve pre-existing saved quiz when reopening an older note */}
                  {!isStreaming && reviewQuestions.length > 0 && !latestQuizTurnId && (
                    <section className="gptn-section gptn-quiz-surface">
                      <SelfCheckCard
                        id="self-check"
                        questions={reviewQuestions}
                        revealedMap={revealedMap}
                        statusMap={statusMap}
                        onToggleReveal={onToggleReveal}
                        onRevealAll={onRevealAll}
                        onHideAll={onHideAll}
                        onSetStatus={onSetStatus}
                      />
                    </section>
                  )}
                </div>

                {(liveStreamStatus === 'stopped' || isPostHocPaused) && (
                  <div className="gptn-interrupted-bar gptn-stopped-bar" role="status">
                    <div className="gptn-interrupted-copy">
                      <AlertCircle size={16} aria-hidden="true" />
                      <span>Generation stopped</span>
                    </div>
                    {onContinueGeneration && (
                      <button
                        type="button"
                        className="gptn-primary-pill-btn"
                        onClick={onContinueGeneration}
                      >
                        <Sparkles size={14} aria-hidden="true" />
                        <span>Continue</span>
                      </button>
                    )}
                  </div>
                )}

                {liveStreamStatus === 'stopped_empty' && !isPostHocPaused && (
                  <div className="gptn-interrupted-bar gptn-stopped-bar" role="status">
                    <div className="gptn-interrupted-copy">
                      <AlertCircle size={16} aria-hidden="true" />
                      <span>Stopped before notes started</span>
                    </div>
                    {onRetryGeneration && (
                      <button
                        type="button"
                        className="gptn-primary-pill-btn"
                        onClick={onRetryGeneration}
                      >
                        <RefreshCw size={14} aria-hidden="true" />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>
                )}

                {liveStreamStatus === 'interrupted' && (
                  <div className="gptn-interrupted-bar" role="alert">
                    <div className="gptn-interrupted-copy">
                      <AlertCircle size={16} aria-hidden="true" />
                      <span>Connection interrupted before the notes finished.</span>
                    </div>
                    {onRetryGeneration && (
                      <button
                        type="button"
                        className="gptn-primary-pill-btn"
                        onClick={onRetryGeneration}
                      >
                        <RefreshCw size={14} aria-hidden="true" />
                        <span>Regenerate</span>
                      </button>
                    )}
                  </div>
                )}

                {/* ChatGPT Monochrome Action Bar */}
                {!isGenerating && !isStreaming && !isPostHocPaused && liveStreamStatus !== 'interrupted' && liveStreamStatus !== 'stopped' && liveStreamStatus !== 'stopped_empty' && (
                  <footer className={`gptn-msg-actions${hasStreamed ? ' is-revealed' : ''}`} aria-label="Message actions">
                    <button
                      type="button"
                      className="gptn-msg-action-btn"
                      onClick={onCopyPlain}
                      aria-label={copiedKey === 'plain' ? 'Copied notes' : 'Copy notes'}
                      title={copiedKey === 'plain' ? 'Copied' : 'Copy'}
                    >
                      {copiedKey === 'plain' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                    </button>

                    {speechSupported && (
                      <button
                        type="button"
                        className={`gptn-msg-action-btn${activeSpeakingKey === 'full' ? ' is-active' : ''}`}
                        onClick={() => onToggleSpeak?.('full', adapted.buildPlainText())}
                        aria-label={activeSpeakingKey === 'full' ? 'Stop reading aloud' : 'Read aloud'}
                        title={activeSpeakingKey === 'full' ? 'Stop reading' : 'Read aloud'}
                      >
                        {activeSpeakingKey === 'full' ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
                      </button>
                    )}

                    {chatEnabled && (
                      <button
                        type="button"
                        className="gptn-msg-action-btn is-labeled"
                        disabled={isBusy || isChatStreaming}
                        onClick={() => onGenerateQuiz?.(quizCount)}
                        aria-label="Create class exercise from these notes"
                        title="Create Class Exercise"
                      >
                        <ClipboardCheck size={15} aria-hidden="true" />
                        <span>Class Exercise</span>
                      </button>
                    )}

                    {chatEnabled && latestUndo && (
                      <button
                        type="button"
                        className="gptn-msg-action-btn is-labeled"
                        disabled={isBusy || isChatStreaming}
                        onClick={() => onUndo?.(latestUndo.id)}
                        aria-label={`Undo last edit to ${latestUndo.slot_label}`}
                        title={`Undo "${latestUndo.slot_label}"`}
                      >
                        <Undo2 size={15} aria-hidden="true" />
                        <span>Undo</span>
                      </button>
                    )}

                    <button
                      type="button"
                      className="gptn-msg-action-btn is-labeled"
                      onClick={onToggleActions}
                      aria-label="Toggle actions menu"
                      title="Actions"
                    >
                      <SlidersHorizontal size={15} aria-hidden="true" />
                      <span>Actions</span>
                    </button>
                  </footer>
                )}
              </>
            )}
          </article>

          {/* Follow-Up Chat Turns */}
          {chatTurns.map((turn) => {
            if (turn.role === 'user') {
              return (
                <div key={turn.id} className="gptn-msg gptn-msg-user">
                  <div className="gptn-user-bubble">{turn.text}</div>
                </div>
              );
            }

            if (turn.kind === 'error') {
              return (
                <div key={turn.id} className="gptn-msg gptn-msg-assistant">
                  <div className="gptn-error-inline" role="alert">
                    <AlertCircle size={15} aria-hidden="true" />
                    <span>{turn.text}</span>
                  </div>
                </div>
              );
            }

            if (turn.kind === 'stopped') {
              const hasPartial = Boolean(turn.hasPartialContent || (turn.text || '').trim());
              return (
                <div key={turn.id} className="gptn-msg gptn-msg-assistant">
                  {hasPartial && (
                    <div className="gptn-reply-text gptn-ask-prose">
                      <StreamingNoteText value={turn.text} />
                    </div>
                  )}
                  <div className="gptn-chat-stopped-bar" role="status">
                    <span className="gptn-chat-stopped-label">
                      {hasPartial ? 'Response stopped' : 'Stopped before response started'}
                    </span>
                    {hasPartial ? (
                      onContinueChatTurn && (
                        <button
                          type="button"
                          className="gptn-primary-pill-btn gptn-pill-btn--compact"
                          disabled={isBusy || isChatStreaming}
                          onClick={() => onContinueChatTurn(turn)}
                        >
                          <Sparkles size={13} aria-hidden="true" />
                          <span>Continue</span>
                        </button>
                      )
                    ) : (
                      onRetryChatTurn && (
                        <button
                          type="button"
                          className="gptn-primary-pill-btn gptn-pill-btn--compact"
                          disabled={isBusy || isChatStreaming}
                          onClick={() => onRetryChatTurn(turn)}
                        >
                          <RefreshCw size={13} aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            }

            if (turn.kind === 'streaming') {
              return (
                <div key={turn.id} className="gptn-msg gptn-msg-assistant" aria-live="polite">
                  {turn.text ? (
                    <div className="gptn-reply-text">
                      <StreamingNoteText
                        value={turn.text}
                        fieldId={`turn-${turn.id}`}
                        activeFieldId={turn.preview ? '' : `turn-${turn.id}`}
                        isStreaming={!turn.preview}
                      />
                    </div>
                  ) : (
                    <div className="gptn-thinking-row">
                      <span className="gptn-thinking-dot" aria-hidden="true" />
                      <span>{chatBusyLabel || 'Working on your request…'}</span>
                    </div>
                  )}
                  {turn.preview && (
                    <div className="gptn-patch-preview-card">
                      <div className="gptn-patch-preview-head">
                        <span className="gptn-patch-badge is-proposal">
                          Drafting proposal · {turn.slot_label || 'Section'}
                        </span>
                      </div>
                      <div className="gptn-patch-preview-body">
                        <StreamingNoteText
                          value={turn.preview}
                          fieldId={`turn-patch-${turn.id}`}
                          activeFieldId={`turn-patch-${turn.id}`}
                          isStreaming
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            if (turn.kind === 'refused') {
              return (
                <div key={turn.id} className="gptn-msg gptn-msg-assistant">
                  <div className="gptn-refused-card" role="status">
                    <ShieldCheck size={16} className="gptn-refused-icon" aria-hidden="true" />
                    <div className="gptn-reply-text gptn-ask-prose">
                      <StreamingNoteText value={turn.text} />
                    </div>
                  </div>
                </div>
              );
            }

            if (turn.kind === 'patch_proposal') {
              const isDismissed = turn.proposal_status === 'dismissed';
              return (
                <div key={turn.id} className="gptn-msg gptn-msg-assistant">
                  <p className="gptn-reply-text">{turn.text}</p>
                  <div className={`gptn-patch-preview-card${isDismissed ? ' is-undone' : ' is-pending-proposal'}`}>
                    <div className="gptn-patch-preview-head">
                      <span className={`gptn-patch-badge${isDismissed ? ' is-dismissed' : ' is-proposal'}`}>
                        {isDismissed ? 'Dismissed' : 'Proposed'} · {turn.slot_label || 'Section'}
                      </span>
                    </div>
                    {turn.preview && (
                      <div className="gptn-patch-preview-body">
                        <StreamingNoteText value={turn.preview} />
                      </div>
                    )}
                    {!isDismissed && (
                      <div className="gptn-proposal-actions">
                        <button
                          type="button"
                          className="gptn-apply-proposal-btn"
                          disabled={isBusy || isChatStreaming || notesLocked}
                          title={notesLocked ? 'Unlock notes in Actions to apply edits' : 'Apply this proposed revision to your notes'}
                          onClick={() => onApplyPatchProposal?.(turn)}
                        >
                          <Check size={14} aria-hidden="true" />
                          <span>Apply to notes</span>
                        </button>
                        <button
                          type="button"
                          className="gptn-reply-link-btn"
                          disabled={isBusy || isChatStreaming}
                          onClick={() => onDismissPatchProposal?.(turn)}
                        >
                          <X size={13} aria-hidden="true" />
                          <span>Dismiss</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            }

            if (turn.kind === 'ask') {
              return (
                <div key={turn.id} className="gptn-msg gptn-msg-assistant">
                  <div className="gptn-reply-text gptn-ask-prose">
                    <StreamingNoteText value={turn.text} />
                  </div>
                  <div className="gptn-reply-links">
                    {turn.can_insert_into_notes && !notesLocked && (
                      <button
                        type="button"
                        className={`gptn-reply-link-btn${turn.inserted ? ' is-current' : ''}`}
                        disabled={isBusy || isChatStreaming || Boolean(turn.inserted)}
                        onClick={() => onInsertAnswerToNotes?.(turn)}
                      >
                        {turn.inserted ? (
                          <>
                            <Check size={13} aria-hidden="true" />
                            <span>Added to notes</span>
                          </>
                        ) : (
                          <>
                            <Plus size={13} aria-hidden="true" />
                            <span>Add to notes</span>
                          </>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      className="gptn-reply-link-btn"
                      onClick={() => onCopySection?.(turn.text)}
                    >
                      <Copy size={13} aria-hidden="true" />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>
              );
            }

            if (turn.kind === 'patch') {
              const canUndoThis = Boolean(turn.undo_id && !turn.undone && activeUndoIds.has(String(turn.undo_id)));
              return (
                <div key={turn.id} className="gptn-msg gptn-msg-assistant">
                  <p className="gptn-reply-text">{turn.text}</p>
                  <div className={`gptn-patch-preview-card${turn.undone ? ' is-undone' : ''}`}>
                    <div className="gptn-patch-preview-head">
                      <span className="gptn-patch-badge">
                        {turn.undone ? 'Reverted' : 'Updated'} · {turn.slot_label || 'Section'}
                      </span>
                    </div>
                    {turn.preview && (
                      <div className="gptn-patch-preview-body">
                        <StreamingNoteText value={turn.preview} />
                      </div>
                    )}
                    <div className="gptn-reply-links">
                      <button
                        type="button"
                        className="gptn-reply-link-btn"
                        onClick={() => (turn.slot_id ? onJumpToSlot?.(turn.slot_id) : onJumpToNotesTop?.())}
                      >
                        <ArrowUp size={13} aria-hidden="true" />
                        <span>Jump to section</span>
                      </button>
                      {canUndoThis && (
                        <button
                          type="button"
                          className="gptn-reply-link-btn"
                          disabled={isBusy || isChatStreaming}
                          onClick={() => onUndo?.(turn.undo_id)}
                        >
                          <Undo2 size={13} aria-hidden="true" />
                          <span>Undo</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            if (turn.kind === 'board_summary') {
              return (
                <div key={turn.id} className="gptn-msg gptn-msg-assistant">
                  <p className="gptn-reply-text">{turn.text}</p>
                  <div className="gptn-reply-links">
                    <button
                      type="button"
                      className="gptn-reply-link-btn"
                      onClick={onOpenBoardSummary}
                    >
                      <Rows3 size={13} aria-hidden="true" />
                      <span>Open 15-Min Chalkboard</span>
                    </button>
                  </div>
                </div>
              );
            }

            if (turn.kind === 'quiz') {
              const isLatestQuiz = turn.id === latestQuizTurnId;
              const canUndoQuiz = Boolean(turn.undo_id && !turn.undone && activeUndoIds.has(String(turn.undo_id)));
              return (
                <div key={turn.id} className="gptn-msg gptn-msg-assistant">
                  <p className="gptn-reply-text">{turn.text}</p>
                  {isLatestQuiz && reviewQuestions.length > 0 && (
                    <div className="gptn-quiz-surface">
                      <SelfCheckCard
                        id="self-check"
                        questions={reviewQuestions}
                        revealedMap={revealedMap}
                        statusMap={statusMap}
                        onToggleReveal={onToggleReveal}
                        onRevealAll={onRevealAll}
                        onHideAll={onHideAll}
                        onSetStatus={onSetStatus}
                      />
                      <div className="gptn-reply-links">
                        <div className="gptn-duration-seg" role="group" aria-label="Number of quiz questions">
                          {[3, 5, 8].map((count) => (
                            <button
                              key={count}
                              type="button"
                              className={`gptn-duration-btn${quizCount === count ? ' is-active' : ''}`}
                              aria-pressed={quizCount === count}
                              disabled={isBusy || isChatStreaming}
                              onClick={() => {
                                onChangeQuizCount?.(count);
                                onGenerateQuiz?.(count);
                              }}
                            >
                              {count} Qs
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="gptn-reply-link-btn"
                          disabled={isBusy || isChatStreaming}
                          onClick={() => onGenerateQuiz?.(quizCount)}
                        >
                          <RefreshCw size={13} aria-hidden="true" />
                          <span>Regenerate</span>
                        </button>
                        {canUndoQuiz && (
                          <button
                            type="button"
                            className="gptn-reply-link-btn"
                            disabled={isBusy || isChatStreaming}
                            onClick={() => onUndo?.(turn.undo_id)}
                          >
                            <Undo2 size={13} aria-hidden="true" />
                            <span>Undo</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            return (
              <div key={turn.id} className="gptn-msg gptn-msg-assistant">
                <p className="gptn-reply-text">{turn.text}</p>
                <div className="gptn-reply-links">
                  <button
                    type="button"
                    className="gptn-reply-link-btn"
                    onClick={onJumpToNotesTop}
                  >
                    <ArrowUp size={13} aria-hidden="true" />
                    <span>Jump to notes</span>
                  </button>
                </div>
              </div>
            );
          })}

          {isBusy && !isGenerating && !isStreaming && !isChatStreaming && (
            <div className="gptn-msg gptn-msg-assistant" aria-live="polite">
              <div className="gptn-thinking-row">
                <span className="gptn-thinking-dot" aria-hidden="true" />
                <span>{chatBusyLabel || (isGeneratingQuiz ? 'Creating class exercise…' : 'Working on your request…')}</span>
              </div>
            </div>
          )}

          {!isGenerating && !isStreaming && actionDockContent && (
            <div className="gptn-action-dock">{actionDockContent}</div>
          )}

          <div ref={chatEndRef} className="gptn-scroll-anchor" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
