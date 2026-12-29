import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  X,
  Check,
  ArrowRight,
  Plus,
  LoaderCircle,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';

import { fetchCurriculumSearchIndex } from '../../api/staff/lessons';
import useModalBackIntercept from '../../hooks/useModalBackIntercept';
import { getScrollBehavior } from '../../utils/scrollUtils';
import { choiceFlashStyle } from './QuestionGenerator/constants';
import {
  buildDiverseIndicatorPreview,
  getQuickSubjectSuggestions,
} from './curriculumSearchPreview';
import './CurriculumSearchEngine.css';

const DEPARTMENT_LEVELS = {
  'Lower Primary': ['Basic 1', 'Basic 2', 'Basic 3'],
  'Upper Primary': ['Basic 4', 'Basic 5', 'Basic 6'],
  JHS: ['JHS 1', 'JHS 2', 'JHS 3', 'Basic 7', 'Basic 8', 'Basic 9'],
  SHS: ['SHS 1', 'SHS 2', 'SHS 3'],
};

const SUBJECT_ACRONYM_MAP = {
  'religious and moral education': ['rme'],
  'career technology': ['ct', 'cat', 'ca-tech', 'catech'],
  'creative arts and design': ['cad', 'ca', 'arts'],
  'creative arts': ['cad', 'ca', 'arts'],
  'social studies': ['ss', 'soc'],
  'information and communications technology': ['ict', 'it'],
  computing: ['ict', 'it', 'comp'],
  'integrated science': ['sci', 'int sci', 'science'],
  science: ['sci'],
  mathematics: ['math', 'maths'],
  'english language': ['eng', 'english'],
  'physical and health education': ['phe', 'pe'],
  'physical education': ['pe', 'phe'],
  'our world and our people': ['owop'],
  'ghanaian language': ['gh', 'glc'],
  'ghanaian language and culture': ['gh', 'glc'],
  french: ['fr', 'french'],
  'early childhood education': ['ece'],
};

const ACRONYM_TO_KEYWORDS = {
  rme: ['religious', 'moral', 'education'],
  ct: ['career', 'technology'],
  cat: ['career', 'technology'],
  'ca-tech': ['career', 'technology'],
  catech: ['career', 'technology'],
  cad: ['creative', 'arts', 'design'],
  ca: ['creative', 'arts'],
  ss: ['social', 'studies'],
  ict: ['computing', 'information', 'technology'],
  it: ['computing', 'information'],
  sci: ['science'],
  math: ['mathematics'],
  maths: ['mathematics'],
  eng: ['english'],
  phe: ['physical', 'health', 'education'],
  pe: ['physical', 'education'],
  owop: ['our', 'world', 'people'],
  glc: ['ghanaian', 'language'],
  gh: ['ghanaian', 'language'],
  ece: ['early', 'childhood'],
};

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightText({ text = '', query = '' }) {
  const value = String(text ?? '');
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  if (!value || !tokens.length) return <>{value}</>;

  const expanded = new Set();
  tokens.forEach((token) => {
    expanded.add(token);
    const clean = token.replace(/^b/i, '');
    if (clean) expanded.add(clean);
    (ACRONYM_TO_KEYWORDS[token] || []).forEach((word) => expanded.add(word));
  });

  const alternatives = [...expanded]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp);

  if (!alternatives.length) return <>{value}</>;

  const regex = new RegExp(`(${alternatives.join('|')})`, 'gi');
  const parts = value.split(regex);

  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <mark className="curriculum-highlight" key={`${part}-${index}`}>
            {part}
          </mark>
        ) : (
          <React.Fragment key={`${part}-${index}`}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}

