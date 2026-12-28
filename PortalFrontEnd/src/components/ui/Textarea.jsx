import React from 'react';
import { cn } from '../../lib/utils';

export const Textarea = React.forwardRef(({ className, error, ...props }, ref) => {
  return (
    <textarea
      ref={ref}
      aria-invalid={error ? 'true' : undefined}
      className={cn(
        'gn-neu-input flex min-h-24 w-full px-3.5 py-2.5 text-base placeholder:text-fg-muted disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
        error && 'border-danger focus-visible:border-danger focus-visible:shadow-[var(--gn-neu-recessed-sm),0_0_0_3px_var(--gn-danger-soft)]',
        className
      )}
      {...props}
    />
  );
});
Textarea.displayName = 'Textarea';

export default Textarea;
