import React from 'react';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { cn } from '../../lib/utils';
import { playSound } from '../../utils/soundEngine';

export const Switch = React.forwardRef(
  ({ className, onCheckedChange, sound = 'toggle', ...props }, ref) => (
    <SwitchPrimitive.Root
      ref={ref}
      onCheckedChange={(checked) => {
        if (sound) playSound(sound);
        onCheckedChange?.(checked);
      }}
      className={cn(
        'peer inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-[var(--gn-glass-border)] bg-[var(--gn-surface-recessed)] shadow-[var(--gn-neu-recessed-sm)] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-[var(--gn-accent-border)] data-[state=checked]:bg-[image:var(--gn-accent-gradient)] data-[state=checked]:shadow-[inset_0_2px_6px_rgba(2,7,16,0.28),0_0_12px_var(--gn-accent-soft)]',
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className="pointer-events-none block h-5 w-5 translate-x-0.5 rounded-full bg-[var(--gn-surface-raised)] shadow-[var(--gn-neu-raised-sm)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] data-[state=checked]:translate-x-[23px] data-[state=checked]:bg-white"
      />
    </SwitchPrimitive.Root>
  )
);
Switch.displayName = SwitchPrimitive.Root.displayName;

export default Switch;
