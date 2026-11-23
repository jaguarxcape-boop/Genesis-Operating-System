import React from 'react';
import { useGetIndicators } from '../../hooks/useAPI';
import styles from '../../styles/components.module.css';

/**
 * Step 1: Indicator Selection
 * Searchable list of curriculum indicators from the backend
 */
export default function Step1IndicatorSelect({ value, onChange }) {
  const [search, setSearch] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');
  const { indicators, loading, error } = useGetIndicators(debouncedSearch);

  // Debounce search input
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

  const filteredIndicators = React.useMemo(() => {
    if (!search) return indicators;
    const lowerSearch = search.toLowerCase();
    return indicators.filter(ind =>
      (ind.name?.toLowerCase().includes(lowerSearch) ||
       ind.subject?.toLowerCase().includes(lowerSearch) ||
       ind.description?.toLowerCase().includes(lowerSearch))
    );
  }, [search, indicators]);

  return (
    <div>
      <div className={styles.formGroup}>
        <label className={styles.label}>Search Curriculum Indicators</label>
        <input
          type="text"
          className={styles.input}
          placeholder="Search by name, subject, or keyword..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          disabled={loading}
          aria-label="Search indicators"
        />
        {error && (
          <p style={{ color: 'var(--learn-error, #ef4444)', fontSize: 'var(--text-xs)', marginTop: '8px' }}>
            Error loading indicators: {error}
          </p>
        )}
        <p className={styles.helperText}>
          {loading ? 'Loading indicators...' : `${filteredIndicators.length} indicator${filteredIndicators.length !== 1 ? 's' : ''} found`}
        </p>
      </div>

      <div className={styles.scrollRegion} style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '400px', overflowY: 'auto' }}>
        {loading ? (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--learn-muted)' }}>
            Loading indicators...
          </div>
        ) : filteredIndicators.length > 0 ? (
          filteredIndicators.map((indicator) => (
            <div
              key={indicator.id}
              onClick={() => onChange(indicator)}
              style={{
                padding: '16px',
                border: value?.id === indicator.id ? '2px solid var(--learn-accent)' : '1px solid var(--learn-border)',
                borderRadius: '8px',
                background: value?.id === indicator.id ? 'var(--learn-accent-soft)' : 'var(--learn-surface-raised)',
                cursor: 'pointer',
                transition: 'all var(--duration-base) var(--ease-out)',
              }}
              role="button"
              tabIndex={0}
              aria-selected={value?.id === indicator.id}
            >
              <h4 style={{ margin: 0, fontSize: 'var(--text-base)', fontWeight: '600' }}>
                {indicator.name}
              </h4>
              <p style={{ margin: '4px 0', fontSize: 'var(--text-xs)', color: 'var(--learn-muted)' }}>
                {indicator.subject} › {indicator.strand}
              </p>
              <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--learn-text)' }}>
                {indicator.description}
              </p>
            </div>
          ))
        ) : (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--learn-muted)' }}>
            No indicators found. Try a different search.
          </div>
        )}
      </div>
    </div>
  );
}
