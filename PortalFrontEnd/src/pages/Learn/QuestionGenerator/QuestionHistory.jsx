import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  Eye,
  FileText,
  FlaskConical,
  HelpCircle,
  Info,
  LayoutGrid,
  List,
  Monitor,
  Pencil,
  RotateCcw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import './QuestionHistory.css';

/* ── Helpers ────────────────────────────────────────────────────────────── */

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

/** Subject-specific card icon */
function CardSubjectIcon({ subject = '' }) {
  const s = subject.toLowerCase();

  if (s.includes('math')) {
    return (
      <div className="qh-subject-icon qh-subject-math" aria-hidden="true">
        <span className="qh-math-symbols">
          <span>+</span><span>−</span>
          <span>×</span><span>÷</span>
        </span>
      </div>
    );
  }

  if (s.includes('sci')) {
    return (
      <div className="qh-subject-icon qh-subject-science" aria-hidden="true">
        <FlaskConical size={24} />
      </div>
    );
  }

  return (
    <div className="qh-subject-icon qh-subject-general" aria-hidden="true">
      <BookOpen size={24} />
    </div>
  );
}

/* ── Decorative Hero Illustration ────────────────────────────────────────── */

function HeroDecorativeArt() {
  return (
    <div className="qh-hero-illustration-wrap" aria-hidden="true">
      <div className="qh-hero-ambient-glow" />
      <div className="qh-hero-sparkle qh-sparkle-1">✦</div>
      <div className="qh-hero-sparkle qh-sparkle-2">✦</div>
      <div className="qh-hero-doc">
        <div className="qh-doc-line qh-doc-line-1" />
        <div className="qh-doc-line qh-doc-line-2" />
        <div className="qh-doc-line qh-doc-line-3" />
        <div className="qh-doc-line qh-doc-line-4" />
      </div>
      <div className="qh-hero-clock-badge">
        <Clock size={20} className="qh-hero-clock-icon" />
      </div>
    </div>
  );
}

/* ── Main Component ──────────────────────────────────────────────────────── */

