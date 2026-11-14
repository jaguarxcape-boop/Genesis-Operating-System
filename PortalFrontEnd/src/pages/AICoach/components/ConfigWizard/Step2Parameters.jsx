import React from 'react';
import styles from '../../styles/components.module.css';

/**
 * Step 2: Parameter Configuration
 * Set quantity, bloom level, and difficulty for question generation
 */
export default function Step2Parameters({
  quantity,
  bloom_level,
  difficulty_level,
  onQuantityChange,
  onBloomChange,
  onDifficultyChange,
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Quantity */}
      <div className={styles.formGroup}>
        <label className={styles.label}>
          Number of Questions
          <span style={{ color: 'var(--learn-muted)', fontSize: 'var(--text-sm)', fontWeight: '400' }}>
            {' '}(1-40)
          </span>
        </label>
        <input
          type="number"
          className={styles.input}
          min="1"
          max="40"
          value={quantity}
          onChange={(e) => onQuantityChange(Math.min(40, Math.max(1, parseInt(e.target.value, 10) || 1)))}
          aria-label="Number of questions to generate"
        />
        <p className={styles.helperText}>
          We recommend starting with 5-10 questions for review
        </p>
      </div>

      {/* Bloom's Level */}
      <div className={styles.formGroup}>
        <label className={styles.label}>Bloom's Level (Cognitive Demand)</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px' }}>
          {[
            { value: 1, label: 'Remember', icon: '📝' },
            { value: 2, label: 'Understand', icon: '💡' },
            { value: 3, label: 'Apply', icon: '⚙️' },
            { value: 4, label: 'Analyze', icon: '🔍' },
            { value: 5, label: 'Evaluate', icon: '⚖️' },
            { value: 6, label: 'Create', icon: '✨' },
          ].map((level) => (
            <button
              key={level.value}
              type="button"
              onClick={() => onBloomChange(level.value)}
              className={styles.buttonSmall}
              style={{
                background: bloom_level === level.value ? 'var(--learn-accent)' : 'var(--learn-surface-raised)',
                color: bloom_level === level.value ? 'white' : 'var(--learn-text)',
                border: bloom_level === level.value ? '2px solid var(--learn-accent)' : '1px solid var(--learn-border)',
                borderRadius: '8px',
                padding: '12px 16px',
                cursor: 'pointer',
                fontWeight: '500',
                transition: 'all var(--duration-base) var(--ease-out)',
              }}
              aria-pressed={bloom_level === level.value}
            >
              <span style={{ fontSize: '18px', marginRight: '4px' }}>{level.icon}</span>
              {level.label}
            </button>
          ))}
        </div>
        <p className={styles.helperText}>
          Higher levels create more challenging questions requiring critical thinking
        </p>
      </div>

      {/* Difficulty Level */}
      <div className={styles.formGroup}>
        <label className={styles.label}>Difficulty Level</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
          {[
            { value: 'foundation', label: 'Foundation', desc: 'Basic recall' },
            { value: 'core', label: 'Core', desc: 'Standard curriculum' },
            { value: 'advanced', label: 'Advanced', desc: 'Stretch concepts' },
          ].map((level) => (
            <button
              key={level.value}
              type="button"
              onClick={() => onDifficultyChange(level.value)}
              className={styles.buttonSmall}
              style={{
                background: difficulty_level === level.value ? 'var(--learn-accent)' : 'var(--learn-surface-raised)',
                color: difficulty_level === level.value ? 'white' : 'var(--learn-text)',
                border: difficulty_level === level.value ? '2px solid var(--learn-accent)' : '1px solid var(--learn-border)',
                borderRadius: '8px',
                padding: '12px 16px',
                cursor: 'pointer',
                fontWeight: '500',
                transition: 'all var(--duration-base) var(--ease-out)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              aria-pressed={difficulty_level === level.value}
            >
              <div style={{ fontWeight: '600', marginBottom: '4px' }}>{level.label}</div>
              <div style={{ fontSize: 'var(--text-xs)', opacity: 0.8 }}>{level.desc}</div>
            </button>
          ))}
        </div>
        <p className={styles.helperText}>
          Choose difficulty that matches your learners' proficiency level
        </p>
      </div>

      {/* Summary Card */}
      <div
        style={{
          background: 'var(--learn-accent-soft)',
          border: '1px solid var(--learn-accent)',
          borderRadius: '8px',
          padding: '16px',
          marginTop: '16px',
        }}
      >
        <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--learn-text)' }}>
          <strong>Configuration Summary:</strong><br />
          Generating {quantity} question{quantity !== 1 ? 's' : ''} at <strong>Bloom Level {bloom_level}</strong> with <strong>{difficulty_level}</strong> difficulty
        </p>
      </div>
    </div>
  );
}
