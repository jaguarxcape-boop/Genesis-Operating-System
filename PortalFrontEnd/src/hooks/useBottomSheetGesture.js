import { useRef, useCallback } from 'react';

/**
 * useBottomSheetGesture
 * 
 * Apple HIG Fluid Bottom Sheet gesture controller:
 * Direct 1:1 pointer tracking on drag zone, velocity-aware release,
 * and interruptible spring physics for mobile dismissals.
 *
 * @param {Object} options
 * @param {Function} options.onDismiss - Called when sheet is swiped away
 * @param {number} [options.threshold=110] - Distance in px to trigger dismiss
 * @param {boolean} [options.enabled=true] - Only active on mobile viewports
 */
export default function useBottomSheetGesture({ onDismiss, threshold = 110, enabled = true }) {
  const sheetRef = useRef(null);
  const startYRef = useRef(0);
  const currentYRef = useRef(0);
  const lastTimeRef = useRef(0);
  const velocityYRef = useRef(0);
  const isDraggingRef = useRef(false);

  const handlePointerDown = useCallback((e) => {
    if (!enabled || !sheetRef.current) return;
    // Only initiate drag if touch/pointer started on a drag handle or sheet header
    if (!e.target.closest('.bottom-sheet-drag-zone, .objective-modal-header, .sheet-drag-handle')) {
      return;
    }

    isDraggingRef.current = true;
    startYRef.current = e.clientY;
    currentYRef.current = 0;
    lastTimeRef.current = performance.now();
    velocityYRef.current = 0;

    sheetRef.current.style.transition = 'none';
    if (e.pointerId && typeof sheetRef.current.setPointerCapture === 'function') {
      try {
        sheetRef.current.setPointerCapture(e.pointerId);
      } catch {
        // Ignore fallback
      }
    }
  }, [enabled]);

  const handlePointerMove = useCallback((e) => {
    if (!isDraggingRef.current || !sheetRef.current) return;

    const deltaY = Math.max(0, e.clientY - startYRef.current);
    const now = performance.now();
    const dt = Math.max(1, now - lastTimeRef.current);
    velocityYRef.current = (deltaY - currentYRef.current) / dt;
    currentYRef.current = deltaY;
    lastTimeRef.current = now;

    // Direct 1:1 finger tracking
    sheetRef.current.style.transform = `translate3d(0, ${deltaY}px, 0)`;
  }, []);

  const handlePointerUp = useCallback((e) => {
    if (!isDraggingRef.current || !sheetRef.current) return;
    isDraggingRef.current = false;

    if (e.pointerId && typeof sheetRef.current.releasePointerCapture === 'function') {
      try {
        sheetRef.current.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore fallback
      }
    }

    const deltaY = currentYRef.current;
    const velocity = velocityYRef.current;

    // Apply Apple fluid exit transition
    sheetRef.current.style.transition = 'transform 320ms cubic-bezier(0.32, 0.72, 0, 1)';

    // Dismiss if pulled past threshold OR fast downward flick
    if (deltaY > threshold || (deltaY > 40 && velocity > 0.45)) {
      sheetRef.current.style.transform = 'translate3d(0, 100%, 0)';
      setTimeout(() => {
        if (typeof onDismiss === 'function') onDismiss();
      }, 260);
    } else {
      // Snap back to open position with physical spring
      sheetRef.current.style.transform = 'translate3d(0, 0, 0)';
    }
  }, [onDismiss, threshold]);

  return {
    sheetRef,
    dragProps: enabled
      ? {
          onPointerDown: handlePointerDown,
          onPointerMove: handlePointerMove,
          onPointerUp: handlePointerUp,
          onPointerCancel: handlePointerUp,
        }
      : {},
  };
}

