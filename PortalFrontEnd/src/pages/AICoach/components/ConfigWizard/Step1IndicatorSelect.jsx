import React from 'react';
import styles from '../../styles/components.module.css';

/**
 * Step 1: Indicator Selection
 * Searchable list of curriculum indicators
 */
export default function Step1IndicatorSelect({ value, onChange }) {
  const [search, setSearch] = React.useState('');

  // Mock data - in production, fetch from API
  const mockIndicators = React.useMemo(() => [
    {
      id: '1',
      name: 'Photosynthesis',
      subject: 'Science',
      strand: 'Biology',
      subStrand: 'Plant Functions',
      description: 'Understand the process of photosynthesis in green plants'
    },
    {
      id: '2',
      name: 'Mitochondria Function',
      subject: 'Science',
      strand: 'Biology',
      subStrand: 'Cell Biology',
      description: 'Learn about mitochondrial structure and ATP production'
    },
    {
      id: '3',
      name: 'Quadratic Equations',
      subject: 'Mathematics',
      strand: 'Algebra',
      subStrand: 'Polynomial Functions',
      description: 'Solve and analyze quadratic equations'
    },
  ], []);

  const filteredIndicators = React.useMemo(() => {
    if (!search) return mockIndicators;
    const lowerSearch = search.toLowerCase();
    return mockIndicators.filter(ind =>
      ind.name.toLowerCase().includes(lowerSearch) ||
      ind.subject.toLowerCase().includes(lowerSearch) ||
      ind.description.toLowerCase().includes(lowerSearch)
    );
  }, [search, mockIndicators]);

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
          aria-label="Search indicators"
        />
        <p className={styles.helperText}>
          {filteredIndicators.length} indicator{filteredIndicators.length !== 1 ? 's' : ''} found
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '400px', overflowY: 'auto' }}>
        {filteredIndicators.length > 0 ? (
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
