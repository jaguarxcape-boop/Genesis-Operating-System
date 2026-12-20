import React from 'react';
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import { cn } from '../../lib/utils';
import { playSound } from '../../utils/soundEngine';

export const DropdownMenu = (props) => <DropdownMenuPrimitive.Root {...props} />;
export const DropdownMenuTrigger = (props) => <DropdownMenuPrimitive.Trigger {...props} />;
export const DropdownMenuGroup = (props) => <DropdownMenuPrimitive.Group {...props} />;
export const DropdownMenuSeparator = React.forwardRef(({ className, ...props }, ref) => (
  <DropdownMenuPrimitive.Separator
    ref={ref}
    className={cn('my-1 h-px bg-border-subtle', className)}
    {...props}
  />
));
DropdownMenuSeparator.displayName = DropdownMenuPrimitive.Separator.displayName;

export const DropdownMenuLabel = React.forwardRef(({ className, ...props }, ref) => (
  <DropdownMenuPrimitive.Label
    ref={ref}
    className={cn('px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-fg-muted', className)}
    {...props}
  />
));
DropdownMenuLabel.displayName = DropdownMenuPrimitive.Label.displayName;

export const DropdownMenuContent = React.forwardRef(
  ({ className, sideOffset = 6, ...props }, ref) => (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        ref={ref}
        sideOffset={sideOffset}
        className={cn(
          'z-50 min-w-[11rem] overflow-hidden rounded-[var(--radius-lg)] border border-border-subtle bg-surface-raised p-1.5 text-fg-primary shadow-overlay',
          className
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  )
);
DropdownMenuContent.displayName = DropdownMenuPrimitive.Content.displayName;

export const DropdownMenuItem = React.forwardRef(
  ({ className, onSelect, sound = 'click', destructive = false, ...props }, ref) => (
    <DropdownMenuPrimitive.Item
      ref={ref}
      onSelect={(e) => {
        if (sound) playSound(sound);
        onSelect?.(e);
      }}
      className={cn(
        'relative flex min-h-10 cursor-pointer select-none items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-sm text-fg-secondary outline-none transition-colors focus:bg-accent-soft focus:text-fg-primary data-[disabled]:pointer-events-none data-[disabled]:opacity-50 md:min-h-9',
        destructive && 'text-danger focus:bg-danger-soft focus:text-danger',
        className
      )}
      {...props}
    />
  )
);
DropdownMenuItem.displayName = DropdownMenuPrimitive.Item.displayName;
