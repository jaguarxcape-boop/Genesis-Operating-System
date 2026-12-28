import React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cn } from '../../lib/utils';
import { playSound } from '../../utils/soundEngine';

export const Tabs = ({ onValueChange, sound = 'select', ...props }) => (
  <TabsPrimitive.Root
    onValueChange={(val) => {
      if (sound) playSound(sound);
      onValueChange?.(val);
    }}
    {...props}
  />
);

export const TabsList = React.forwardRef(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      'gn-neu-segmented max-w-full overflow-x-auto text-fg-muted',
      className
    )}
    {...props}
  />
));
TabsList.displayName = TabsPrimitive.List.displayName;

export const TabsTrigger = React.forwardRef(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      'inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[var(--gn-radius-sm)] px-3.5 py-1.5 text-sm font-medium transition-all duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50 data-[state=active]:border data-[state=active]:border-[var(--gn-glass-border)] data-[state=active]:bg-[var(--gn-surface-raised)] data-[state=active]:text-fg-primary data-[state=active]:shadow-[var(--gn-neu-raised-sm)] md:min-h-9',
      className
    )}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

export const TabsContent = React.forwardRef(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn('mt-4 focus-visible:outline-none', className)}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;
