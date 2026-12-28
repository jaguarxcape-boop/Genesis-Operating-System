import React from 'react';
import { cn } from '../../lib/utils';

const STATE_CLASSES = {
  raised: 'gn-neu-raised',
  recessed: 'gn-neu-recessed',
  flat: 'gn-neu-flat',
};

export const NeuSurface = React.forwardRef(
  ({ as: Component = 'div', state = 'raised', interactive = false, className, ...props }, ref) => (
    <Component
      ref={ref}
      className={cn(
        STATE_CLASSES[state] || STATE_CLASSES.raised,
        interactive && state === 'raised' && 'gn-neu-raised--interactive',
        className
      )}
      {...props}
    />
  )
);
NeuSurface.displayName = 'NeuSurface';

export default NeuSurface;
