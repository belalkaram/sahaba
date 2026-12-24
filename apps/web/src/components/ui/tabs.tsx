'use client';

import React from 'react';
import { cn } from '../../lib/cn';
import { SegmentBadge, segmentHighlight, segmentPart, segmentTrack, useSlidingHighlight } from './segmented';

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
  const { listRef, highlightRef } = useSlidingHighlight<HTMLDivElement, HTMLSpanElement>({
    selector: '[aria-selected="true"]',
    watch: `${activeTab}|${tabs.length}`,
  });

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
        'relative max-w-full items-center overflow-x-auto',
        underline ? 'flex gap-6 border-b border-border' : cn(segmentTrack, 'inline-flex rounded-full'),
        fullWidth && 'w-full',
        className,
      )}
    >
      <span
        ref={highlightRef}
        aria-hidden
        className={underline ? 'pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-primary' : cn(segmentHighlight, 'bottom-1 top-1')}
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
              underline
                ? cn('relative z-10 flex shrink-0 items-center gap-2 whitespace-nowrap pb-3 text-sm font-semibold transition-colors', isActive ? 'text-primary' : 'text-fg-muted hover:text-fg')
                : segmentPart(isActive, fullWidth ? 'px-2' : 'px-4'),
              fullWidth && 'min-w-0 flex-1 justify-center',
            )}
          >
            {tab.icon && <span className="shrink-0">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.badge !== undefined && <SegmentBadge active={isActive}>{tab.badge}</SegmentBadge>}
          </button>
        );
      })}
    </div>
  );
};
