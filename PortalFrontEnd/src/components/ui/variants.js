import { cva } from 'class-variance-authority';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-md)] font-medium transition-all duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50 active:scale-[0.97] cursor-pointer select-none',
  {
    variants: {
      variant: {
        primary:
          'bg-accent text-fg-inverse shadow-sm hover:bg-accent-hover',
        secondary:
          'bg-surface-raised text-fg-primary border border-border-subtle hover:border-border-strong hover:bg-surface',
        outline:
          'border border-border-strong bg-transparent text-fg-primary hover:bg-surface-raised',
        ghost:
          'bg-transparent text-fg-secondary hover:bg-surface-raised hover:text-fg-primary',
        danger:
          'bg-danger text-white hover:opacity-90',
        soft:
          'bg-accent-soft text-accent border border-[var(--accent-primary-border)] hover:bg-accent/20',
      },
      size: {
        sm: 'min-h-10 px-3 text-xs md:min-h-8',
        md: 'min-h-11 px-4 text-sm md:min-h-10',
        lg: 'min-h-12 px-6 text-base',
        icon: 'h-11 w-11 p-0 md:h-9 md:w-9',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-wide transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-surface-raised text-fg-secondary border border-border-subtle',
        accent: 'bg-accent-soft text-accent border border-[var(--accent-primary-border)]',
        success: 'bg-success-soft text-success border border-success/25',
        warning: 'bg-warning-soft text-warning border border-warning/25',
        danger: 'bg-danger-soft text-danger border border-danger/25',
        gold: 'bg-gold-soft text-gold border border-gold/25',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);
