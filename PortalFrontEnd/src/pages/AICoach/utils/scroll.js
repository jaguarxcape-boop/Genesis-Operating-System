function getScrollBehavior() {
  if (typeof window === 'undefined') return 'auto';
  return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    ? 'auto'
    : 'smooth';
}

export function scrollToElement(element, options = {}) {
  if (!element?.scrollIntoView) return;
  element.scrollIntoView({
    behavior: getScrollBehavior(),
    block: options.block || 'start',
    inline: 'nearest',
  });
}

export function scrollContainerToTop(element) {
  if (!element?.scrollTo) return;
  element.scrollTo({ top: 0, behavior: getScrollBehavior() });
}
