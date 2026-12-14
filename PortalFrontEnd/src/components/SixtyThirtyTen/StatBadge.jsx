import React from 'react';

/**
 * StatBadge — small 10% accent pill for status / key labels.
 */
export default function StatBadge({
  children,
  accent = true,
  className = '',
}) {
  return (
    <span
      className={`st-badge ${
        accent ? 'st-badge--accent' : 'st-badge--surface'
      } ${className}`}
    >
      {children}
    </span>
  );
}
