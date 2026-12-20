import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { bottomSheet, fadeIn } from '../../motion/presets';
import { cn } from '../../lib/utils';

/**
 * Motion-powered, swipe-to-dismiss accessible BottomSheet primitive.
 * Preserves inner vertical scrolling while allowing downward swipe from the handle/header.
 */
export function BottomSheet({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  className,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <motion.div
            variants={fadeIn}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={onClose}
            className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-sm"
            aria-hidden="true"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : 'Dialog'}
            variants={bottomSheet}
            initial="initial"
            animate="animate"
            exit="exit"
            drag="y"
            dragConstraints={{ top: 0 }}
            dragElastic={{ top: 0.06, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100 || info.velocity.y > 500) {
                onClose?.();
              }
            }}
            className={cn(
              'relative z-10 flex max-h-[90dvh] w-full flex-col rounded-t-[var(--radius-xl)] border border-border-subtle bg-surface text-fg-primary shadow-overlay sm:max-w-lg sm:rounded-[var(--radius-xl)]',
              className
            )}
          >
            <div className="flex cursor-grab touch-none justify-center pt-3 pb-1 active:cursor-grabbing sm:hidden">
              <span className="h-1.5 w-10 rounded-full bg-border-strong" aria-hidden="true" />
            </div>

            {(title || onClose) && (
              <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
                <div className="min-w-0">
                  {title && <h2 className="font-display text-base font-semibold text-fg-primary">{title}</h2>}
                  {description && <p className="mt-0.5 text-sm text-fg-muted">{description}</p>}
                </div>
                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-raised hover:text-fg-primary"
                  >
                    <X className="h-5 w-5" strokeWidth={1.75} />
                  </button>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {children}
            </div>

            {footer && (
              <div className="border-t border-border-subtle px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export default BottomSheet;
