'use client';

import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { cn } from '../../lib/cn';
import { loadedMotion, usePreloadMotion } from '../../lib/motion/lazy';

export interface TabItem {
  id: string;
  label: string;
  badge?: string | number;
  icon?: React.ReactNode;
}

export interface TabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (tabId: string) => void;
  className?: string;
  variant?: 'pill' | 'underline';
  /** Tabs share the full width of the container equally. */
  fullWidth?: boolean;
}

/** Tabs with an indicator that slides to the active tab (RTL-aware: measured, not computed). */
export const Tabs: React.FC<TabsProps> = ({ tabs, activeTab, onChange, className = '', variant = 'pill', fullWidth = false }) => {
  const listRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const firstRun = useRef(true);

  // GSAP is only needed for the slide, so it is loaded on demand (PERF-05): Tabs is on the landing.
  usePreloadMotion();

  useLayoutEffect(() => {
    const list = listRef.current;
    const indicator = indicatorRef.current;
    const active = list?.querySelector<HTMLElement>(`[data-tab-id="${CSS.escape(activeTab)}"]`);
    if (!list || !indicator || !active) return;
    const x = active.offsetLeft;
    const width = active.offsetWidth;
    const motion = loadedMotion();
    if (!motion) {
      // Before GSAP arrives: place it directly (same transform GSAP writes), no slide.
      indicator.style.transform = `translate(${x}px, 0px)`;
      indicator.style.width = `${width}px`;
    } else if (firstRun.current || motion.prefersReducedMotion()) {
      motion.gsap.set(indicator, { x, width });
    } else {
      motion.gsap.to(indicator, { x, width, duration: motion.MOTION.duration.base, ease: motion.MOTION.ease.out });
    }
    firstRun.current = false;
  }, [activeTab, tabs.length]);

  // The active tab also moves or grows when the list is resized (rotation, late fonts): follow it without a slide.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const observer = new ResizeObserver(() => {
      const indicator = indicatorRef.current;
      const active = list.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!indicator || !active) return;
      const x = active.offsetLeft;
      const width = active.offsetWidth;
      const motion = loadedMotion();
      if (motion) {
        motion.gsap.killTweensOf(indicator);
        motion.gsap.set(indicator, { x, width });
      } else {
        indicator.style.transform = `translate(${x}px, 0px)`;
        indicator.style.width = `${width}px`;
      }
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const idx = tabs.findIndex((t) => t.id === activeTab);
    // RTL: ArrowLeft moves to the next tab, ArrowRight to the previous one.
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const nextKey = rtl ? 'ArrowLeft' : 'ArrowRight';
    const prevKey = rtl ? 'ArrowRight' : 'ArrowLeft';
    if (e.key === nextKey) onChange(tabs[(idx + 1) % tabs.length].id);
    if (e.key === prevKey) onChange(tabs[(idx - 1 + tabs.length) % tabs.length].id);
  };

  const underline = variant === 'underline';

  return (
    <div
      ref={listRef}
      role="tablist"
      onKeyDown={onKeyDown}
      className={cn(
        'relative flex max-w-full items-center overflow-x-auto',
        underline ? 'gap-6 border-b border-border' : 'glass-well inline-flex gap-1 rounded-full p-1',
        fullWidth && 'w-full',
        className,
      )}
    >
      <span
        ref={indicatorRef}
        aria-hidden
        className={cn(
          'pointer-events-none absolute left-0',
          underline ? 'bottom-0 h-0.5 rounded-full bg-primary' : 'top-1 bottom-1 rounded-full bg-[var(--glass-bg-strong)] shadow-sm',
        )}
      />
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            data-tab-id={tab.id}
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={cn(
              'relative z-10 flex shrink-0 items-center gap-2 whitespace-nowrap text-sm font-semibold transition-colors',
              underline ? 'pb-3' : cn('h-10 rounded-full', fullWidth ? 'px-2' : 'px-4'),
              fullWidth && 'min-w-0 flex-1 justify-center',
              isActive ? (underline ? 'text-primary' : 'text-fg') : 'text-fg-muted hover:text-fg',
            )}
          >
            {tab.icon && <span className="shrink-0">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-px text-xs font-bold',
                  isActive ? 'bg-primary-subtle text-primary-subtle-fg' : 'bg-surface text-fg-subtle',
                )}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
