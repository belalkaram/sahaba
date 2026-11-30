'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Thin top progress bar for page changes, so moving between pages always feels like a short,
 * smooth load even when the next page is already cached. Starts on any same-origin link click,
 * finishes when the pathname changes (or after a safety timeout). Writes styles directly, no re-renders.
 */
export function RouteProgress() {
  const pathname = usePathname();
  const barRef = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const running = useRef(false);

  const clear = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  const set = (width: string, opacity: string, duration: number) => {
    const bar = barRef.current;
    if (!bar) return;
    bar.style.transition = `width ${duration}ms cubic-bezier(0.22,1,0.36,1), opacity 250ms ease`;
    bar.style.width = width;
    bar.style.opacity = opacity;
  };

  const finish = () => {
    if (!running.current) return;
    running.current = false;
    clear();
    set('100%', '1', 220);
    timers.current.push(window.setTimeout(() => set('100%', '0', 0), 260));
    timers.current.push(window.setTimeout(() => set('0%', '0', 0), 520));
  };

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a');
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      let url: URL;
      try {
        url = new URL(a.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname) return; // same page / hash link
      clear();
      running.current = true;
      set('0%', '1', 0);
      // Next frame: grow quickly to 35%, then creep toward 85% while the page loads.
      timers.current.push(window.setTimeout(() => set('35%', '1', 300), 16));
      timers.current.push(window.setTimeout(() => set('85%', '1', 2500), 320));
      timers.current.push(window.setTimeout(finish, 8000)); // never leave the bar hanging
    };
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5">
      <div
        ref={barRef}
        className="h-full rounded-e-full bg-primary opacity-0 shadow-[0_0_10px_var(--primary)]"
        style={{ width: '0%', marginInlineStart: 0 }}
      />
    </div>
  );
}
