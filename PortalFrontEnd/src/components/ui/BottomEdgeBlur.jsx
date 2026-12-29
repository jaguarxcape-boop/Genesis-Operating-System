import React, { useEffect, useRef, useState } from 'react';

function findScrollContainer(node) {
  let el = node?.parentElement || null;
  while (el && el !== document.body && el !== document.documentElement) {
    const { overflowY } = window.getComputedStyle(el);
    if ((overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') && el.scrollHeight > el.clientHeight + 2) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

/**
 * Progressive bottom-edge scroll blur (WhatsApp / TikTok / iOS style).
 * Renders three stepped masked backdrop-filter bands plus a soft canvas-tinted
 * atmospheric veil underneath floating bottom navigation docks so scrolling
 * content softens and dissolves smoothly down to the bottom edge of the screen.
 *
 * Automatically hides when:
 *  - the user reaches the very bottom of the scroll container (so footers stay crisp), or
 *  - an optional `anchorRef` (e.g. a desktop `position: sticky` dock) is not currently
 *    pinned near the bottom edge of the viewport.
 */
export default function BottomEdgeBlur({ className = '', anchorRef = null, bottomThreshold = 8 }) {
  const selfRef = useRef(null);
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    let rafId = 0;

    const evaluate = () => {
      rafId = 0;
      const scrollEl = findScrollContainer(anchorRef?.current || selfRef.current);

      let remainingBottom;
      let viewportBottom;
      if (scrollEl) {
        remainingBottom = scrollEl.scrollHeight - (scrollEl.scrollTop + scrollEl.clientHeight);
        viewportBottom = scrollEl.getBoundingClientRect().bottom;
      } else {
        const doc = document.documentElement;
        const scrollTop = window.scrollY || doc.scrollTop || 0;
        const viewHeight = window.innerHeight || doc.clientHeight || 0;
        remainingBottom = doc.scrollHeight - (scrollTop + viewHeight);
        viewportBottom = viewHeight;
      }

      const hasScrollBelow = remainingBottom > bottomThreshold;
      let anchorPinnedNearBottom = true;

      if (anchorRef?.current) {
        const rect = anchorRef.current.getBoundingClientRect();
        if (rect.height === 0) {
          anchorPinnedNearBottom = false;
        } else {
          const distFromBottom = viewportBottom - rect.bottom;
          anchorPinnedNearBottom = rect.top < viewportBottom && distFromBottom >= -8 && distFromBottom <= 40;
        }
      }

      setIsVisible(hasScrollBelow && anchorPinnedNearBottom);
    };

    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(evaluate);
      }
    };

    evaluate();

    const scrollEl = findScrollContainer(anchorRef?.current || selfRef.current);
    const scrollTarget = scrollEl || window;
    scrollTarget.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });

    let resizeObserver = null;
    if (typeof window.ResizeObserver === 'function') {
      resizeObserver = new window.ResizeObserver(schedule);
      resizeObserver.observe(scrollEl || document.documentElement);
      if (anchorRef?.current) {
        resizeObserver.observe(anchorRef.current);
      }
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      scrollTarget.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      resizeObserver?.disconnect();
    };
  }, [anchorRef, bottomThreshold]);

  return (
    <div
      ref={selfRef}
      className={`gn-bottom-edge-blur${isVisible ? ' is-visible' : ' is-hidden'}${className ? ` ${className}` : ''}`}
      aria-hidden="true"
    >
      <div className="gn-bottom-edge-blur__band gn-bottom-edge-blur__band--1" />
      <div className="gn-bottom-edge-blur__band gn-bottom-edge-blur__band--2" />
      <div className="gn-bottom-edge-blur__band gn-bottom-edge-blur__band--3" />
      <div className="gn-bottom-edge-blur__veil" />
    </div>
  );
}
