import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  Filter,
  MoreVertical,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import './QuestionHistory.css';

/* ── Formatting Helpers ─────────────────────────────────────────────────── */

function formatName(value) {
  return value === 'subjective' ? 'Written response' : 'Multiple choice';
}

function displayDate(value) {
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function displayTime(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/* ── Main Component ──────────────────────────────────────────────────────── */

export default function QuestionHistory({
  summaries = [],
  loading = false,
  onBack,
  onOpen,
  onReuse,
  onDelete,
  onClear,
  onRename,
}) {
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState('');
  const [dateSort, setDateSort] = useState('newest');

  // Menu states
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [cardMenuId, setCardMenuId] = useState(null);
  const [showClearModal, setShowClearModal] = useState(false);

  // Inline rename state
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState('');

  const topMenuRef = useRef(null);
  const moreFiltersRef = useRef(null);

  // Close menus on outside click or Escape key
  useEffect(() => {
    function handleClickOutside(e) {
      if (topMenuRef.current && !topMenuRef.current.contains(e.target)) {
        setTopMenuOpen(false);
      }
      if (moreFiltersRef.current && !moreFiltersRef.current.contains(e.target)) {
        setMoreFiltersOpen(false);
      }
      if (cardMenuId && !e.target.closest('.qh-card-menu-anchor')) {
        setCardMenuId(null);
      }
    }

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setTopMenuOpen(false);
        setMoreFiltersOpen(false);
        setCardMenuId(null);
        setShowClearModal(false);
        setRenamingId(null);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [cardMenuId]);

  /* Unique subjects & classes */
  const subjects = useMemo(
    () => [...new Set(summaries.map((item) => item.subject).filter(Boolean))].sort(),
    [summaries]
  );

  const levels = useMemo(
    () =>
      [
        ...new Set(
          summaries
            .filter((item) => !subjectFilter || item.subject === subjectFilter)
            .map((item) => item.level)
            .filter(Boolean)
        ),
      ].sort(),
    [summaries, subjectFilter]
  );

  /* Filter and sort */
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = summaries.filter((item) => {
      if (subjectFilter && item.subject !== subjectFilter) return false;
      if (levelFilter && item.level !== levelFilter) return false;
      if (formatFilter && item.question_format !== formatFilter) return false;
      if (!query) return true;
      return [item.title, item.subject, item.level, ...(item.indicator_codes || [])]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(query));
    });

    if (dateSort === 'oldest') return [...list].reverse();
    return list;
  }, [summaries, search, subjectFilter, levelFilter, formatFilter, dateSort]);

  const anyFilterActive = Boolean(
    subjectFilter || levelFilter || formatFilter || search || dateSort !== 'newest'
  );

  const resetAllFilters = () => {
    setSearch('');
    setSubjectFilter('');
    setLevelFilter('');
    setFormatFilter('');
    setDateSort('newest');
    setMoreFiltersOpen(false);
  };

  const beginRename = (item) => {
    setRenamingId(item.history_id);
    setRenameValue(
      item.title || `${item.subject || 'Question set'}${item.level ? ` – ${item.level}` : ''}`
    );
  };

  const commitRename = async (item) => {
    const title = renameValue.trim();
    if (!title) return;
    await onRename?.(item.history_id, title);
    setRenamingId(null);
  };

  const hasExtraFilters = Boolean(formatFilter || dateSort !== 'newest');

  return (
    <section className="qh-page-container" aria-labelledby="qh-page-title">
      {/* ── Top Navigation Bar: Back Arrow on Left, Three-dot Menu on Right ── */}
      <div className="qh-top-nav">
        {onBack ? (
          <button
            type="button"
            className="qh-back-btn"
            onClick={onBack}
            aria-label="Back to generator"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Generator</span>
          </button>
        ) : (
          <div />
        )}

        {summaries.length > 0 && onClear && (
          <div className="qh-menu-anchor" ref={topMenuRef}>
            <button
              type="button"
              className="qh-top-menu-btn"
              onClick={() => setTopMenuOpen((v) => !v)}
              aria-label="History options"
              aria-expanded={topMenuOpen}
            >
              <MoreVertical size={18} aria-hidden="true" />
            </button>

            {topMenuOpen && (
              <div className="qh-menu-dropdown" role="menu">
                <button
                  type="button"
                  className="qh-menu-item qh-item-danger"
                  role="menuitem"
                  onClick={() => {
                    setTopMenuOpen(false);
                    setShowClearModal(true);
                  }}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span>Clear history</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Page Header: Clean & Compact (No Bordered Container or Illustration) ── */}
      <header className="qh-page-header">
        <h1 id="qh-page-title" className="qh-page-title">
          Question History
        </h1>
        <p className="qh-page-subtitle">Access and reuse your previous question sets.</p>
      </header>

      {/* ── Search Bar ── */}
      <div className="qh-search-bar-wrap">
        <Search size={18} className="qh-search-icon" aria-hidden="true" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by subject, class or topic..."
          className="qh-search-input"
          aria-label="Search question history"
        />
        {search && (
          <button
            type="button"
            className="qh-search-clear"
            onClick={() => setSearch('')}
            aria-label="Clear search query"
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* ── Filter Row: Horizontally Scrollable ── */}
      <div className="qh-filter-row" role="group" aria-label="Filter history">
        {/* All (count) button */}
        <button
          type="button"
          className={`qh-filter-pill ${!anyFilterActive ? 'is-active' : ''}`}
          onClick={resetAllFilters}
        >
          All ({summaries.length})
        </button>

        {/* By Subject Dropdown Pill */}
        <div className="qh-dropdown-pill-wrap">
          <select
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setLevelFilter('');
            }}
            className="qh-native-select"
            aria-label="Filter by subject"
          >
            <option value="">Subject</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <div className={`qh-filter-pill ${subjectFilter ? 'is-active' : ''}`}>
            <span>{subjectFilter || 'Subject'}</span>
            <ChevronDown size={14} className="qh-chevron" aria-hidden="true" />
          </div>
        </div>

        {/* By Class Dropdown Pill */}
        <div className="qh-dropdown-pill-wrap">
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="qh-native-select"
            aria-label="Filter by class"
          >
            <option value="">Class</option>
            {levels.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <div className={`qh-filter-pill ${levelFilter ? 'is-active' : ''}`}>
            <span>{levelFilter || 'Class'}</span>
            <ChevronDown size={14} className="qh-chevron" aria-hidden="true" />
          </div>
        </div>

        {/* More Filters Popover Trigger */}
        <div className="qh-dropdown-pill-wrap" ref={moreFiltersRef}>
          <button
            type="button"
            className={`qh-filter-pill ${hasExtraFilters ? 'is-active' : ''}`}
            onClick={() => setMoreFiltersOpen((v) => !v)}
            aria-expanded={moreFiltersOpen}
            aria-haspopup="true"
          >
            <span>More filters</span>
            {hasExtraFilters && <span className="qh-active-dot" aria-hidden="true" />}
            <ChevronDown size={14} className="qh-chevron" aria-hidden="true" />
          </button>

          {moreFiltersOpen && (
            <div className="qh-more-filters-popover" role="dialog" aria-label="Extra filters">
              <div className="qh-popover-section">
                <label className="qh-popover-label">Question Format</label>
                <div className="qh-popover-options">
                  <button
                    type="button"
                    className={`qh-popover-option ${!formatFilter ? 'selected' : ''}`}
                    onClick={() => setFormatFilter('')}
                  >
                    All formats
                  </button>
                  <button
                    type="button"
                    className={`qh-popover-option ${formatFilter === 'multiple_choice' ? 'selected' : ''}`}
                    onClick={() => setFormatFilter('multiple_choice')}
                  >
                    Multiple choice
                  </button>
                  <button
                    type="button"
                    className={`qh-popover-option ${formatFilter === 'subjective' ? 'selected' : ''}`}
                    onClick={() => setFormatFilter('subjective')}
                  >
                    Written response
                  </button>
                </div>
              </div>

              <div className="qh-popover-section">
                <label className="qh-popover-label">Order</label>
                <div className="qh-popover-options">
                  <button
                    type="button"
                    className={`qh-popover-option ${dateSort === 'newest' ? 'selected' : ''}`}
                    onClick={() => setDateSort('newest')}
                  >
                    Newest first
                  </button>
                  <button
                    type="button"
                    className={`qh-popover-option ${dateSort === 'oldest' ? 'selected' : ''}`}
                    onClick={() => setDateSort('oldest')}
                  >
                    Oldest first
                  </button>
                </div>
              </div>

              {hasExtraFilters && (
                <div className="qh-popover-footer">
                  <button
                    type="button"
                    className="qh-popover-reset"
                    onClick={() => {
                      setFormatFilter('');
                      setDateSort('newest');
                    }}
                  >
                    Reset
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Results Counter Line ── */}
      <div className="qh-count-line" aria-live="polite">
        <span>
          {filtered.length} {filtered.length === 1 ? 'question set' : 'question sets'}
        </span>
        {anyFilterActive && (
          <button type="button" className="qh-clear-filters-link" onClick={resetAllFilters}>
            Clear filters
          </button>
        )}
      </div>

      {/* ── Question History Cards List (Practical Mobile List Layout) ── */}
      {loading ? (
        <div className="qh-empty-box" role="status">
          <p>Loading saved question sets…</p>
        </div>
      ) : summaries.length === 0 ? (
        <div className="qh-empty-box">
          <RotateCcw size={32} className="qh-empty-icon" aria-hidden="true" />
          <h2 className="qh-empty-title">Your question history will appear here</h2>
          <p className="qh-empty-desc">
            Each question set you generate is stored in this browser so you can revisit and reuse it
            at any time.
          </p>
          {onBack && (
            <button type="button" className="qh-empty-action-btn" onClick={onBack}>
              Create Questions Now
            </button>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="qh-empty-box" role="status">
          <h2 className="qh-empty-title">No question sets match your filters</h2>
          <p className="qh-empty-desc">Try clearing your search query or choosing another subject/class.</p>
          <button type="button" className="qh-empty-action-btn" onClick={resetAllFilters}>
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="qh-cards-list">
          {filtered.map((item) => {
            const isEditing = renamingId === item.history_id;
            const isPartial = item.generation_status === 'partial';
            const isMenuOpen = cardMenuId === item.history_id;

            return (
              <article key={item.history_id} className="qh-history-card">
                {/* ── Card Top Row: Subject category uppercase & Status badge & Options menu ── */}
                <div className="qh-card-top-row">
                  <span className="qh-card-subject">
                    {item.subject ? item.subject.toUpperCase() : 'GENERAL'}
                  </span>

                  <div className="qh-card-top-right">
                    <span
                      className={`qh-status-badge ${isPartial ? 'is-partial' : 'is-completed'}`}
                    >
                      {isPartial ? 'Partial' : 'Completed'}
                    </span>

                    <div className="qh-card-menu-anchor">
                      <button
                        type="button"
                        className="qh-card-more-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCardMenuId(isMenuOpen ? null : item.history_id);
                        }}
                        aria-label="Question set options"
                        aria-expanded={isMenuOpen}
                      >
                        <MoreVertical size={16} aria-hidden="true" />
                      </button>

                      {isMenuOpen && (
                        <div className="qh-card-dropdown" role="menu">
                          <button
                            type="button"
                            className="qh-card-menu-item"
                            role="menuitem"
                            onClick={() => {
                              setCardMenuId(null);
                              beginRename(item);
                            }}
                          >
                            <Pencil size={14} aria-hidden="true" />
                            <span>Rename</span>
                          </button>
                          <button
                            type="button"
                            className="qh-card-menu-item qh-item-danger"
                            role="menuitem"
                            onClick={() => {
                              setCardMenuId(null);
                              onDelete?.(item.history_id);
                            }}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* ── Title & Subtitle or Inline Rename Form ── */}
                {isEditing ? (
                  <form
                    className="qh-rename-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename(item);
                    }}
                  >
                    <input
                      autoFocus
                      type="text"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      maxLength={120}
                      className="qh-rename-input"
                      aria-label="Rename question set"
                    />
                    <button
                      type="submit"
                      className="qh-rename-btn qh-rename-save"
                      aria-label="Save title"
                    >
                      <Check size={15} />
                    </button>
                    <button
                      type="button"
                      className="qh-rename-btn qh-rename-cancel"
                      onClick={() => setRenamingId(null)}
                      aria-label="Cancel rename"
                    >
                      <X size={15} />
                    </button>
                  </form>
                ) : (
                  <div className="qh-card-title-group">
                    <h2 className="qh-card-heading">
                      {item.title ||
                        [item.subject || 'Question Set', item.level].filter(Boolean).join(' – ')}
                    </h2>
                    {item.title && (item.subject || item.level) && (
                      <p className="qh-card-subheading">
                        {[item.subject, item.level].filter(Boolean).join(' – ')}
                      </p>
                    )}
                  </div>
                )}

                {/* ── Date and Time ── */}
                <div className="qh-card-meta-date">
                  <span className="qh-date-icon" aria-hidden="true">📅</span>
                  <span>
                    {displayDate(item.created_at)}
                    {displayTime(item.created_at) ? ` · ${displayTime(item.created_at)}` : ''}
                  </span>
                </div>

                {/* ── Details: Question count · Format ── */}
                <div className="qh-card-meta-details">
                  <span>
                    {item.question_count} {item.question_count === 1 ? 'question' : 'questions'} ·{' '}
                    {formatName(item.question_format)}
                  </span>
                </div>

                {/* ── Curriculum Indicator Codes ── */}
                {item.indicator_codes?.length > 0 && (
                  <div className="qh-card-curriculum">
                    <span className="qh-curriculum-label">Curriculum:</span>{' '}
                    <span className="qh-curriculum-code">
                      {item.indicator_codes.slice(0, 3).join(', ')}
                      {item.indicator_codes.length > 3
                        ? ` +${item.indicator_codes.length - 3} more`
                        : ''}
                    </span>
                  </div>
                )}

                {/* ── Card Subtle Divider ── */}
                <div className="qh-card-divider" aria-hidden="true" />

                {/* ── Card Bottom Actions: View Questions & Reuse ── */}
                <div className="qh-card-actions-row">
                  <button
                    type="button"
                    className="qh-action-btn qh-btn-view"
                    onClick={() => onOpen?.(item.history_id)}
                  >
                    View Questions
                  </button>

                  <button
                    type="button"
                    className="qh-action-btn qh-btn-reuse"
                    onClick={() =>
                      onReuse ? onReuse(item.history_id) : onOpen?.(item.history_id)
                    }
                  >
                    <span>Different questions</span>
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ── Subtle Bottom Notice ── */}
      <footer className="qh-page-footer">
        <p>
          Your saved question sets are stored in this browser. Clearing browser data will remove them.
        </p>
      </footer>

      {/* ── Confirmation Modal Dialog for Clear History ── */}
      {showClearModal && (
        <div
          className="qh-modal-backdrop"
          onClick={() => setShowClearModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="qh-confirm-title"
        >
          <div className="qh-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="qh-modal-body">
              <div className="qh-modal-icon-badge" aria-hidden="true">
                <Trash2 size={22} />
              </div>
              <div className="qh-modal-text">
                <h3 id="qh-confirm-title" className="qh-modal-title">
                  Clear question history?
                </h3>
                <p className="qh-modal-desc">
                  This will permanently remove all {summaries.length} saved question sets from this
                  browser. This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="qh-modal-footer">
              <button
                type="button"
                className="qh-modal-btn qh-modal-cancel"
                onClick={() => setShowClearModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="qh-modal-btn qh-modal-danger"
                onClick={() => {
                  setShowClearModal(false);
                  onClear?.();
                }}
              >
                Clear History
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
