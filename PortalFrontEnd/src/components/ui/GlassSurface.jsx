import React from 'react';
import { cn } from '../../lib/utils';

const VARIANT_CLASSES = {
  chrome: 'gn-glass-chrome',
  panel: 'gn-glass-panel',
  card: 'gn-glass-card',
  overlay: 'gn-glass-overlay',
  dock: 'gn-glass-dock',
};

export const GlassSurface = React.forwardRef(
  ({ as: Component = 'div', variant = 'panel', interactive = false, className, ...props }, ref) => (
    <Component
      ref={ref}
      className={cn(
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.panel,
        interactive && variant === 'card' && 'gn-glass-card--interactive',
        className
      )}
      {...props}
    />
  )
);
GlassSurface.displayName = 'GlassSurface';

export default GlassSurface;
