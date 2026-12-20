import React from 'react';
import { cn } from '../../lib/utils';

export const Input = React.forwardRef(({ className, type = 'text', error, ...props }, ref) => {
  return (
    <input
      ref={ref}
      type={type}
      aria-invalid={error ? 'true' : undefined}
      className={cn(
        'flex min-h-11 w-full rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3.5 py-2 text-base text-fg-primary placeholder:text-fg-muted transition-colors duration-150 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-10 md:text-sm',
        error && 'border-danger focus-visible:border-danger focus-visible:ring-danger/25',
        className
      )}
      {...props}
    />
  );
});
Input.displayName = 'Input';

export default Input;
