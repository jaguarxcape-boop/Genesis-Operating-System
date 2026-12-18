export function getScrollBehavior() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'auto' : 'smooth';
}

export function focusWithScroll(targetElement, { block = 'nearest' } = {}) {
  if (!targetElement) return;
  targetElement.focus({ preventScroll: true });
  targetElement.scrollIntoView({ behavior: getScrollBehavior(), block, inline: 'nearest' });
}

export function scrollComponentIntoView(scrollElement, {
  focusElement = null,
  topOffset = 16,
  bottomMargin = 16,
} = {}) {
  const targetFocus = focusElement || scrollElement;
  targetFocus?.focus?.({ preventScroll: true });
  if (!scrollElement || typeof window === 'undefined') return;

  const behavior = getScrollBehavior();
  const rect = scrollElement.getBoundingClientRect?.();
  const viewportHeight = window.innerHeight || globalThis.document?.documentElement?.clientHeight || 0;

  if (rect && viewportHeight > 0) {
    const fitsAtCurrentScroll = rect.top >= topOffset && rect.bottom <= viewportHeight - bottomMargin;
    const alreadyTopAlignedOverflow = rect.top >= topOffset
      && rect.top <= topOffset + 24
      && rect.bottom > viewportHeight - bottomMargin;
    if (fitsAtCurrentScroll || alreadyTopAlignedOverflow) return;

    if (typeof window.scrollTo === 'function') {
      const currentY = window.scrollY ?? window.pageYOffset ?? globalThis.document?.documentElement?.scrollTop ?? 0;
      window.scrollTo({
        top: Math.max(0, currentY + rect.top - topOffset),
        behavior,
      });
      return;
    }
  }

  scrollElement.scrollIntoView?.({ behavior, block: 'start', inline: 'nearest' });
}

export function smartScrollTo(targetElement, {
  offset = 88, // Default top navbar + breadcrumbs clearance
  align = 'start', // 'start' | 'center'
  behavior = 'smooth',
  focusTarget = true,
} = {}) {
  if (!targetElement) return;

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const scrollBehavior = reduceMotion ? 'auto' : behavior;

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      const rect = targetElement.getBoundingClientRect();
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop;

      let targetY = scrollTop + rect.top - offset;
      if (align === 'center') {
        targetY = scrollTop + rect.top - (window.innerHeight / 2) + (rect.height / 2);
      }

      window.scrollTo({
        top: Math.max(0, targetY),
        behavior: scrollBehavior,
      });

      if (focusTarget && targetElement.tabIndex >= -1) {
        targetElement.focus({ preventScroll: true });
      }
    });
  });
}