function SearchInput({
  inputRef,
  value,
  placeholder,
  loading,
  resultCount,
  showCount,
  onChange,
  onClear,
  onFocus,
  onKeyDown,
  inputId,
}) {
  return (
    <div className="curriculum-search-bar">
      <span className="curriculum-search-icon" aria-hidden="true">
        {loading ? (
          <LoaderCircle size={18} className="curriculum-search-spinner" />
        ) : (
          <Search size={18} />
        )}
      </span>

      <input
        id={inputId}
        ref={inputRef}
        type="search"
        className="curriculum-search-input"
        placeholder={placeholder}
        value={value}
        role="combobox"
        aria-label="Search curriculum by topic, subject or code"
        aria-autocomplete="list"
        aria-expanded={resultCount > 0}
        aria-controls="curriculum-search-results-list"
        onFocus={onFocus}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
      />

      {value && (
        <button
          type="button"
          className="curriculum-search-clear"
          onClick={onClear}
          aria-label="Clear search"
        >
          <X size={17} />
        </button>
      )}

      {showCount && (
        <span className="curriculum-search-counter">
          {resultCount} {resultCount === 1 ? 'match' : 'matches'}
        </span>
      )}
    </div>
  );
}

export default function CurriculumSearchEngine({
  mode = 'single', // 'single' | 'mock'
  onSelectIndicator,
  onToggleIndicator,
  selectedIds = [],
  autoFocus = false,
  showResultsOnQuery = false,
  compact = false,
  accented = false,
  placeholder = 'Search by topic (e.g. Basic 5 ecosystem) or code...',
  validationDescriptionId,
}) {
  const [inputValue, setInputValue] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('ALL');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [indicators, setIndicators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);

  const desktopInputRef = useRef(null);
  const sheetInputRef = useRef(null);
  const desktopSearchLaunchRef = useRef(null);
  const mobileSearchLaunchRef = useRef(null);
  const resultsRef = useRef(null);
  const itemRefs = useRef([]);
  const touchStartY = useRef(0);
  const closedBySelectionRef = useRef(false);

  useModalBackIntercept(isMobileSheetOpen, () => setIsMobileSheetOpen(false));

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(inputValue), 160);
    return () => window.clearTimeout(timer);
  }, [inputValue]);

  useEffect(() => {
    let active = true;

    fetchCurriculumSearchIndex()
      .then((data) => {
        if (!active) return;
        setIndicators(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        console.error('Failed to load curriculum search index', err);
        setError('Curriculum data could not be loaded. Please try again.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (autoFocus) desktopInputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (!isMobileSheetOpen) return undefined;
    const timer = window.setTimeout(() => sheetInputRef.current?.focus(), 120);
    return () => window.clearTimeout(timer);
  }, [isMobileSheetOpen]);

  useEffect(() => {
    if (!isMobileSheetOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      const closedBySelection = closedBySelectionRef.current;
      closedBySelectionRef.current = false;
      if (!closedBySelection) {
        const launchRef = window.matchMedia('(max-width: 768px)').matches
          ? mobileSearchLaunchRef
          : desktopSearchLaunchRef;
        launchRef.current?.focus();
      }
    };
  }, [isMobileSheetOpen]);

  const availableSubjects = useMemo(() => {
    return [...new Set(indicators.map((item) => item.subject).filter(Boolean))].sort(
      (a, b) => a.localeCompare(b),
    );
  }, [indicators]);

  const quickSubjects = useMemo(
    () => getQuickSubjectSuggestions(availableSubjects, 8),
    [availableSubjects],
  );

  const searchResults = useMemo(() => {
    if (!indicators.length) return [];

    let pool = indicators;

    if (selectedSubject !== 'ALL') {
      pool = pool.filter((item) => item.subject === selectedSubject);
    }

    if (selectedDept !== 'ALL') {
      const levels = DEPARTMENT_LEVELS[selectedDept] || [];
      pool = pool.filter((item) => levels.includes(item.level));
    }

    const query = debouncedQuery.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!query) return buildDiverseIndicatorPreview(pool, 24);

    const tokens = query.split(' ').filter(Boolean);
    const cleanQuery = query.replace(/^b/i, '');
    const numericQuery = query.replace(/\D/g, '');
    const scored = [];

    pool.forEach((item) => {
      const code = String(item.code || '').toLowerCase();
      const cleanCode = code.replace(/^b/i, '');
      const numericCode = code.replace(/\D/g, '');
      const description = String(item.description || '').toLowerCase();
      const strand = String(item.strand || '').toLowerCase();
      const subStrand = String(item.sub_strand || '').toLowerCase();
      const standard = String(item.standard || '').toLowerCase();
      const subject = String(item.subject || '').toLowerCase();
      const level = String(item.level || '').toLowerCase();
      const aliases = SUBJECT_ACRONYM_MAP[subject] || [];

      let score = 0;

      if (code === query || cleanCode === cleanQuery) score += 200;
      else if (code.startsWith(query) || cleanCode.startsWith(cleanQuery)) score += 120;
      else if (code.includes(query) || cleanCode.includes(cleanQuery)) score += 80;
      else if (numericQuery.length >= 3 && numericCode.includes(numericQuery)) score += 70;

      if (description.includes(query)) score += 50;
      if (strand.includes(query) || subStrand.includes(query)) score += 45;
      if (subject.includes(query)) score += 40;

      let allTokensMatch = true;

      for (const token of tokens) {
        const cleanToken = token.replace(/^b/i, '');
        const matchesCode =
          code.includes(token) || (cleanToken && cleanCode.includes(cleanToken));
        const matchesSubject = subject.includes(token) || aliases.includes(token);
        const matchesTopic =
          description.includes(token) ||
          strand.includes(token) ||
          subStrand.includes(token) ||
          standard.includes(token) ||
          level.includes(token);

        if (matchesCode) score += 25;
        else if (matchesSubject) score += 20;
        else if (matchesTopic) score += 15;
        else {
          allTokensMatch = false;
          break;
        }
      }

      if (allTokensMatch || score >= 40) scored.push({ item, score });
    });

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 40)
      .map(({ item }) => item);
  }, [indicators, debouncedQuery, selectedSubject, selectedDept]);

  useEffect(() => {
    setHighlightedIndex((current) => {
      if (!searchResults.length) return -1;
      return Math.min(current, searchResults.length - 1);
    });
    itemRefs.current = [];
  }, [searchResults]);

  useEffect(() => {
    if (highlightedIndex < 0) return;
    itemRefs.current[highlightedIndex]?.scrollIntoView({
      block: 'nearest',
      behavior: getScrollBehavior(),
    });
  }, [highlightedIndex]);

  const selectedSet = useMemo(
    () => new Set((selectedIds || []).map(String)),
    [selectedIds],
  );

  const isFiltering = selectedSubject !== 'ALL' || selectedDept !== 'ALL';
  const hasQuery = Boolean(debouncedQuery.trim());

  const handleClear = useCallback(() => {
    setInputValue('');
    setDebouncedQuery('');
    setHighlightedIndex(-1);
    if (isMobileSheetOpen) sheetInputRef.current?.focus();
    else desktopInputRef.current?.focus();
  }, [isMobileSheetOpen]);

  const handleItemClick = useCallback(
    (item) => {
      if (mode === 'mock') {
        onToggleIndicator?.(item);
      } else {
        closedBySelectionRef.current = true;
        setIsMobileSheetOpen(false);
        onSelectIndicator?.(item);
      }
    },
    [mode, onSelectIndicator, onToggleIndicator],
  );

  const handleKeyDown = useCallback(
    (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setHighlightedIndex((current) =>
          Math.min(current + 1, searchResults.length - 1),
        );
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setHighlightedIndex((current) => Math.max(current - 1, 0));
      } else if (event.key === 'Enter') {
        const item =
          highlightedIndex >= 0
            ? searchResults[highlightedIndex]
            : searchResults[0];
        if (item) {
          event.preventDefault();
          handleItemClick(item);
        }
      } else if (event.key === 'Escape') {
        if (isMobileSheetOpen) setIsMobileSheetOpen(false);
        else if (inputValue) handleClear();
      }
    },
    [
      searchResults,
      highlightedIndex,
      handleItemClick,
      isMobileSheetOpen,
      inputValue,
      handleClear,
    ],
  );

  const resetFilters = useCallback(() => {
    setSelectedSubject('ALL');
    setSelectedDept('ALL');
  }, []);

  const resetSearchAndFilters = useCallback(() => {
    setInputValue('');
    setDebouncedQuery('');
    resetFilters();
    setHighlightedIndex(-1);
  }, [resetFilters]);

  const handleSearchFocus = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      setIsMobileSheetOpen(true);
    }
  }, []);

  const handleTouchStart = (event) => {
    touchStartY.current = event.touches[0].clientY;
  };

  const handleTouchEnd = (event) => {
    const endY = event.changedTouches[0]?.clientY ?? touchStartY.current;
    if (endY - touchStartY.current > 70) setIsMobileSheetOpen(false);
  };

  const renderFilters = () => (
    <div className="curriculum-filter-row">
      <label className="curriculum-filter-control public-questions-choice-flash" style={choiceFlashStyle(0)}>
        <span>Subject</span>
        <select
          value={selectedSubject}
          onChange={(event) => setSelectedSubject(event.target.value)}
          aria-label="Filter by subject"
        >
          <option value="ALL">All subjects</option>
          {availableSubjects.map((subject) => (
            <option value={subject} key={subject}>
              {subject}
            </option>
          ))}
        </select>
      </label>

      <label className="curriculum-filter-control public-questions-choice-flash" style={choiceFlashStyle(1)}>
        <span>School level</span>
        <select
          value={selectedDept}
          onChange={(event) => setSelectedDept(event.target.value)}
          aria-label="Filter by school level"
        >
          <option value="ALL">All levels</option>
          {Object.keys(DEPARTMENT_LEVELS).map((department) => (
            <option value={department} key={department}>
              {department}
            </option>
          ))}
        </select>
      </label>

      {isFiltering && (
        <button
          type="button"
          className="curriculum-filter-reset"
          onClick={resetFilters}
        >
          <RotateCcw size={14} aria-hidden="true" />
          Clear filters
        </button>
      )}
    </div>
  );

  const renderResult = (item, index) => {
    const isSelected = selectedSet.has(String(item.id));
    const isHighlighted = highlightedIndex === index;

    return (
      <article
        key={item.id}
        id={`curriculum-option-${item.id}`}
        style={choiceFlashStyle(index)}
        ref={(element) => {
          itemRefs.current[index] = element;
        }}
        className={[
          'curriculum-result-card',
          'public-questions-choice-flash',
          isSelected ? 'selected' : '',
          isHighlighted ? 'highlighted' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        role="option"
        aria-selected={isSelected}
        onClick={() => handleItemClick(item)}
        onMouseEnter={() => setHighlightedIndex(index)}
      >
        <div className="curriculum-result-main">
          <div className="curriculum-result-meta">
            <span className="curriculum-code-badge">
              <HighlightText text={item.code} query={debouncedQuery} />
            </span>
            <span className="curriculum-result-subject">
              {item.subject}
            </span>
            <span className="curriculum-result-level">{item.level}</span>
          </div>

          <div className="curriculum-result-hierarchy">
            {item.strand && <span>{item.strand}</span>}
            {item.strand && item.sub_strand && <span aria-hidden="true">/</span>}
            {item.sub_strand && <span>{item.sub_strand}</span>}
          </div>

          <p className="curriculum-result-description">
            <HighlightText text={item.description} query={debouncedQuery} />
          </p>
        </div>

        <button
          type="button"
          className={`curriculum-result-action ${isSelected ? 'added' : ''}`}
          onClick={(event) => {
            event.stopPropagation();
            handleItemClick(item);
          }}
          aria-label={
            mode === 'mock'
              ? `${isSelected ? 'Remove' : 'Add'} indicator ${item.code}`
              : `Select indicator ${item.code}`
          }
        >
          {mode === 'mock' ? (
            isSelected ? (
              <>
                <Check size={15} aria-hidden="true" />
                Added
              </>
            ) : (
              <>
                <Plus size={15} aria-hidden="true" />
                Add
              </>
            )
          ) : isSelected ? (
            <>
              <Check size={15} aria-hidden="true" />
              Selected
            </>
          ) : (
            <>
              Select
              <ArrowRight size={15} aria-hidden="true" />
            </>
          )}
        </button>
      </article>
    );
  };

  const renderResults = (inSheet = false) => {
    if (loading) {
      return (
        <div className="curriculum-search-state" role="status">
          <LoaderCircle size={20} className="curriculum-search-spinner" />
          <span>Loading curriculum indicators…</span>
        </div>
      );
    }

    if (error) {
      return (
        <div className="curriculum-search-state is-error" role="alert">
          {error}
        </div>
      );
    }

    if (!searchResults.length) {
      return (
        <div className="curriculum-search-empty" role="status">
          <div className="curriculum-empty-icon">
            <Search size={20} aria-hidden="true" />
          </div>
          <strong>No matching indicators</strong>
          <p>
            {hasQuery
              ? `No results for “${debouncedQuery.trim()}”. Try another topic, subject or curriculum code.`
              : 'Try changing the subject or school level filters.'}
          </p>
          {(hasQuery || isFiltering) && (
            <button
              type="button"
              className="curriculum-empty-reset"
              onClick={resetSearchAndFilters}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Reset search
            </button>
          )}
        </div>
      );
    }

    return (
      <div
        id={inSheet ? 'curriculum-sheet-results-list' : 'curriculum-search-results-list'}
        className="curriculum-search-results"
        ref={inSheet ? undefined : resultsRef}
        role="listbox"
        aria-label="Curriculum indicators"
      >
        {searchResults.map(renderResult)}
      </div>
    );
  };

  const renderQuickSubjectPills = () => {
    if (hasQuery || quickSubjects.length <= 1) return null;
    return (
      <div className="curriculum-subject-pills" role="group" aria-label="Quick filter by subject">
        <button
          type="button"
          className={`curriculum-subject-pill${selectedSubject === 'ALL' ? ' is-active' : ''}`}
          aria-pressed={selectedSubject === 'ALL'}
          onClick={() => setSelectedSubject('ALL')}
        >
          All subjects ({availableSubjects.length})
        </button>
        {quickSubjects.map((subject) => {
          const active = selectedSubject === subject;
          return (
            <button
              key={subject}
              type="button"
              className={`curriculum-subject-pill${active ? ' is-active' : ''}`}
              aria-pressed={active}
              onClick={() => setSelectedSubject(active ? 'ALL' : subject)}
            >
              {subject}
            </button>
          );
        })}
      </div>
    );
  };

  const statusText = hasQuery
    ? `${searchResults.length} ${searchResults.length === 1 ? 'result' : 'results'} for “${debouncedQuery.trim()}”`
    : isFiltering
      ? `${searchResults.length} indicators match your filters`
      : availableSubjects.length > 1
        ? `Showing a sample across ${availableSubjects.length} subjects (Basic 1 to SHS 3) — search any topic or pick a subject`
        : 'Browse indicators or search by topic, subject or code';

  const handleDialogKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setIsMobileSheetOpen(false);
      return;
    }
    if (event.key !== 'Tab') return;

    const focusableElements = event.currentTarget.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]',
    );
    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];
    if (!firstElement || !lastElement) return;

    if (event.shiftKey && document.activeElement === firstElement) {
      event.preventDefault();
      lastElement.focus();
    } else if (!event.shiftKey && document.activeElement === lastElement) {
      event.preventDefault();
      firstElement.focus();
    }
  };

  return (
    <section
      className={`curriculum-search${compact ? ' is-compact' : ''}${accented ? ' is-accented' : ''}`}
      role="search"
      aria-label="Curriculum indicator search"
    >
      <div className="curriculum-search-desktop">
        {compact ? (
          <button
            type="button"
            ref={desktopSearchLaunchRef}
            className="curriculum-search-launch"
            onClick={() => setIsMobileSheetOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={isMobileSheetOpen}
            aria-describedby={validationDescriptionId}
          >
            <Search size={18} aria-hidden="true" />
            <span>{inputValue || placeholder}</span>
            <SlidersHorizontal size={17} aria-hidden="true" />
          </button>
        ) : (
          <SearchInput
          inputRef={desktopInputRef}
          inputId="curriculum-search-input"
          value={inputValue}
          placeholder={placeholder}
          loading={loading}
          resultCount={searchResults.length}
          showCount={hasQuery && !loading}
          onChange={(value) => {
            setInputValue(value);
            setHighlightedIndex(-1);
          }}
          onClear={handleClear}
          onFocus={handleSearchFocus}
          onKeyDown={handleKeyDown}
          />
        )}

        {!compact && (!showResultsOnQuery || hasQuery) && (
          <>
            <div className="curriculum-search-toolbar">
              <div className="curriculum-search-toolbar-label">
                <SlidersHorizontal size={15} aria-hidden="true" />
                <span>Refine results</span>
              </div>
              {renderFilters()}
            </div>

            {renderQuickSubjectPills()}

            <div className="curriculum-search-status">
              <span>{statusText}</span>
              {mode === 'mock' && (
                <span className="curriculum-selection-count">
                  {selectedSet.size} selected
                </span>
              )}
            </div>

            {renderResults()}
          </>
        )}
      </div>

      <button
        type="button"
        className="curriculum-mobile-search-trigger"
        ref={mobileSearchLaunchRef}
        onClick={() => setIsMobileSheetOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={isMobileSheetOpen}
        aria-describedby={validationDescriptionId}
      >
        <Search size={18} aria-hidden="true" />
        <span>{inputValue || placeholder}</span>
        <SlidersHorizontal size={17} aria-hidden="true" />
      </button>

      {isMobileSheetOpen && createPortal(
        <>
          <div
            className="curriculum-sheet-backdrop"
            aria-hidden="true"
            onClick={() => setIsMobileSheetOpen(false)}
          />
          <div
            className={`curriculum-sheet-container open${accented ? ' is-accented' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="curriculum-search-dialog-title"
            onKeyDown={handleDialogKeyDown}
          >
            <div
              className="curriculum-sheet-handle-bar"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              <span className="curriculum-sheet-handle" />
            </div>

            <div className="curriculum-sheet-header">
              <div>
                <span className="curriculum-sheet-eyebrow">CURRICULUM LIBRARY</span>
                <h2 id="curriculum-search-dialog-title">Find an indicator</h2>
              </div>
              <button
                type="button"
                className="curriculum-sheet-close"
                onClick={() => setIsMobileSheetOpen(false)}
                aria-label="Close search"
              >
                <X size={19} />
              </button>
            </div>

            <SearchInput
              inputRef={sheetInputRef}
              inputId="curriculum-sheet-search-input"
              value={inputValue}
              placeholder={placeholder}
              loading={loading}
              resultCount={searchResults.length}
              showCount={hasQuery && !loading}
              onChange={(value) => {
                setInputValue(value);
                setHighlightedIndex(-1);
              }}
              onClear={handleClear}
              onKeyDown={handleKeyDown}
            />

            {(!showResultsOnQuery || hasQuery) && (
              <>
                <div className="curriculum-sheet-filters">{renderFilters()}</div>

                {renderQuickSubjectPills()}

                <div className="curriculum-search-status">
                  <span>{statusText}</span>
                  {mode === 'mock' && (
                    <span className="curriculum-selection-count">
                      {selectedSet.size} selected
                    </span>
                  )}
                </div>

                <div className="curriculum-sheet-results">{renderResults(true)}</div>
              </>
            )}

            <div className="curriculum-sheet-footer">
              <span>
                {mode === 'mock'
                  ? `${selectedSet.size} indicators selected`
                  : 'Choose an indicator to continue'}
              </span>
              <button
                type="button"
                onClick={() => setIsMobileSheetOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </>,
        document.querySelector('.learn-app-root') || document.body,
      )}
    </section>
  );
}
