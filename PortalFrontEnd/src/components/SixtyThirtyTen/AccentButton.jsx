import React from 'react';

/**
 * AccentButton — the 10% glowing CTA.
 * Vibrant accent background with a soft glow that intensifies on hover.
 */
export default function AccentButton({
  children,
  ghost = false,
  size = 'md',
  full = false,
  disabled = false,
  className = '',
  ...props
}) {
  return (
    <button
      className={`st-btn ${
        ghost ? 'st-btn--ghost' : 'st-btn--accent'
      } ${size === 'sm' ? 'st-btn--sm' : size === 'lg' ? 'st-btn--lg' : ''} ${
        full ? 'st-btn--full' : ''
      } ${className}`}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
}
