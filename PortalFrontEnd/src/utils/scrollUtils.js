export function getScrollBehavior() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'auto' : 'smooth';
}

export function focusWithScroll(targetElement, { block = 'nearest' } = {}) {
  if (!targetElement) return;
  targetElement.focus({ preventScroll: true });
  targetElement.scrollIntoView({ behavior: getScrollBehavior(), block, inline: 'nearest' });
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