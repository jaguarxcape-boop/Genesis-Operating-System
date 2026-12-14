import { useEffect } from 'react';

/**
 * useModalBackIntercept
 * 
 * Implements Apple Mobile Navigation & Android Back Button safety:
 * When a modal, drawer, or bottom sheet is open, intercepts the browser/hardware
 * back navigation (or iOS swipe-from-edge gesture) to close the modal instead
 * of exiting the current route and losing user state.
 *
 * @param {boolean} isOpen - Whether the modal or sheet is currently mounted/visible
 * @param {Function} onClose - Callback invoked to dismiss the modal
 */
export default function useModalBackIntercept(isOpen, onClose) {
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return undefined;

    // Push a transient history state entry
    const stateId = `sheet_${Date.now()}`;
    window.history.pushState({ modalOpen: true, stateId }, '', window.location.href);

    const handlePopState = () => {
      // Hardware back or edge-swipe triggered
      if (typeof onClose === 'function') {
        onClose();
      }
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      // If modal was closed programmatically (e.g. Done or X clicked),
      // unwind the history entry so the browser back stack remains clean
      if (window.history.state?.stateId === stateId) {
        window.history.back();
      }
    };
  }, [isOpen, onClose]);
}

