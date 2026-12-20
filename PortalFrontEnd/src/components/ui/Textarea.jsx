import React from 'react';
import { cn } from '../../lib/utils';

export const Textarea = React.forwardRef(({ className, error, ...props }, ref) => {
  return (
    <textarea
      ref={ref}
      aria-invalid={error ? 'true' : undefined}
      className={cn(
        'flex min-h-24 w-full rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3.5 py-2.5 text-base text-fg-primary placeholder:text-fg-muted transition-colors duration-150 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
        error && 'border-danger focus-visible:border-danger focus-visible:ring-danger/25',
        className
      )}
      {...props}
    />
  );
});
Textarea.displayName = 'Textarea';

export default Textarea;
