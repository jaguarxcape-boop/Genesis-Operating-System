import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { bottomSheet, fadeIn, modalPanel } from '../../motion/presets';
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
  presentation = 'sheet',
}) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef(null);
  const previousActiveRef = useRef(null);
  const prefersReducedMotion = useReducedMotion();
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const media = window.matchMedia('(min-width: 640px)');
    const update = () => setIsDesktop(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    previousActiveRef.current = document.activeElement;
    const focusFrame = window.requestAnimationFrame(() => {
      panelRef.current?.focus();
    });
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key !== 'Tab' || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => !element.hasAttribute('hidden'));
      if (!focusable.length) {
        e.preventDefault();
        panelRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener('keydown', handleKeyDown);
      previousActiveRef.current?.focus?.();
    };
  }, [isOpen, onClose]);

  if (typeof document === 'undefined') return null;
  const responsiveMode = presentation === 'responsive'
    ? (isDesktop ? 'modal' : 'sheet')
    : presentation;
  const isModal = responsiveMode === 'modal';
  const surfaceVariants = isModal ? modalPanel : bottomSheet;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className={cn(
          'fixed inset-0 z-50 flex justify-center',
          isModal ? 'items-center p-4' : 'items-end sm:items-center sm:p-4'
        )}>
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
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-describedby={description ? descriptionId : undefined}
            aria-label={!title ? 'Dialog' : undefined}
            tabIndex={-1}
            variants={prefersReducedMotion ? undefined : surfaceVariants}
            initial={prefersReducedMotion ? { opacity: 0 } : 'initial'}
            animate={prefersReducedMotion ? { opacity: 1, transition: { duration: 0.1 } } : 'animate'}
            exit={prefersReducedMotion ? { opacity: 0, transition: { duration: 0.1 } } : 'exit'}
            drag={!isModal && !prefersReducedMotion ? 'y' : false}
            dragConstraints={!isModal ? { top: 0 } : undefined}
            dragElastic={!isModal ? { top: 0.06, bottom: 0.45 } : undefined}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100 || info.velocity.y > 500) {
                onClose?.();
              }
            }}
            className={cn(
              'relative z-10 flex max-h-[90dvh] w-full flex-col border border-border-subtle bg-surface text-fg-primary shadow-overlay',
              isModal
                ? 'max-w-xl rounded-[var(--radius-xl)]'
                : 'rounded-t-[var(--radius-xl)] sm:max-w-lg sm:rounded-[var(--radius-xl)]',
              className
            )}
          >
            <div className="flex cursor-grab touch-none justify-center pt-3 pb-1 active:cursor-grabbing sm:hidden">
              <span className="h-1.5 w-10 rounded-full bg-border-strong" aria-hidden="true" />
            </div>

            {(title || onClose) && (
              <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
                <div className="min-w-0">
                  {title && <h2 id={titleId} className="font-display text-base font-semibold text-fg-primary">{title}</h2>}
                  {description && <p id={descriptionId} className="mt-0.5 text-sm text-fg-muted">{description}</p>}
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
