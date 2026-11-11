import React from 'react';

/**
 * Highlight — 10% glowing key-value callout for the most important metric.
 * Use sparingly — this is the focal point of the 10%.
 */
export default function Highlight({
  children,
  dot = true,
  className = '',
}) {
  return (
    <div className={`st-highlight ${className}`}>
      {dot && <span className="st-highlight__dot" aria-hidden="true" />}
      {children}
    </div>
  );
}
