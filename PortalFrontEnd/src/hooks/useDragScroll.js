import { useEffect, useRef, useState } from 'react';

/**
 * useDragScroll
 * Enables drag-to-scroll (grab & drag) on a scrollable container so that
 * dragging the content behaves like moving a scrollbar. Supports horizontal
 * and/or vertical scrolling.
 *
 * @param {Object}  [options]
 * @param {boolean} [options.horizontal=true]  - Allow horizontal drag scrolling
 * @param {boolean} [options.vertical=false]   - Allow vertical drag scrolling
 * @param {number}  [options.clickThreshold=5] - Pixels of movement before a drag
 *        is considered a real drag (used to suppress accidental clicks).
 *
 * @returns {[React.RefObject, boolean, boolean]}
 *   1. ref        - Attach to the scroll container element
 *   2. isDragging - true while the user is actively dragging
 *   3. hadDrag    - true for one tick after a drag finishes (handy for
 *                   suppressing click handlers fired right after a drag)
 */
export function useDragScroll({
  horizontal = true,
  vertical = false,
  clickThreshold = 5,
} = {}) {
  const ref = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hadDrag, setHadDrag] = useState(false);

  // Mutable drag state kept in a ref so listeners never read stale closures.
  const dragState = useRef({
    isDown: false,
    startX: 0,
    startY: 0,
    scrollLeft: 0,
    scrollTop: 0,
    moved: false,
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const isInteractive = (target) =>
      target?.closest?.('button, a, input, select, textarea, label, [role="button"]');

    const canScrollX = () => horizontal && el.scrollWidth > el.clientWidth;
    const canScrollY = () => vertical && el.scrollHeight > el.clientHeight;

    const onPointerDown = (e) => {
      // Only primary button (left-click / touch).
      if (e.button !== undefined && e.button !== 0) return;
      // Don't hijack clicks meant for interactive controls (buttons, inputs...).
      if (isInteractive(e.target)) return;

      if (!canScrollX() && !canScrollY()) return;

      dragState.current = {
        isDown: true,
        startX: e.clientX,
        startY: e.clientY,
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
        moved: false,
      };

      setIsDragging(true);
      el.style.cursor = 'grabbing';
      el.style.userSelect = 'none';
      el.style.webkitUserSelect = 'none';
      document.body.style.userSelect = 'none';
      e.preventDefault();

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    };

    const onPointerMove = (e) => {
      if (!dragState.current.isDown) return;

      const dx = e.clientX - dragState.current.startX;
      const dy = e.clientY - dragState.current.startY;

      if (!dragState.current.moved && Math.hypot(dx, dy) > clickThreshold) {
        dragState.current.moved = true;
      }

      if (dragState.current.moved) {
        if (canScrollX()) el.scrollLeft = dragState.current.scrollLeft - dx;
        if (canScrollY()) el.scrollTop = dragState.current.scrollTop - dy;

        // Container can scroll: swallow the gesture so the page doesn't scroll
        // or select text while dragging the table.
        if (canScrollX() || canScrollY()) {
          e.preventDefault();
        }
      }
    };

    const onPointerUp = () => {
      if (!dragState.current.isDown) return;

      const didMove = dragState.current.moved;
      dragState.current.isDown = false;

      el.style.cursor = 'grab';
      el.style.userSelect = '';
      el.style.webkitUserSelect = '';
      document.body.style.userSelect = '';
      setIsDragging(false);

      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);

      // If a real drag happened, suppress the click that may fire right after
      // release so buttons (e.g. "View Ledger") aren't triggered accidentally.
      if (didMove) {
        setHadDrag(true);
        setTimeout(() => setHadDrag(false), 0);

        const onClickCapture = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          el.removeEventListener('click', onClickCapture, true);
        };
        el.addEventListener('click', onClickCapture, true);
        // Safety net: remove the capture listener if no click follows the drag.
        setTimeout(() => el.removeEventListener('click', onClickCapture, true), 500);
      }
    };

    el.addEventListener('pointerdown', onPointerDown);
    el.style.cursor = 'grab';

    return () => {
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      el.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [horizontal, vertical, clickThreshold]);

  return [ref, isDragging, hadDrag];
}

export default useDragScroll;

