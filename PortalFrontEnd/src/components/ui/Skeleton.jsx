import React from 'react';
import { cn } from '../../lib/utils';

export function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn('gn-neu-skeleton', className)}
      {...props}
    />
  );
}

export default Skeleton;
