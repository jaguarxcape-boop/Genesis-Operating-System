import { useCallback, useEffect, useRef, useState } from 'react';

const SCROLLABLE_OVERFLOW_RE = /(auto|scroll|overlay)/i;

/**
 * Determine whether a scroll target represents the browser viewport rather than
 * a nested DOM scroll container.
 */
export function isWindowLike(target) {
  if (!target) return false;
  if (typeof window !== 'undefined' && target === window) return true;
  if (typeof document !== 'undefined') {
    if (
      target === document
      || target === document.scrollingElement
      || target === document.documentElement
      || target === document.body
    ) {
      return true;
    }
  }
  return (
    typeof target.scrollY === 'number'
    && typeof target.innerHeight === 'number'
    && typeof target.parentElement === 'undefined'
  );
}

function getViewportFallback() {
  if (typeof window !== 'undefined') return window;
  if (typeof document !== 'undefined') {
    return document.scrollingElement || document.documentElement || null;
  }
  return null;
}

function resolveStyle(node, getComputedStyleOverride) {
  if (!node) return null;
  if (typeof getComputedStyleOverride === 'function') {
    return getComputedStyleOverride(node);
  }
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    try {
      return window.getComputedStyle(node);
    } catch {
      return node.style || null;
    }
  }
  return node.style || null;
}

function hasScrollableOverflowStyle(node, getComputedStyleOverride) {
  const style = resolveStyle(node, getComputedStyleOverride);
  const overflowY = String(style?.overflowY ?? style?.overflow ?? '');
  return SCROLLABLE_OVERFLOW_RE.test(overflowY);
}

/**
 * Walk ancestors starting at `element` to locate the active vertical scroll
 * container:
 * - Recognizes the Staff Portal's fixed-height `.layout-content` shell even
 *   before its contents overflow.
 * - Matches any ancestor with `overflow-y: auto|scroll|overlay` whose
 *   `scrollHeight` exceeds `clientHeight`.
 * - Falls back cleanly to `window` / `document.scrollingElement` (Learn
 *   Workspace & Public Planner).
 */
export function findScrollContainer(element, { getComputedStyle: getComputedStyleOverride } = {}) {
  const fallback = getViewportFallback();
  if (!element || isWindowLike(element)) {
    return fallback;
  }

  let current = element;
  while (current) {
    if (isWindowLike(current)) {
      return fallback;
    }

    if (current.classList?.contains?.('layout-content')) {
      return current;
    }

    if (hasScrollableOverflowStyle(current, getComputedStyleOverride)) {
      const scrollHeight = Number(current.scrollHeight ?? 0);
      const clientHeight = Number(current.clientHeight ?? 0);
      if (scrollHeight > clientHeight + 1) {
        return current;
      }
    }

    current = current.parentElement || null;
  }

  return fallback;
}

/**
 * Resolve the scroll target for `useSmartAutoScroll`.
 * When `containerRef` points directly to a scrollable element (e.g. a chat panel
 * with `overflow-y: auto` that has not overflowed yet) or `.layout-content`,
 * honor it immediately; otherwise walk ancestors via `findScrollContainer`.
 */
export function resolveScrollTarget(
  containerElement,
  anchorElement,
  { getComputedStyle: getComputedStyleOverride } = {},
) {
  if (containerElement) {
    if (isWindowLike(containerElement)) {
      return getViewportFallback();
    }
    if (
      containerElement.classList?.contains?.('layout-content')
      || hasScrollableOverflowStyle(containerElement, getComputedStyleOverride)
    ) {
      return containerElement;
    }
    return findScrollContainer(containerElement, {
      getComputedStyle: getComputedStyleOverride,
    });
  }
  if (anchorElement) {
    return findScrollContainer(anchorElement, {
      getComputedStyle: getComputedStyleOverride,
    });
  }
  return getViewportFallback();
}

export function getPreferredScrollBehavior() {
  if (
    typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)')?.matches
  ) {
    return 'auto';
  }
  return 'smooth';
}

