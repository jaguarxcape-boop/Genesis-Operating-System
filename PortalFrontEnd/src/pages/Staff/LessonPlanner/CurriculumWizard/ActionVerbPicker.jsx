import { useId, useMemo, useState } from 'react';
import { ACTION_VERBS, BLOOM_ACTION_VERB_GROUPS, insertActionVerb } from './actionVerbs';

export default function ActionVerbPicker({ value, onChange, inputRef, id }) {
  const generatedId = useId();
  const idPrefix = id || generatedId;
  const [query, setQuery] = useState('');
  const filteredGroups = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return BLOOM_ACTION_VERB_GROUPS
      .map((group) => ({
        ...group,
        verbs: normalizedQuery
          ? group.verbs.filter((verb) => verb.includes(normalizedQuery))
          : group.verbs,
      }))
      .filter(({ verbs }) => verbs.length > 0);
  }, [query]);
  const hasMatchingVerbs = filteredGroups.length > 0;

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
      <summary aria-controls={`${idPrefix}-verbs`}>
        <span>Bloom’s action verbs</span>
        <span className="action-verb-count">{ACTION_VERBS.length}</span>
      </summary>
      <div className="action-verb-panel" id={`${idPrefix}-verbs`}>
        <p className="action-verb-taxonomy-note">
          Grouped by Bloom’s Taxonomy of Educational Objectives. Choose a verb that matches the thinking task.
        </p>
        <label className="action-verb-search-label">
          <span className="sr-only">Search action verbs</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search verbs"
          />
        </label>
        {hasMatchingVerbs ? (
          <div className="action-verb-groups" role="group" aria-label="Bloom's taxonomy action verbs">
            {filteredGroups.map(({ id: groupId, label, description, verbs }) => (
              <section className="action-verb-group" key={groupId} aria-labelledby={`${idPrefix}-${groupId}`}>
                <header className="action-verb-group-header">
                  <h3 id={`${idPrefix}-${groupId}`}>{label}</h3>
                  <span>{verbs.length}</span>
                </header>
                <p className="action-verb-group-description">{description}</p>
                <div className="action-verb-options" role="group" aria-label={`${label} verbs`}>
                  {verbs.map((verb) => (
                    <button key={verb} type="button" onClick={() => selectVerb(verb)}>
                      {verb}
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : <p className="action-verb-empty">No matching verbs.</p>}
      </div>
    </details>
  );
}
