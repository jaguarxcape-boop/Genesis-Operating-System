import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Search, X, Check, ArrowRight, Plus, LoaderCircle, Sparkles, Filter } from 'lucide-react';
import { fetchCurriculumSearchIndex } from '../../api/staff/lessons';
import './CurriculumSearchEngine.css';

const DEPARTMENT_LEVELS = {
  'Lower Primary': ['Basic 1', 'Basic 2', 'Basic 3'],
  'Upper Primary': ['Basic 4', 'Basic 5', 'Basic 6'],
  'JHS': ['JHS 1', 'JHS 2', 'JHS 3', 'Basic 7', 'Basic 8', 'Basic 9'],
};

/**
 * Highlights matches of query tokens in text safely.
 */
function HighlightText({ text, query }) {
  if (!text || !query || !query.trim()) return <span>{text}</span>;
  const tokens = query.trim().split(/\s+/).filter(Boolean).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (tokens.length === 0) return <span>{text}</span>;
  
  const regex = new RegExp(`(${tokens.join('|')})`, 'gi');
  const parts = text.split(regex);

  return (
    <span>
      {parts.map((part, i) =>
        regex.test(part) ? (
          <mark key={i} className="curriculum-highlight">{part}</mark>
        ) : (
          part
        )
      )}
    </span>
  );
}