export function getScrollMetrics(container) {
  if (!container) {
    return {
      scrollTop: 0,
      scrollHeight: 0,
      clientHeight: 0,
      containerTop: 0,
      maxScrollTop: 0,
    };
  }

  if (isWindowLike(container)) {
    const docEl = typeof document !== 'undefined'
      ? (document.scrollingElement || document.documentElement || document.body)
      : null;
    const rawScrollTop = (
      (typeof container.scrollY === 'number' ? container.scrollY : undefined)
      ?? (typeof window !== 'undefined' && typeof window.scrollY === 'number' ? window.scrollY : undefined)
      ?? (typeof docEl?.scrollTop === 'number' ? docEl.scrollTop : 0)
    );
    const rawClientHeight = (
      (typeof container.innerHeight === 'number' ? container.innerHeight : undefined)
      ?? (typeof window !== 'undefined' && typeof window.innerHeight === 'number' ? window.innerHeight : undefined)
      ?? (typeof docEl?.clientHeight === 'number' ? docEl.clientHeight : 0)
    );
    const rawScrollHeight = (
      (typeof docEl?.scrollHeight === 'number' ? docEl.scrollHeight : undefined)
      ?? (typeof container.scrollHeight === 'number' ? container.scrollHeight : rawClientHeight)
    );

    const scrollTop = Math.max(0, Number.isFinite(rawScrollTop) ? rawScrollTop : 0);
    const clientHeight = Math.max(0, Number.isFinite(rawClientHeight) ? rawClientHeight : 0);
    const scrollHeight = Math.max(clientHeight, Number.isFinite(rawScrollHeight) ? rawScrollHeight : 0);

    return {
      scrollTop,
      scrollHeight,
      clientHeight,
      containerTop: 0,
      maxScrollTop: Math.max(0, scrollHeight - clientHeight),
    };
  }

  const scrollTop = Math.max(0, Number(container.scrollTop ?? 0) || 0);
  const clientHeight = Math.max(0, Number(container.clientHeight ?? 0) || 0);
  const scrollHeight = Math.max(clientHeight, Number(container.scrollHeight ?? 0) || 0);
  const rect = typeof container.getBoundingClientRect === 'function'
    ? container.getBoundingClientRect()
    : null;
  const containerTop = Number.isFinite(rect?.top) ? rect.top : 0;

  return {
    scrollTop,
    scrollHeight,
    clientHeight,
    containerTop,
    maxScrollTop: Math.max(0, scrollHeight - clientHeight),
  };
}

/**
 * Compute the target scrollTop ("frontier") that brings `anchorElement` into
 * view while leaving `bottomMargin` px of breathing room above sticky footers
 * or mobile docks. Falls back to `metrics.maxScrollTop` when no visible anchor
 * element is provided.
 */
export function computeFrontierScrollTop(metrics, anchorElement, bottomMargin = 120) {
  const safeMax = Math.max(0, Number(metrics?.maxScrollTop ?? 0) || 0);
  if (!anchorElement || typeof anchorElement.getBoundingClientRect !== 'function') {
    return safeMax;
  }

  const rect = anchorElement.getBoundingClientRect();
  if (!rect || !Number.isFinite(rect.bottom)) {
    return safeMax;
  }

  const isCollapsedHidden = (
    rect.top === 0
    && rect.bottom === 0
    && rect.width === 0
    && rect.height === 0
    && anchorElement.offsetParent === null
  );
  if (isCollapsedHidden) {
    return safeMax;
  }

  const safeMargin = Math.max(0, Number.isFinite(bottomMargin) ? bottomMargin : 0);
  const clientHeight = Math.max(0, Number(metrics?.clientHeight ?? 0) || 0);
  const containerTop = Number.isFinite(metrics?.containerTop) ? metrics.containerTop : 0;
  const scrollTop = Math.max(0, Number(metrics?.scrollTop ?? 0) || 0);

  const anchorBottomInContent = scrollTop + (rect.bottom - containerTop);
  const visibleAllowance = Math.max(0, clientHeight - safeMargin);
  const desiredTop = anchorBottomInContent - visibleAllowance;

  return Math.max(0, Math.min(safeMax, desiredTop));
}

/**
 * Pure scroll state transition evaluator.
 *
 * - NEVER pauses auto-follow when DOM height grows while `scrollTop` stays flat
 *   or increases.
 * - Pauses (`userScrolledUp = true`) ONLY when the user actively scrolls UP
 *   beyond `upThreshold` while away from the frontier/bottom (`distance > relockThreshold`).
 * - Auto-relocks (`userScrolledUp = false`) when the user scrolls back within
 *   `relockThreshold` of the frontier/bottom.
 * - Preserves an invariant `0 <= lastTop - currentTop <= upThreshold` for tiny
 *   upward increments so gradual trackpad upward scrolling accumulates cleanly
 *   without ever falsely tripping on later DOM growth.
 */
