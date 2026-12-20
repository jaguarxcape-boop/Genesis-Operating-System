import React from 'react';
import { cn } from '../../lib/utils';

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}) {
  return (
    <header
      className={cn(
        'mb-6 flex flex-col gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end sm:justify-between',
        className
      )}
    >
      <div className="min-w-0 space-y-1">
        {eyebrow && (
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-accent">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-[clamp(1.375rem,1.2rem+0.7vw,1.75rem)] font-bold leading-tight tracking-tight text-fg-primary">
          {title}
        </h1>
        {description && (
          <p className="max-w-2xl text-sm text-fg-muted">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>
      )}
    </header>
  );
}

export default PageHeader;
