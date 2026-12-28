import React from 'react';
import { cn } from '../../lib/utils';

export const Input = React.forwardRef(({ className, type = 'text', error, ...props }, ref) => {
  return (
    <input
      ref={ref}
      type={type}
      aria-invalid={error ? 'true' : undefined}
      className={cn(
        'gn-neu-input flex min-h-11 w-full px-3.5 py-2 text-base placeholder:text-fg-muted disabled:cursor-not-allowed disabled:opacity-50 md:min-h-10 md:text-sm',
        error && 'border-danger focus-visible:border-danger focus-visible:shadow-[var(--gn-neu-recessed-sm),0_0_0_3px_var(--gn-danger-soft)]',
        className
      )}
      {...props}
    />
  );
});
Input.displayName = 'Input';

export default Input;
