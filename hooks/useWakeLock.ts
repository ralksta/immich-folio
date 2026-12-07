'use client';

import { useEffect } from 'react';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

/**
 * Requests a Screen Wake Lock while `active` is true so tablets, laptops, or
 * TVs do not dim or lock mid-slideshow. Re-acquires automatically when the tab
 * returns to foreground and swallows rejections silently on unsupported/HTTP
 * contexts.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    const wakeLockApi = navigator.wakeLock as {
      request?: (type: 'screen') => Promise<WakeLockSentinelLike>;
    };
    if (typeof wakeLockApi?.request !== 'function') return;

    let cancelled = false;
    let sentinel: WakeLockSentinelLike | null = null;

    const acquire = async () => {
      try {
        const acquired = await wakeLockApi.request!('screen');
        if (cancelled) {
          void acquired.release().catch(() => {});
          return;
        }
        sentinel = acquired;
      } catch {
        // Browsers may reject outside HTTPS, on low battery, or in background tabs.
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        void acquire();
      }
    };

    void acquire();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (sentinel) {
        void sentinel.release().catch(() => {});
        sentinel = null;
      }
    };
  }, [active]);
}
