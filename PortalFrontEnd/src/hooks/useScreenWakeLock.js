import { useEffect, useRef } from 'react';

export default function useScreenWakeLock({ active = true } = {}) {
  const wakeLockRef = useRef(null);

  useEffect(() => {
    if (!active) {
      return undefined;
    }

    let disposed = false;

    const release = async () => {
      if (!wakeLockRef.current) return;
      try {
        await wakeLockRef.current.release();
      } catch {
        // The lock may already have been released by the browser.
      } finally {
        wakeLockRef.current = null;
      }
    };

    const request = async () => {
      if (
        disposed ||
        document.visibilityState !== 'visible' ||
        !('wakeLock' in navigator) ||
        wakeLockRef.current
      ) {
        return;
      }

      try {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
        wakeLockRef.current.addEventListener('release', () => {
          wakeLockRef.current = null;
        }, { once: true });
      } catch (error) {
        wakeLockRef.current = null;
        console.warn('Screen wake lock could not be enabled.', error);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void request();
      } else {
        void release();
      }
    };

    void request();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', release);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', release);
      void release();
    };
  }, [active]);
}
