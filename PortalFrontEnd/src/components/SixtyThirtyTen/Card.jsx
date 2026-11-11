import React from 'react';

/**
 * Card — generic structured surface (30% of the visual hierarchy).
 * Subtle border, soft shadow, smooth hover lift.
 */
export default function Card({
  children,
  raised = false,
  inner = true,
  className = '',
  ...props
}) {
  return (
    <div
      className={`st-card ${raised ? 'st-card--raised' : ''} ${inner ? 'st-card__inner' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

Card.Header = function CardHeader({ children, className = '' }) {
  return (
    <div className={`st-card__header ${className}`}>{children}</div>
  );
};

Card.Title = function CardTitle({ children, className = '' }) {
  return (
    <h5 className={`st-card__title ${className}`}>{children}</h5>
  );
};

Card.Subtitle = function CardSubtitle({ children, className = '' }) {
  return (
    <p className={`st-card__subtitle st-text-muted ${className}`}>
      {children}
    </p>
  );
};

export default Card;