export default function CurriculumSearchEngine({
  mode = 'single', // 'single' | 'mock'
  onSelectIndicator,
  onToggleIndicator,
  selectedIds = [],
  autoFocus = false,
  placeholder = 'Search any curriculum topic, keyword, or code (e.g. B4.2.1, fractions, digestive system)...',
}) {
  const [query, setQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('ALL');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [indicators, setIndicators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const inputRef = useRef(null);
  const resultsRef = useRef(null);
  const itemRefs = useRef([]);

  useEffect(() => {
    let active = true;
    fetchCurriculumSearchIndex()
      .then((data) => {
        if (active) {
          setIndicators(data || []);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          console.error('Failed to load curriculum search index', err);
          setError('Could not load curriculum data for search.');
          setLoading(false);
        }
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  // Extract unique subjects
  const availableSubjects = useMemo(() => {
    const subs = new Set();
    indicators.forEach((item) => {
      if (item.subject) subs.add(item.subject);
    });
    return Array.from(subs).sort();
  }, [indicators]);

  // Fast In-Memory Search & Scoring
  const searchResults = useMemo(() => {
    if (!indicators.length) return [];
    const trimmed = query.trim().toLowerCase();

    // Base filtering by subject and department
    let pool = indicators;
    if (selectedSubject !== 'ALL') {
      pool = pool.filter((item) => item.subject === selectedSubject);
    }
    if (selectedDept !== 'ALL') {
      const allowedLevels = DEPARTMENT_LEVELS[selectedDept] || [];
      pool = pool.filter((item) => allowedLevels.includes(item.level));
    }

    if (!trimmed) {
      // If no query, return first 24 in current filter
      return pool.slice(0, 24);
    }

    const tokens = trimmed.split(/\s+/).filter(Boolean);

    const scored = [];
    for (let i = 0; i < pool.length; i++) {
      const item = pool[i];
      const code = (item.code || '').toLowerCase();
      const desc = (item.description || '').toLowerCase();
      const strand = (item.strand || '').toLowerCase();
      const subStrand = (item.sub_strand || '').toLowerCase();
      const standard = (item.standard || '').toLowerCase();
      const subject = (item.subject || '').toLowerCase();
      const level = (item.level || '').toLowerCase();

      let score = 0;

      // Exact or prefix code match (highest relevance)
      if (code === trimmed) {
        score += 160;
      } else if (code.startsWith(trimmed)) {
        score += 100;
      } else if (code.includes(trimmed)) {
        score += 60;
      }

      // Exact phrase match in description
      if (desc.includes(trimmed)) {
        score += 45;
      }

      // All token match check
      let allTokensMatch = true;
      for (let t = 0; t < tokens.length; t++) {
        const token = tokens[t];
        if (
          code.includes(token) ||
          desc.includes(token) ||
          strand.includes(token) ||
          subStrand.includes(token) ||
          standard.includes(token) ||
          subject.includes(token) ||
          level.includes(token)
        ) {
          score += 12;
        } else {
          allTokensMatch = false;
          break;
        }
      }

      if (allTokensMatch || score >= 40) {
        scored.push({ item, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 40).map(s => s.item);
  }, [indicators, query, selectedSubject, selectedDept]);

  // Keep highlighted item in view during keyboard navigation
  useEffect(() => {
    if (highlightedIndex >= 0 && itemRefs.current[highlightedIndex]) {
      const element = itemRefs.current[highlightedIndex];
      element.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [highlightedIndex]);

  const handleItemClick = useCallback((item) => {
    if (mode === 'mock' && onToggleIndicator) {
      onToggleIndicator(item);
    } else if (onSelectIndicator) {
      onSelectIndicator(item);
    }
  }, [mode, onSelectIndicator, onToggleIndicator]);

  // Keyboard navigation
  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < searchResults.length - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : 0));
    } else if (e.key === 'Enter') {
      if (highlightedIndex >= 0 && searchResults[highlightedIndex]) {
        e.preventDefault();
        handleItemClick(searchResults[highlightedIndex]);
      } else if (searchResults.length > 0) {
        // Spotlight style: selecting top match if none specifically highlighted
        e.preventDefault();
        handleItemClick(searchResults[0]);
      }
    } else if (e.key === 'Escape') {
      setQuery('');
      setHighlightedIndex(-1);
    }
  };

  const selectedSet = useMemo(() => new Set(selectedIds.map(String)), [selectedIds]);

  const isFiltering = selectedSubject !== 'ALL' || selectedDept !== 'ALL';
  const activeDescendantId = highlightedIndex >= 0 && searchResults[highlightedIndex]
    ? `curriculum-option-${searchResults[highlightedIndex].id}`
    : undefined;

  return (
    <div className="curriculum-search" role="search" aria-label="Curriculum Search Engine">
      {/* Search Input Bar */}
      <div className="curriculum-search-bar">
        <span className="curriculum-search-icon" aria-hidden="true">
          {loading ? <LoaderCircle size={19} className="public-questions-spinner" /> : <Search size={19} />}
        </span>
        <input
          ref={inputRef}
          type="text"
          className="curriculum-search-input"
          placeholder={placeholder}
          value={query}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={searchResults.length > 0}
          aria-controls="curriculum-search-results-list"
          aria-activedescendant={activeDescendantId}
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlightedIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          aria-label="Search curriculum by topic or code"
        />
        {query && (
          <button
            type="button"
            className="curriculum-search-clear"
            onClick={() => {
              setQuery('');
              setHighlightedIndex(-1);
              inputRef.current?.focus();
            }}
            aria-label="Clear search query"
          >
            <span className="curriculum-search-clear-inner">
              <X size={15} aria-hidden="true" />
            </span>
          </button>
        )}
        {!loading && searchResults.length > 0 && query.trim() && (
          <span className="curriculum-search-counter">
            {searchResults.length} match{searchResults.length !== 1 ? 'es' : ''}
          </span>
        )}
      </div>

      {/* Filter Chips Rail */}
      <div className="curriculum-search-filters-rail" tabIndex={0} role="region" aria-label="Filter subjects and classes">
        <div className="curriculum-search-filters">
          <button
            type="button"
            className={`curriculum-filter-pill ${selectedSubject === 'ALL' ? 'active' : ''}`}
            aria-pressed={selectedSubject === 'ALL'}
            onClick={() => setSelectedSubject('ALL')}
          >
            All Subjects
          </button>
          {availableSubjects.map((sub) => (
            <button
              key={sub}
              type="button"
              className={`curriculum-filter-pill ${selectedSubject === sub ? 'active' : ''}`}
              aria-pressed={selectedSubject === sub}
              onClick={() => setSelectedSubject(selectedSubject === sub ? 'ALL' : sub)}
            >
              {sub}
            </button>
          ))}

          <div className="curriculum-filter-separator" aria-hidden="true" />

          <button
            type="button"
            className={`curriculum-filter-pill ${selectedDept === 'ALL' ? 'active' : ''}`}
            aria-pressed={selectedDept === 'ALL'}
            onClick={() => setSelectedDept('ALL')}
          >
            All Levels
          </button>
          {Object.keys(DEPARTMENT_LEVELS).map((dept) => (
            <button
              key={dept}
              type="button"
              className={`curriculum-filter-pill ${selectedDept === dept ? 'active' : ''}`}
              aria-pressed={selectedDept === dept}
              onClick={() => setSelectedDept(selectedDept === dept ? 'ALL' : dept)}
            >
              {dept}
            </button>
          ))}
        </div>
      </div>

      {/* Subheader / Status Info */}
      {!loading && !error && (
        <div className="curriculum-search-meta">
          <span>
            {query.trim()
              ? `Search results for "${query.trim()}"`
              : isFiltering
              ? `Filtered curriculum indicators (${searchResults.length} shown)`
              : 'Browse popular curriculum indicators or type above to search:'}
          </span>
          {isFiltering && (
            <button
              type="button"
              className="curriculum-filter-reset"
              onClick={() => {
                setSelectedSubject('ALL');
                setSelectedDept('ALL');
              }}
            >
              Reset filters
            </button>
          )}
        </div>
      )}

      {/* Search Results List */}
      {loading ? (
        <div className="curriculum-search-loading" role="status">
          <LoaderCircle size={20} className="public-questions-spinner" aria-hidden="true" />
          <span>Indexing 2,200+ NaCCA curriculum indicators…</span>
        </div>
      ) : error ? (
        <div className="curriculum-search-empty" role="alert">
          <strong>{error}</strong>
        </div>
      ) : searchResults.length > 0 ? (
        <div
          id="curriculum-search-results-list"
          className="curriculum-search-results"
          ref={resultsRef}
          role="listbox"
          aria-label="Curriculum Indicators"
        >
          {searchResults.map((item, index) => {
            const isSelected = selectedSet.has(String(item.id));
            const isHighlighted = highlightedIndex === index;

            return (
              <div
                key={item.id}
                id={`curriculum-option-${item.id}`}
                ref={(el) => (itemRefs.current[index] = el)}
                role="option"
                aria-selected={isSelected}
                tabIndex={0}
                className={`curriculum-result-card ${isSelected ? 'selected' : ''} ${isHighlighted ? 'highlighted' : ''}`}
                onClick={() => handleItemClick(item)}
                onMouseEnter={() => setHighlightedIndex(index)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleItemClick(item);
                  }
                }}
              >
                <div className="curriculum-result-header">
                  <div className="curriculum-result-badges">
                    <span className="curriculum-code-badge">
                      <HighlightText text={item.code} query={query} />
                    </span>
                    <span className="curriculum-subject-badge">{item.subject}</span>
                    <span className="curriculum-level-badge">{item.level}</span>
                  </div>

                  {mode === 'mock' ? (
                    <button
                      type="button"
                      className={`curriculum-action-btn ${isSelected ? 'added' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleItemClick(item);
                      }}
                      aria-label={`${isSelected ? 'Remove' : 'Add'} indicator ${item.code}`}
                    >
                      {isSelected ? (
                        <>
                          <Check size={14} aria-hidden="true" /> Added
                        </>
                      ) : (
                        <>
                          <Plus size={14} aria-hidden="true" /> Add to Assessment
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="curriculum-action-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleItemClick(item);
                      }}
                      aria-label={`Select indicator ${item.code} for questions`}
                    >
                      <span>Select for Questions</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="curriculum-result-breadcrumbs">
                  <span>{item.strand}</span> › {item.sub_strand}
                </div>

                <p className="curriculum-result-desc">
                  <HighlightText text={item.description} query={query} />
                </p>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="curriculum-search-empty">
          <strong>No matching curriculum indicators found</strong>
          <p>
            Try searching by different terms like &ldquo;forces&rdquo;, &ldquo;ratios&rdquo;, &ldquo;water cycle&rdquo;, or indicator code &ldquo;B5.1&rdquo;.
          </p>
          {isFiltering && (
            <button
              type="button"
              className="curriculum-search-clear-filters-btn"
              onClick={() => {
                setSelectedSubject('ALL');
                setSelectedDept('ALL');
              }}
            >
              Clear Subject &amp; Level Filters
            </button>
          )}
        </div>
      )}
    </div>
  );
}

