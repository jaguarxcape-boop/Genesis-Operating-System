import { useId, useMemo, useState } from 'react';
import {
  ACTION_VERBS,
  BLOOM_ACTION_VERB_GROUPS,
  getOutcomeLanguageConfig,
  insertActionVerb,
} from './actionVerbs';

export default function ActionVerbPicker({
  value,
  onChange,
  inputRef,
  id,
  subject = '',
  languageVariant = '',
}) {
  const generatedId = useId();
  const idPrefix = id || generatedId;
  const [query, setQuery] = useState('');
  const ghConfig = useMemo(
    () => getOutcomeLanguageConfig(subject, languageVariant),
    [subject, languageVariant],
  );
  const isDialectPicker = Boolean(ghConfig?.verbGroups?.length);
  const totalVerbCount = useMemo(() => (
    isDialectPicker
      ? ghConfig.verbGroups.reduce((sum, g) => sum + g.verbs.length, 0)
      : ACTION_VERBS.length
  ), [ghConfig, isDialectPicker]);

  const filteredGroups = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (isDialectPicker) {
      return ghConfig.verbGroups
        .map((group) => ({
          ...group,
          verbs: normalizedQuery
            ? group.verbs.filter((item) => (
              item.value.toLocaleLowerCase().includes(normalizedQuery)
              || item.gloss.toLocaleLowerCase().includes(normalizedQuery)
            ))
            : group.verbs,
        }))
        .filter(({ verbs }) => verbs.length > 0);
    }
    return BLOOM_ACTION_VERB_GROUPS
      .map((group) => ({
        ...group,
        verbs: normalizedQuery
          ? group.verbs.filter((verb) => verb.includes(normalizedQuery))
          : group.verbs,
      }))
      .filter(({ verbs }) => verbs.length > 0);
  }, [query, isDialectPicker, ghConfig]);
  const hasMatchingVerbs = filteredGroups.length > 0;

  const selectVerb = (verb) => {
    const insertion = insertActionVerb(value, verb, { subject, languageVariant });
    onChange(insertion.value);
    requestAnimationFrame(() => {
      const input = typeof inputRef === 'function' ? inputRef() : inputRef?.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(insertion.caret, insertion.caret);
    });
  };

  const insertSpecialChar = (char) => {
    const input = typeof inputRef === 'function' ? inputRef() : inputRef?.current;
    const text = typeof value === 'string' ? value : '';
    const start = typeof input?.selectionStart === 'number' ? input.selectionStart : text.length;
    const end = typeof input?.selectionEnd === 'number' ? input.selectionEnd : start;
    const nextValue = `${text.slice(0, start)}${char}${text.slice(end)}`;
    const nextCaret = start + char.length;
    onChange(nextValue);
    requestAnimationFrame(() => {
      if (!input) return;
      input.focus();
      input.setSelectionRange(nextCaret, nextCaret);
    });
  };

  return (
    <details className="action-verb-picker">
      <summary aria-controls={`${idPrefix}-verbs`}>
        <span>{isDialectPicker ? `${ghConfig.variant} action verbs` : 'Bloom’s action verbs'}</span>
        <span className="action-verb-count">{totalVerbCount}</span>
      </summary>
      <div className="action-verb-panel" id={`${idPrefix}-verbs`}>
        {ghConfig?.bglChars?.length > 0 && (
          <div
            className="action-verb-options"
            role="group"
            aria-label={`Insert ${ghConfig.variant} BGL letters`}
            style={{ marginBottom: '0.5rem', alignItems: 'center' }}
          >
            <span style={{ fontSize: '0.75rem', opacity: 0.8, marginRight: '0.25rem' }}>
              Insert letters:
            </span>
            {ghConfig.bglChars.map((ch) => (
              <button
                key={ch}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => insertSpecialChar(ch)}
                title={`Insert ${ch}`}
              >
                {ch}
              </button>
            ))}
          </div>
        )}
        <p className="action-verb-taxonomy-note">
          {isDialectPicker
            ? `Observable ${ghConfig.variant} action verbs grouped by Bloom’s Taxonomy. You can use any natural ${ghConfig.variant} learner opening (such as “${ghConfig.starterFrame} ...” or “Asuafo no betumi ...”).`
            : 'Grouped by Bloom’s Taxonomy of Educational Objectives. Choose a verb that matches the thinking task.'}
        </p>
        <label className="action-verb-search-label">
          <span className="sr-only">Search action verbs</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={isDialectPicker ? `Search ${ghConfig.variant} or English verbs` : 'Search verbs'}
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
                  {verbs.map((entry) => {
                    const verbValue = typeof entry === 'string' ? entry : entry.value;
                    const gloss = typeof entry === 'string' ? '' : entry.gloss;
                    return (
                      <button
                        key={verbValue}
                        type="button"
                        onClick={() => selectVerb(verbValue)}
                        title={gloss ? `${verbValue} (${gloss})` : verbValue}
                      >
                        {verbValue}{gloss ? ` · ${gloss}` : ''}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : <p className="action-verb-empty">No matching verbs.</p>}
      </div>
    </details>
  );
}