export default function QuestionHistory({
  summaries = [],
  loading = false,
  onBack,
  onOpen,
  onDelete,
  onClear,
  onRename,
}) {
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState('');
  const [dateSort, setDateSort] = useState('newest');
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'grid'

  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState('');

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

  const anyFilterActive = Boolean(subjectFilter || levelFilter || formatFilter || search);

  const beginRename = (item) => {
    setRenamingId(item.history_id);
    setRenameValue(
      item.title || `${item.subject || 'Question set'}${item.level ? ` · ${item.level}` : ''}`
    );
  };

  const commitRename = async (item) => {
    const title = renameValue.trim();
    if (!title) return;
    await onRename(item.history_id, title);
    setRenamingId(null);
  };

  return (
    <section className="qh-page-container" aria-labelledby="qh-page-title">
      {/* ── Top Navigation Bar with Back Button & Clear Action ── */}
      {(onBack || (summaries.length > 0 && onClear)) && (
        <div className="qh-top-nav">
          {onBack ? (
            <button
              type="button"
              className="qh-back-btn"
              onClick={onBack}
              aria-label="Back to generator"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Generator</span>
            </button>
          ) : <div />}

          {summaries.length > 0 && onClear && (
            <button
              type="button"
              className="qh-clear-history-pill qh-clear-top-nav"
              onClick={onClear}
              title="Clear all local history"
            >
              <Trash2 size={15} aria-hidden="true" />
              <span>Clear History</span>
            </button>
          )}
        </div>
      )}

      {/* ── Hero Banner ── */}
      <header className="qh-banner-card">
        <div className="qh-banner-left">
          <div className="qh-banner-icon-container" title="Saved History">
            <RotateCcw size={26} className="qh-banner-history-icon" />
          </div>
          <div className="qh-banner-divider" aria-hidden="true" />
          <div className="qh-banner-text">
            <h1 id="qh-page-title" className="qh-banner-title">
              Question History
            </h1>
            <p className="qh-banner-subtitle">
              View and reuse your previously saved question sets.
            </p>
          </div>
        </div>

        <HeroDecorativeArt />
      </header>

      {/* ── Search Bar ── */}
      <div className="qh-action-bar">
        <div className="qh-search-wrapper">
          <Search size={18} className="qh-search-glass" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by subject, class or indicator..."
            className="qh-search-field"
          />
          {search && (
            <button
              type="button"
              className="qh-search-clear-btn"
              onClick={() => setSearch('')}
              aria-label="Clear search query"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* ── Filters & View Mode Switcher Row ── */}
      <div className="qh-filter-toolbar">
        <div className="qh-filter-pills" role="group" aria-label="Filter sets">
          {/* All (count) button */}
          <button
            type="button"
            className={`qh-filter-pill qh-pill-all ${!anyFilterActive ? 'is-active' : ''}`}
            onClick={() => {
              setSearch('');
              setSubjectFilter('');
              setLevelFilter('');
              setFormatFilter('');
            }}
          >
            All ({filtered.length})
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
              <option value="">By Subject</option>
              {subjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <div className={`qh-filter-pill ${subjectFilter ? 'has-value' : ''}`}>
              <span>{subjectFilter || 'By Subject'}</span>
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
              <option value="">By Class</option>
              {levels.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
            <div className={`qh-filter-pill ${levelFilter ? 'has-value' : ''}`}>
              <span>{levelFilter || 'By Class'}</span>
              <ChevronDown size={14} className="qh-chevron" aria-hidden="true" />
            </div>
          </div>

          {/* By Format Dropdown Pill */}
          <div className="qh-dropdown-pill-wrap">
            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value)}
              className="qh-native-select"
              aria-label="Filter by format"
            >
              <option value="">By Format</option>
              <option value="multiple_choice">Multiple choice</option>
              <option value="subjective">Written response</option>
            </select>
            <div className={`qh-filter-pill ${formatFilter ? 'has-value' : ''}`}>
              <span>{formatFilter ? formatName(formatFilter) : 'By Format'}</span>
              <ChevronDown size={14} className="qh-chevron" aria-hidden="true" />
            </div>
          </div>

          {/* By Date Dropdown Pill */}
          <div className="qh-dropdown-pill-wrap">
            <select
              value={dateSort}
              onChange={(e) => setDateSort(e.target.value)}
              className="qh-native-select"
              aria-label="Sort by date"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
            <div className={`qh-filter-pill ${dateSort !== 'newest' ? 'has-value' : ''}`}>
              <span>By Date</span>
              <ChevronDown size={14} className="qh-chevron" aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* View Switch: Grid vs List */}
        <div className="qh-view-switcher" role="group" aria-label="View layout switch">
          <button
            type="button"
            className={`qh-view-btn ${viewMode === 'grid' ? 'is-active' : ''}`}
            onClick={() => setViewMode('grid')}
            title="Grid view"
            aria-label="Grid view"
          >
            <LayoutGrid size={17} />
          </button>
          <button
            type="button"
            className={`qh-view-btn ${viewMode === 'list' ? 'is-active' : ''}`}
            onClick={() => setViewMode('list')}
            title="List view"
            aria-label="List view"
          >
            <List size={18} />
          </button>
        </div>
      </div>

      {/* ── Cards List / Grid ── */}
      {loading ? (
        <div className="qh-empty-box" role="status">
          <p>Loading saved question sets…</p>
        </div>
      ) : summaries.length === 0 ? (
        <div className="qh-empty-box">
          <RotateCcw size={36} className="qh-empty-icon" aria-hidden="true" />
          <h3>Your question history will appear here</h3>
          <p>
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
          <h3>No question sets match your filters</h3>
          <p>Try clearing your search query or choosing another subject/class.</p>
          <button
            type="button"
            className="qh-empty-action-btn"
            onClick={() => {
              setSearch('');
              setSubjectFilter('');
              setLevelFilter('');
            }}
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className={`qh-cards-container qh-view-${viewMode}`}>
          {filtered.map((item) => {
            const isEditing = renamingId === item.history_id;
            const isPartial = item.generation_status === 'partial';

            return (
              <article
                key={item.history_id}
                className="qh-item-card"
                onClick={(e) => {
                  if (!e.target.closest('button, input, form, select, a')) {
                    onOpen?.(item.history_id);
                  }
                }}
              >
                {/* Left Cyan Accent Glow Bar */}
                <div className="qh-card-glow-strip" aria-hidden="true" />

                <div className="qh-card-inner">
                  {/* Left Subject Icon Box */}
                  <CardSubjectIcon subject={item.subject || ''} />

                  {/* Center Content Section */}
                  <div className="qh-card-main-col">
                    {/* Header Row: Title or Rename Form */}
                    {isEditing ? (
                      <form
                        className="qh-card-rename-form"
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
                          className="qh-card-rename-input"
                        />
                        <button
                          type="submit"
                          className="qh-rename-save-btn"
                          aria-label="Confirm rename"
                        >
                          <Check size={15} />
                        </button>
                        <button
                          type="button"
                          className="qh-rename-cancel-btn"
                          onClick={() => setRenamingId(null)}
                          aria-label="Cancel rename"
                        >
                          <X size={15} />
                        </button>
                      </form>
                    ) : (
                      <div className="qh-card-title-group">
                        <h2 className="qh-card-title">
                          {item.title ||
                            [item.subject || 'Question Set', item.level].filter(Boolean).join(' · ')}
                        </h2>
                        {item.title && (item.subject || item.level) && (
                          <p className="qh-card-subtitle">
                            {[item.subject, item.level].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Metadata Line 1 */}
                    <div className="qh-card-meta-line">
                      {item.level && (
                        <>
                          <span className="qh-meta-item">
                            <BookOpen size={14} className="qh-meta-icon" aria-hidden="true" />
                            <span>{item.level}</span>
                          </span>
                          <span className="qh-meta-sep" aria-hidden="true">
                            |
                          </span>
                        </>
                      )}

                      <span className="qh-meta-item">
                        <Calendar size={14} className="qh-meta-icon" aria-hidden="true" />
                        <span>
                          {displayDate(item.created_at)}
                          {displayTime(item.created_at) ? ` · ${displayTime(item.created_at)}` : ''}
                        </span>
                      </span>

                      <span className="qh-meta-sep" aria-hidden="true">
                        |
                      </span>

                      <span className="qh-meta-item">
                        <HelpCircle size={14} className="qh-meta-icon" aria-hidden="true" />
                        <span>
                          {item.question_count} question{item.question_count === 1 ? '' : 's'}
                        </span>
                      </span>
                    </div>

                    {/* Badges Line 2 */}
                    <div className="qh-card-badges-line">
                      <span className="qh-tag qh-tag-format">
                        <Monitor size={13} aria-hidden="true" />
                        <span>{formatName(item.question_format)}</span>
                      </span>

                      {isPartial ? (
                        <span className="qh-tag qh-tag-partial">
                          <Star size={12} fill="#eab308" color="#eab308" aria-hidden="true" />
                          <span>Partial</span>
                        </span>
                      ) : (
                        <span className="qh-tag qh-tag-completed">
                          <Check size={12} aria-hidden="true" />
                          <span>Completed</span>
                        </span>
                      )}
                    </div>

                    {/* Indicators Line 3 (NaCCA Curriculum codes) */}
                    {item.indicator_codes?.length > 0 && (
                      <div className="qh-card-indicators-wrap" aria-label="Curriculum indicators">
                        {item.indicator_codes.slice(0, 3).map((code) => (
                          <span key={code} className="qh-indicator-badge">
                            {code}
                          </span>
                        ))}
                        {item.indicator_codes.length > 3 && (
                          <span className="qh-indicator-badge qh-indicator-more">
                            +{item.indicator_codes.length - 3} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right Actions & Saved Pill */}
                  <div className="qh-card-actions-col">
                    <span className="qh-saved-badge">
                      <span className="qh-saved-dot">✓</span>
                      <span>Saved</span>
                    </span>

                    <div className="qh-actions-group">
                      <button
                        type="button"
                        className="qh-action-btn qh-btn-view"
                        onClick={() => onOpen?.(item.history_id)}
                        title="Open and project question set"
                      >
                        <Eye size={15} aria-hidden="true" />
                        <span>Open set</span>
                      </button>

                      <button
                        type="button"
                        className="qh-action-btn qh-btn-edit"
                        onClick={() => beginRename(item)}
                        title="Rename question set"
                      >
                        <Pencil size={15} aria-hidden="true" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        className="qh-action-btn qh-btn-delete"
                        onClick={() => onDelete?.(item.history_id)}
                        title="Delete from local browser history"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ── Bottom Notice Box ── */}
      <footer className="qh-bottom-notice" role="note">
        <div className="qh-notice-icon-circle">
          <Info size={18} className="qh-notice-icon" aria-hidden="true" />
        </div>
        <div className="qh-notice-text">
          <p className="qh-notice-primary">
            Your saved question sets are stored only in this browser.
          </p>
          <p className="qh-notice-secondary">
            They will be lost if you clear your browser data.
          </p>
        </div>
      </footer>
    </section>
  );
}
