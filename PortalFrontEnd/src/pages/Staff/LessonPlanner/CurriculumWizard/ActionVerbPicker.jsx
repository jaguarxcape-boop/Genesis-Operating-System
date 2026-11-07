import { useMemo, useState } from 'react';
import { ACTION_VERBS, insertActionVerb } from './actionVerbs';

export default function ActionVerbPicker({ value, onChange, inputRef, id }) {
  const [query, setQuery] = useState('');
  const filteredVerbs = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return normalizedQuery
      ? ACTION_VERBS.filter((verb) => verb.includes(normalizedQuery))
      : ACTION_VERBS;
  }, [query]);

  const selectVerb = (verb) => {
    const insertion = insertActionVerb(value, verb);
    onChange(insertion.value);
    requestAnimationFrame(() => {
      const input = typeof inputRef === 'function' ? inputRef() : inputRef?.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(insertion.caret, insertion.caret);
    });
  };

  return (
    <details className="action-verb-picker">
      <summary aria-controls={id ? `${id}-verbs` : undefined}>
        <span>Action verbs</span>
        <span className="action-verb-count">{ACTION_VERBS.length}</span>
      </summary>
      <div className="action-verb-panel" id={id ? `${id}-verbs` : undefined}>
        <label className="action-verb-search-label">
          <span className="sr-only">Search action verbs</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search verbs"
          />
        </label>
        <div className="action-verb-options" role="group" aria-label="Available action verbs">
          {filteredVerbs.length ? filteredVerbs.map((verb) => (
            <button key={verb} type="button" onClick={() => selectVerb(verb)}>
              {verb}
            </button>
          )) : <p className="action-verb-empty">No matching verbs.</p>}
        </div>
      </div>
    </details>
  );
}
