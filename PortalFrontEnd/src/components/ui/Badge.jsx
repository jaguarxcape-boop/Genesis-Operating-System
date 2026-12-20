import React from 'react';
import { cn } from '../../lib/utils';
import { badgeVariants } from './variants';

export function Badge({ className, variant, ...props }) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export default Badge;