export function evaluateScrollTransition({
  currentTop,
  lastTop,
  frontierTop,
  userScrolledUp,
  upThreshold = 6,
  relockThreshold = 56,
  isProgrammatic = false,
}) {
  const safeCurrent = Math.max(0, Number.isFinite(currentTop) ? currentTop : 0);
  const safeLast = Math.max(0, Number.isFinite(lastTop) ? lastTop : safeCurrent);
  const safeFrontier = Math.max(0, Number.isFinite(frontierTop) ? frontierTop : 0);
  const safeUp = Math.max(0, Number.isFinite(upThreshold) ? upThreshold : 6);
  const safeRelock = Math.max(0, Number.isFinite(relockThreshold) ? relockThreshold : 56);
  const distanceFromFrontier = Math.max(0, safeFrontier - safeCurrent);

  if (isProgrammatic) {
    return {
      userScrolledUp: Boolean(userScrolledUp),
      lastTop: safeCurrent,
      distanceFromFrontier,
    };
  }

  if (distanceFromFrontier <= safeRelock) {
    const nextLastTop = (
      safeCurrent >= safeLast || (safeLast - safeCurrent) > safeUp
        ? safeCurrent
        : safeLast
    );
    return {
      userScrolledUp: false,
      lastTop: nextLastTop,
      distanceFromFrontier,
    };
  }

  if (safeCurrent < safeLast - safeUp) {
    return {
      userScrolledUp: true,
      lastTop: safeCurrent,
      distanceFromFrontier,
    };
  }

  return {
    userScrolledUp: Boolean(userScrolledUp),
    lastTop: safeCurrent >= safeLast ? safeCurrent : safeLast,
    distanceFromFrontier,
  };
}

export function scrollContainerTo(container, top, { behavior = getPreferredScrollBehavior() } = {}) {
  if (!container) return;
  const clampedTop = Math.max(0, Number.isFinite(top) ? top : 0);

  if (isWindowLike(container)) {
    if (typeof container.scrollTo === 'function') {
      container.scrollTo({ top: clampedTop, behavior });
      return;
    }
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: clampedTop, behavior });
      return;
    }
    if (typeof document !== 'undefined' && document.scrollingElement) {
      document.scrollingElement.scrollTop = clampedTop;
    }
    return;
  }

  if (typeof container.scrollTo === 'function') {
    container.scrollTo({ top: clampedTop, behavior });
  } else {
    container.scrollTop = clampedTop;
  }
}

function getEventTarget(container) {
  if (!container) return null;
  if (isWindowLike(container)) {
    return typeof window !== 'undefined' ? window : null;
  }
  return typeof container.addEventListener === 'function' ? container : null;
}

/**
 * Smart auto-scroll hook for live AI streaming views (Study Notes, Follow-Up Chat,
 * Lesson Planner, and Assessment Question Generator).
 *
 * Works identically in both Staff Portal (`.layout-content` scroll container) and
 * Learn Workspace / Public Planner (`window` scrolling).
 */
