import React from 'react';
import styles from '../../styles/components.module.css';

/**
 * Step 3: Review Configuration
 * Final confirmation before generation starts
 */
export default function Step3Review({
  indicator,
  quantity,
  bloom_level,
  difficulty_level,
  onEdit,
}) {
  const bloomLevelNames = {
    3: 'Apply',
    4: 'Analyze',
    5: 'Evaluate',
    6: 'Create',
  };

  const difficultyLabels = {
    foundation: 'Foundation',
    core: 'Core',
    extended: 'Extended',
  };

  const bloomDescription = {
    3: 'Apply knowledge in new situations',
    4: 'Break down concepts into components',
    5: 'Make judgments and evaluate',
    6: 'Design and create new work',
  };

  return (
    <div>
      <div style={{ marginBottom: '32px' }}>
        <h3 style={{ margin: '0 0 16px 0', fontSize: 'var(--text-lg)', fontWeight: '600' }}>
          Review Your Configuration
        </h3>
        <p style={{ margin: 0, color: 'var(--learn-muted)', fontSize: 'var(--text-sm)' }}>
          Double-check all settings before proceeding to generation
        </p>
      </div>

      {/* Indicator Card */}
      <div style={{ marginBottom: '20px' }}>
        <div
          style={{
            padding: '20px',
            background: 'var(--learn-surface-raised)',
            borderRadius: '12px',
            borderLeft: '4px solid var(--learn-accent)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
            <div style={{ flex: 1 }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: 'var(--text-base)', fontWeight: '600' }}>
                {indicator?.name || 'Not selected'}
              </h4>
              <p style={{ margin: '4px 0', fontSize: 'var(--text-xs)', color: 'var(--learn-muted)' }}>
                {indicator?.subject} › {indicator?.strand}
              </p>
              <p style={{ margin: '8px 0 0 0', fontSize: 'var(--text-sm)', color: 'var(--learn-text)' }}>
                {indicator?.description}
              </p>
            </div>
            <button
              onClick={() => onEdit(0)}
              style={{
                padding: '8px 16px',
                background: 'var(--learn-accent)',
                color: 'var(--learn-bg)',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontWeight: '600',
                fontSize: 'var(--text-xs)',
                transition: 'all var(--duration-base) var(--ease-out)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              Edit
            </button>
          </div>
        </div>
      </div>

      {/* Parameters Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '16px',
          marginBottom: '32px',
        }}
      >
        {/* Quantity */}
        <div
          style={{
            padding: '16px',
            background: 'var(--learn-surface)',
            borderRadius: '8px',
            border: '1px solid var(--learn-border)',
          }}
        >
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--learn-muted)', marginBottom: '8px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Quantity
          </div>
          <div style={{ fontSize: 'var(--text-xl)', fontWeight: '700', color: 'var(--learn-accent)', marginBottom: '12px' }}>
            {quantity}
          </div>
          <button
            onClick={() => onEdit(1)}
            style={{
              padding: '8px 12px',
              background: 'transparent',
              color: 'var(--learn-accent)',
              border: `1px solid var(--learn-accent)`,
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: 'var(--text-xs)',
              fontWeight: '600',
              transition: 'all var(--duration-base) var(--ease-out)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--learn-accent)';
              e.currentTarget.style.color = 'var(--learn-bg)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = 'var(--learn-accent)';
            }}
          >
            Change
          </button>
        </div>

        {/* Bloom Level */}
        <div
          style={{
            padding: '16px',
            background: 'var(--learn-surface)',
            borderRadius: '8px',
            border: '1px solid var(--learn-border)',
          }}
        >
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--learn-muted)', marginBottom: '8px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Bloom Level
          </div>
          <div style={{ fontSize: 'var(--text-base)', fontWeight: '700', marginBottom: '4px' }}>
            Level {bloom_level}
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--learn-muted)', marginBottom: '12px' }}>
            {bloomLevelNames[bloom_level]} - {bloomDescription[bloom_level]}
          </div>
          <button
            onClick={() => onEdit(1)}
            style={{
              padding: '8px 12px',
              background: 'transparent',
              color: 'var(--learn-accent)',
              border: `1px solid var(--learn-accent)`,
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: 'var(--text-xs)',
              fontWeight: '600',
              transition: 'all var(--duration-base) var(--ease-out)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--learn-accent)';
              e.currentTarget.style.color = 'var(--learn-bg)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = 'var(--learn-accent)';
            }}
          >
            Change
          </button>
        </div>

        {/* Difficulty */}
        <div
          style={{
            padding: '16px',
            background: 'var(--learn-surface)',
            borderRadius: '8px',
            border: '1px solid var(--learn-border)',
          }}
        >
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--learn-muted)', marginBottom: '8px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Difficulty
          </div>
          <div style={{ fontSize: 'var(--text-base)', fontWeight: '700', marginBottom: '12px' }}>
            {difficultyLabels[difficulty_level]}
          </div>
          <button
            onClick={() => onEdit(1)}
            style={{
              padding: '8px 12px',
              background: 'transparent',
              color: 'var(--learn-accent)',
              border: `1px solid var(--learn-accent)`,
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: 'var(--text-xs)',
              fontWeight: '600',
              transition: 'all var(--duration-base) var(--ease-out)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--learn-accent)';
              e.currentTarget.style.color = 'var(--learn-bg)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = 'var(--learn-accent)';
            }}
          >
            Change
          </button>
        </div>
      </div>

      {/* Summary Box */}
      <div
        style={{
          padding: '20px',
          background: 'var(--learn-accent-soft)',
          borderRadius: '8px',
          borderLeft: '4px solid var(--learn-accent)',
        }}
      >
        <h4 style={{ margin: '0 0 12px 0', fontSize: 'var(--text-base)', fontWeight: '600' }}>
          Ready to generate?
        </h4>
        <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--learn-text)' }}>
          You will generate <strong>{quantity}</strong> {quantity === 1 ? 'question' : 'questions'} at Bloom level <strong>{bloom_level}</strong> ({bloomLevelNames[bloom_level]}) with <strong>{difficultyLabels[difficulty_level]}</strong> difficulty.
        </p>
      </div>
    </div>
  );
}
