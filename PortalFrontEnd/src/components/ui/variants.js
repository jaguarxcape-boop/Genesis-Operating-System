import { cva } from 'class-variance-authority';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--gn-radius-sm)] font-semibold transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-55 disabled:!shadow-none active:scale-[0.97] active:shadow-[var(--gn-neu-pressed)] cursor-pointer select-none',
  {
    variants: {
      variant: {
        primary:
          'border border-white/20 bg-[image:var(--gn-accent-gradient)] text-[var(--gn-text-inverse)] shadow-[var(--gn-accent-glow),inset_0_1px_0_rgba(255,255,255,0.34)] hover:brightness-105 hover:shadow-[0_10px_24px_-4px_rgba(56,189,248,0.46),inset_0_1px_0_rgba(255,255,255,0.42)] active:brightness-95 active:shadow-[inset_0_2px_6px_rgba(2,7,16,0.35)]',
        secondary:
          'border border-[var(--gn-glass-border)] bg-[var(--gn-surface-raised)] text-[var(--gn-text-primary)] shadow-[var(--gn-neu-raised-sm)] hover:border-[var(--gn-glass-border-strong)] hover:shadow-[var(--gn-neu-raised)] hover:-translate-y-px',
        outline:
          'border border-[var(--gn-glass-border-strong)] bg-transparent text-[var(--gn-text-primary)] hover:bg-[var(--gn-surface-raised)] hover:shadow-[var(--gn-neu-raised-sm)]',
        ghost:
          'bg-transparent text-[var(--gn-text-secondary)] hover:bg-[var(--gn-surface-raised)] hover:text-[var(--gn-text-primary)] hover:shadow-[var(--gn-neu-raised-sm)]',
        danger:
          'border border-red-400/25 bg-[linear-gradient(145deg,#ef4444,#b91c1c)] text-white shadow-[0_6px_18px_-4px_rgba(220,38,38,0.42),inset_0_1px_0_rgba(255,255,255,0.28)] hover:brightness-105 active:brightness-95 active:shadow-[inset_0_2px_6px_rgba(0,0,0,0.35)]',
        soft:
          'border border-[var(--gn-accent-border)] bg-[var(--gn-accent-soft)] text-[var(--gn-accent)] shadow-[var(--gn-neu-recessed-sm)] hover:bg-[color-mix(in_srgb,var(--gn-accent)_20%,transparent)]',
      },
      size: {
        sm: 'min-h-11 px-3.5 text-xs',
        md: 'min-h-11 px-4 text-sm',
        lg: 'min-h-12 px-6 text-base',
        icon: 'h-11 w-11 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-wide transition-colors shadow-[var(--gn-neu-recessed-sm)]',
  {
    variants: {
      variant: {
        default: 'bg-[var(--gn-surface-recessed)] text-[var(--gn-text-secondary)] border border-[var(--gn-glass-border)]',
        accent: 'bg-[var(--gn-accent-soft)] text-[var(--gn-accent)] border border-[var(--gn-accent-border)]',
        success: 'bg-[var(--gn-success-soft)] text-[var(--gn-success)] border border-[color-mix(in_srgb,var(--gn-success)_32%,transparent)]',
        warning: 'bg-[var(--gn-warning-soft)] text-[var(--gn-warning)] border border-[color-mix(in_srgb,var(--gn-warning)_32%,transparent)]',
        danger: 'bg-[var(--gn-danger-soft)] text-[var(--gn-danger)] border border-[color-mix(in_srgb,var(--gn-danger)_32%,transparent)]',
        gold: 'bg-gold-soft text-gold border border-gold/25',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);
