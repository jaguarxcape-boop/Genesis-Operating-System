import React from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { cn } from '../../lib/utils';

export const TooltipProvider = (props) => <TooltipPrimitive.Provider {...props} />;
export const Tooltip = (props) => <TooltipPrimitive.Root {...props} />;
export const TooltipTrigger = (props) => <TooltipPrimitive.Trigger {...props} />;

export const TooltipContent = React.forwardRef(
  ({ className, sideOffset = 6, ...props }, ref) => (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        ref={ref}
        sideOffset={sideOffset}
        className={cn(
          'gn-glass-overlay z-50 overflow-hidden rounded-[var(--gn-radius-xs)] px-3 py-1.5 text-xs font-medium text-fg-primary',
          className
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  )
);
TooltipContent.displayName = TooltipPrimitive.Content.displayName;
