import { useState, useEffect, useRef, useCallback } from 'react';
import { useArchiveStore } from '../../../store/archiveStore';

/**
 * ArchiveGlobalSearch
 * Always-visible persistent search bar in the AdminArchives header.
 * Debounced 350ms cross-year search by student name or admission number.
 * Results grouped by student, each showing which sealed years they appear in.
 * Clicking a result jumps to that year with the student context applied.
 */
export default function ArchiveGlobalSearch({ onSelectStudent }) {
  const { searchQuery, searchResults, searchLoading, searchArchives, clearSearch, setSelectedYear } =
    useArchiveStore();

  const [open, setOpen] = useState(false);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const debounceRef = useRef(null);

  const handleChange = useCallback((e) => {
    const q = e.target.value;
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      searchArchives(q);
    }, 350);
    if (!q.trim()) {
      clearSearch();
      setOpen(false);
    } else {
      setOpen(true);
    }
  }, [searchArchives, clearSearch]);

  const handleSelect = (result, yearEntry) => {
    setSelectedYear(yearEntry.year_id);
    setOpen(false);
    inputRef.current?.blur();
    if (onSelectStudent) onSelectStudent(result.student_id);
    clearSearch();
  };

  const handleClear = () => {
    if (inputRef.current) inputRef.current.value = '';
    clearSearch();
    setOpen(false);
  };

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target) &&
          inputRef.current && !inputRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const hasResults = searchResults.length > 0;

  return (
    <div className="archive-global-search" style={{ position: 'relative' }}>
      <div className="archive-search-input-wrap">
        <span className="archive-search-icon" aria-hidden="true">⌕</span>
        <input
          ref={inputRef}
          type="text"
          className="archive-search-input"
          placeholder="Search students across all sealed years…"
          defaultValue={searchQuery}
          onChange={handleChange}
          onFocus={() => { if (searchResults.length > 0) setOpen(true); }}
          aria-label="Search archives"
          id="archive-global-search-input"
          autoComplete="off"
        />
        {(searchLoading) && (
          <span className="archive-search-spinner" aria-hidden="true" />
        )}
        {searchQuery && !searchLoading && (
          <button className="archive-search-clear" onClick={handleClear} aria-label="Clear search">✕</button>
        )}
      </div>

      {open && (hasResults || searchLoading) && (
        <div ref={dropdownRef} className="archive-search-dropdown" role="listbox" aria-label="Search results">
          {searchLoading && !hasResults && (
            <div className="archive-search-empty">Searching…</div>
          )}
          {hasResults && searchResults.map((result) => (
            <div key={result.student_id} className="archive-search-student-group">
              <div className="archive-search-student-name">
                <span className="archive-search-student-icon">👤</span>
                <strong>{result.student_name}</strong>
                <span className="archive-search-adm">{result.admission_number}</span>
              </div>
              <div className="archive-search-years">
                {result.years_present.map((entry) => (
                  <button
                    key={entry.year_id}
                    className="archive-search-year-chip"
                    role="option"
                    onClick={() => handleSelect(result, entry)}
                    aria-label={`View ${result.student_name} in ${entry.label}`}
                  >
                    <span className="archive-chip-year">{entry.label}</span>
                    {entry.form_name && (
                      <span className="archive-chip-form">{entry.form_name}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {!searchLoading && searchResults.length === 0 && searchQuery && (
            <div className="archive-search-empty">No students found for "{searchQuery}"</div>
          )}
        </div>
      )}
    </div>
  );
}
