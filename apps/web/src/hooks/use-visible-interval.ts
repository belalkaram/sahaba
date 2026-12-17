'use client';

import { useEffect, useRef } from 'react';

export interface VisibleIntervalOptions {
  /** When false the interval is not running at all (e.g. signed out). Default true. */
  enabled?: boolean;
  /**
   * Called once when the tab becomes visible again (after being hidden), before the interval restarts.
   * Defaults to the tick callback, so data that went stale while hidden is refreshed right away.
   */
  onVisible?: () => void;
}

/**
 * `setInterval` that only runs while the tab is visible (PERF-06).
 *
 * - Hidden tab (`document.visibilityState === 'hidden'`): the interval is stopped, no requests are made.
 * - Tab visible again: `onVisible` (or the tick) runs immediately, then the interval restarts.
 * - Unmount or `enabled: false`: the interval and the visibility listener are removed.
 *
 * The callbacks are read through refs, so passing inline functions does not restart the interval.
 * The first tick happens after `delayMs`; load initial data separately.
 */
export function useVisibleInterval(callback: () => void, delayMs: number, options: VisibleIntervalOptions = {}): void {
  const { enabled = true, onVisible } = options;
  const tickRef = useRef(callback);
  const visibleRef = useRef(onVisible);

  useEffect(() => {
    tickRef.current = callback;
    visibleRef.current = onVisible;
  });

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;

    let timer: number | null = null;
    const start = () => {
      if (timer === null) timer = window.setInterval(() => tickRef.current(), delayMs);
    };
    const stop = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stop();
        return;
      }
      if (timer !== null) return; // already running (e.g. duplicate event)
      (visibleRef.current ?? tickRef.current)();
      start();
    };

    if (document.visibilityState !== 'hidden') start();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [enabled, delayMs]);
}