export function useSmartAutoScroll({
  enabled = false,
  anchorRef,
  containerRef,
  deps = [],
  bottomMargin = 120,
  upThreshold = 6,
  relockThreshold = 56,
} = {}) {
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const [prevEnabled, setPrevEnabled] = useState(enabled);

  if (prevEnabled !== enabled) {
    setPrevEnabled(enabled);
    if (userScrolledUp) {
      setUserScrolledUp(false);
    }
  }

  const userScrolledUpRef = useRef(false);
  const lastTopRef = useRef(0);
  const rafIdRef = useRef(null);
  const prevDepsRef = useRef(null);
  const attachedContainerRef = useRef(null);
  const attachedEventTargetRef = useRef(null);
  const programmaticGuardUntilRef = useRef(0);
  const optionsRef = useRef({
    enabled,
    anchorRef,
    containerRef,
    bottomMargin,
    upThreshold,
    relockThreshold,
  });

  const cancelPendingFrame = useCallback(() => {
    if (rafIdRef.current !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafIdRef.current);
    }
    rafIdRef.current = null;
  }, []);

  const handleScroll = useCallback(() => {
    const opts = optionsRef.current;
    if (!opts.enabled) return;

    const container = attachedContainerRef.current;
    if (!container) return;

    const metrics = getScrollMetrics(container);
    const frontierTop = computeFrontierScrollTop(
      metrics,
      opts.anchorRef?.current,
      opts.bottomMargin,
    );
    const isProgrammatic = Date.now() < programmaticGuardUntilRef.current;

    const next = evaluateScrollTransition({
      currentTop: metrics.scrollTop,
      lastTop: lastTopRef.current,
      frontierTop,
      userScrolledUp: userScrolledUpRef.current,
      upThreshold: opts.upThreshold,
      relockThreshold: opts.relockThreshold,
      isProgrammatic,
    });

    lastTopRef.current = next.lastTop;

    if (next.userScrolledUp !== userScrolledUpRef.current) {
      userScrolledUpRef.current = next.userScrolledUp;
      setUserScrolledUp(next.userScrolledUp);
      if (next.userScrolledUp) {
        cancelPendingFrame();
      }
    }
  }, [cancelPendingFrame]);

  const detachScrollListener = useCallback(() => {
    const target = attachedEventTargetRef.current;
    if (target && typeof target.removeEventListener === 'function') {
      target.removeEventListener('scroll', handleScroll);
    }
    attachedEventTargetRef.current = null;
    attachedContainerRef.current = null;
  }, [handleScroll]);

  const syncScrollListener = useCallback(() => {
    const opts = optionsRef.current;
    const resolved = resolveScrollTarget(
      opts.containerRef?.current,
      opts.anchorRef?.current,
    );
    if (resolved === attachedContainerRef.current) {
      return resolved;
    }

    detachScrollListener();
    if (!resolved) return null;

    attachedContainerRef.current = resolved;
    lastTopRef.current = getScrollMetrics(resolved).scrollTop;

    const eventTarget = getEventTarget(resolved);
    if (eventTarget && typeof eventTarget.addEventListener === 'function') {
      eventTarget.addEventListener('scroll', handleScroll, { passive: true });
      attachedEventTargetRef.current = eventTarget;
    }
    return resolved;
  }, [detachScrollListener, handleScroll]);

  const scheduleFollowScroll = useCallback(() => {
    if (rafIdRef.current !== null) return;
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      return;
    }

    rafIdRef.current = window.requestAnimationFrame(() => {
      rafIdRef.current = null;
      const opts = optionsRef.current;
      if (!opts.enabled || userScrolledUpRef.current) return;

      const container = syncScrollListener();
      if (!container) return;

      const metrics = getScrollMetrics(container);
      const frontierTop = computeFrontierScrollTop(
        metrics,
        opts.anchorRef?.current,
        opts.bottomMargin,
      );

      if (frontierTop > metrics.scrollTop + 1) {
        scrollContainerTo(container, frontierTop, {
          behavior: getPreferredScrollBehavior(),
        });
      }
    });
  }, [syncScrollListener]);

  const jumpToLatest = useCallback((scrollOptions = {}) => {
    cancelPendingFrame();
    userScrolledUpRef.current = false;
    setUserScrolledUp(false);

    const opts = optionsRef.current;
    const container = opts.enabled
      ? syncScrollListener()
      : resolveScrollTarget(opts.containerRef?.current, opts.anchorRef?.current);
    if (!container) return;

    const metrics = getScrollMetrics(container);
    const frontierTop = computeFrontierScrollTop(
      metrics,
      opts.anchorRef?.current,
      opts.bottomMargin,
    );

    if (frontierTop < metrics.scrollTop - 1) {
      programmaticGuardUntilRef.current = Date.now() + 450;
    }
    // Seed lastTop at the starting position (not frontierTop) so intermediate
    // frames of a smooth downward scroll monotonically increase `currentTop >= lastTop`
    // and never trip upward-scroll detection.
    lastTopRef.current = metrics.scrollTop;

    scrollContainerTo(container, frontierTop, {
      behavior: scrollOptions.behavior ?? getPreferredScrollBehavior(),
    });
  }, [cancelPendingFrame, syncScrollListener]);

  const resetFollow = useCallback(({ scroll = false } = {}) => {
    cancelPendingFrame();
    userScrolledUpRef.current = false;
    setUserScrolledUp(false);

    const opts = optionsRef.current;
    const container = opts.enabled
      ? syncScrollListener()
      : resolveScrollTarget(opts.containerRef?.current, opts.anchorRef?.current);
    if (container) {
      lastTopRef.current = getScrollMetrics(container).scrollTop;
    }

    if (scroll && opts.enabled) {
      scheduleFollowScroll();
    }
  }, [cancelPendingFrame, scheduleFollowScroll, syncScrollListener]);

  // Keep options ref synchronized and coalesce streaming dependency updates.
  useEffect(() => {
    optionsRef.current = {
      enabled,
      anchorRef,
      containerRef,
      bottomMargin,
      upThreshold,
      relockThreshold,
    };

    if (!enabled) {
      prevDepsRef.current = null;
      return;
    }

    syncScrollListener();

    const currentDeps = Array.isArray(deps) ? deps : [];
    const prevDeps = prevDepsRef.current;
    const hasChanged = (
      prevDeps === null
      || prevDeps.length !== currentDeps.length
      || currentDeps.some((value, idx) => !Object.is(value, prevDeps[idx]))
    );
    prevDepsRef.current = [...currentDeps];

    if (hasChanged && !userScrolledUpRef.current) {
      scheduleFollowScroll();
    }
  });

  // Manage scroll listener attachment and cleanup on enable/disable/unmount.
  useEffect(() => {
    if (!enabled) {
      userScrolledUpRef.current = false;
      cancelPendingFrame();
      detachScrollListener();
      return undefined;
    }

    userScrolledUpRef.current = false;
    syncScrollListener();

    return () => {
      cancelPendingFrame();
      detachScrollListener();
    };
  }, [enabled, cancelPendingFrame, detachScrollListener, syncScrollListener]);

  const isFollowing = Boolean(enabled) && !userScrolledUp;
  const showJumpButton = Boolean(enabled) && userScrolledUp;

  return {
    isFollowing,
    showJumpButton,
    jumpToLatest,
    resetFollow,
  };
}

export default useSmartAutoScroll;
