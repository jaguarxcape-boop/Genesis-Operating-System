import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  LoaderCircle,
  MoreHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import NoteText from '../NoteText';

const SECTION_QUICK_ACTIONS = [
  {
    id: 'shorter',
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

export default function ConceptSectionCard({
  section,
  numberLabel,
  timeRange = '',
  isRule = false,
  compact = false,
  sectionIndex = null,
  isRefining = false,
  onQuickRefine,
  onCopySection,
  speechSupported = false,
  isSpeakingThis = false,
  onToggleSpeak,
}) {
  const points = Array.isArray(section.points) ? section.points : [];
  const [expanded, setExpanded] = useState(!compact);
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    setExpanded(!compact);
  }, [compact]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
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

  const firstPreview = points.length > 0
    ? (typeof points[0] === 'string' ? points[0] : points[0]?.text || '')
    : '';

  const handleCopy = () => {
    const plain = [
      section.heading,
      ...points.map((p) => `- ${typeof p === 'string' ? p : p?.text || ''}`),
    ].join('\n');
    onCopySection?.(plain);
    setCopied(true);
    setMenuOpen(false);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const canRefine = typeof onQuickRefine === 'function' && Number.isInteger(sectionIndex) && sectionIndex >= 0;
  const hasMenuItems = canRefine || Boolean(onCopySection) || Boolean(speechSupported && onToggleSpeak);

  return (
    <article
      id={section.id}
      className={`lns-card lns-section-card${isRule ? ' is-rule-card' : ''}${compact && !expanded ? ' is-compact' : ''}${menuOpen ? ' has-menu-open' : ''}`}
      tabIndex={-1}
    >
      <header className="lns-section-header">
        <div className="lns-section-title-group">
          {isRule ? (
            <span className="lns-section-icon is-rule" aria-hidden="true">
              <BookOpenCheck size={18} />
            </span>
          ) : (
            <span className="lns-section-number" aria-hidden="true">
              {numberLabel}
            </span>
          )}
          <div className="lns-section-heading-stack">
            <div className="lns-section-meta-row">
              {timeRange && <span className="lns-time-stamp">{timeRange}</span>}
              {isRule && <span className="lns-eyebrow">Key Rule to Remember</span>}
              {isRefining && (
                <span className="lns-section-refining-pill" aria-live="polite">
                  <LoaderCircle size={11} className="lns-spin" aria-hidden="true" />
                  <span>Refining…</span>
                </span>
              )}
              {copied && !isRefining && (
                <span className="lns-section-copied-pill" aria-live="polite">
                  <Check size={11} aria-hidden="true" />
                  <span>Copied</span>
                </span>
              )}
            </div>
            <h2><NoteText value={section.heading} /></h2>
            {!expanded && firstPreview && (
              <p className="lns-compact-preview">{firstPreview}</p>
            )}
          </div>
        </div>
        <div className="lns-section-header-controls">
          {hasMenuItems && (
            <div ref={menuRef} className="lns-section-menu-wrap">
              <button
                type="button"
                className={`lns-section-menu-btn${menuOpen || isSpeakingThis ? ' is-visible' : ''}`}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label={`More actions for ${section.heading}`}
                onClick={() => setMenuOpen((prev) => !prev)}
              >
                <MoreHorizontal size={16} aria-hidden="true" />
              </button>
              {menuOpen && (
                <div className="lns-section-menu-popover" role="menu" aria-label={`Actions for ${section.heading}`}>
                  {canRefine && SECTION_QUICK_ACTIONS.map((action) => (
                    <button
                      key={action.id}
                      type="button"
                      role="menuitem"
                      className="lns-section-menu-item"
                      disabled={isRefining}
                      onClick={() => {
                        setMenuOpen(false);
                        onQuickRefine(sectionIndex, action.instruction);
                      }}
                    >
                      <Sparkles size={14} aria-hidden="true" />
                      <span>{action.label}</span>
                    </button>
                  ))}
                  {canRefine && (onCopySection || (speechSupported && onToggleSpeak)) && (
                    <div className="lns-popover-divider" role="separator" />
                  )}
                  {onCopySection && (
                    <button
                      type="button"
                      role="menuitem"
                      className="lns-section-menu-item"
                      onClick={handleCopy}
                    >
                      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                      <span>{copied ? 'Copied' : 'Copy section'}</span>
                    </button>
                  )}
                  {speechSupported && onToggleSpeak && (
                    <button
                      type="button"
                      role="menuitem"
                      className="lns-section-menu-item"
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
          )}
          <button
            type="button"
            className="lns-collapse-btn"
            aria-expanded={expanded}
            aria-label={expanded ? `Collapse ${section.heading}` : `Expand ${section.heading}`}
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
          </button>
        </div>
      </header>

      {expanded && (
        <div className="lns-prose">
          {isRule ? (
            points.map((point, idx) => (
              <p key={idx} className="lns-rule-copy">
                <NoteText value={typeof point === 'string' ? point : point.text} />
              </p>
            ))
          ) : (
            <ul className="lns-concept-list">
              {points.map((point, idx) => {
                const text = typeof point === 'string' ? point : point.text;
                const isMisconception = typeof point === 'object' && Boolean(point?.isMisconception);
                if (isMisconception) {
                  return (
                    <li key={idx} className="lns-inline-misconception">
                      <AlertTriangle size={17} aria-hidden="true" />
                      <div><NoteText value={text} /></div>
                    </li>
                  );
                }
                return (
                  <li key={idx}>
                    <NoteText value={text} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}
