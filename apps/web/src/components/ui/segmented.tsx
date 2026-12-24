'use client';

/**
 * The segmented control of the login page («البريد وكلمة المرور» | «كود الدخول»): one look, two uses.
 * `Tabs` (buttons that switch a panel) and `SectionTabs` (links between the pages of a section) both draw with it.
 */

import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { cn } from '../../lib/cn';
import { loadedMotion, usePreloadMotion } from '../../lib/motion/lazy';

/** The track around the parts. */
export const segmentTrack = 'glass-well relative gap-1 p-1';
/** The highlight that slides behind the chosen part. */
export const segmentHighlight = 'pointer-events-none absolute left-0 rounded-full bg-[var(--glass-bg-strong)] shadow-sm';

export function segmentPart(active: boolean, className = '') {
  return cn(
    'relative z-10 flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-colors',
    active ? 'text-fg' : 'text-fg-muted hover:text-fg',
    className,
  );
}

export function SegmentBadge({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <span className={cn('rounded-full px-1.5 py-px text-xs font-bold', active ? 'bg-primary-subtle text-primary-subtle-fg' : 'bg-surface text-fg-subtle')}>
      {children}
    </span>
  );
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Last place of a highlight whose list was unmounted (the shell is per portal folder), so it still slides from there. */
const lastBox = new Map<string, Box>();

export interface SlidingHighlightOptions {
  /** Finds the chosen part inside the list. */
  selector: string;
  /** Changes when the chosen part or the list changes. */
  watch: unknown;
  /** The list can wrap: move on both axes and take the part's height. */
  rows?: boolean;
  /** Remember the place under this name across mounts. */
  memory?: string;
}

/** Keeps a highlight on the chosen part: slides on a change, follows without a slide on resize (measured, so RTL-safe). */
export function useSlidingHighlight<L extends HTMLElement, H extends HTMLElement>({ selector, watch, rows = false, memory }: SlidingHighlightOptions) {
  const listRef = useRef<L>(null);
  const highlightRef = useRef<H>(null);
  const firstRun = useRef(true);

  // GSAP is only needed for the slide, so it is loaded on demand (PERF-05): Tabs is on the landing.
  usePreloadMotion();

  const place = useCallback(
    (slide: boolean) => {
      const highlight = highlightRef.current;
      const active = listRef.current?.querySelector<HTMLElement>(selector);
      if (!highlight) return;
      highlight.style.visibility = active ? '' : 'hidden';
      if (!active) return;
      const box: Box = { x: active.offsetLeft, y: rows ? active.offsetTop : 0, width: active.offsetWidth, height: active.offsetHeight };
      const to = rows ? box : { x: box.x, width: box.width };
      const from = memory ? lastBox.get(memory) : undefined;
      if (memory) lastBox.set(memory, box);

      const motion = loadedMotion();
      if (!motion) {
        // Before GSAP arrives: place it directly (same transform GSAP writes), no slide.
        highlight.style.transform = `translate(${box.x}px, ${box.y}px)`;
        highlight.style.width = `${box.width}px`;
        if (rows) highlight.style.height = `${box.height}px`;
        return;
      }
      motion.gsap.killTweensOf(highlight);
      const canSlide = slide && !motion.prefersReducedMotion();
      if (canSlide && firstRun.current && from) motion.gsap.set(highlight, from);
      if (canSlide && (!firstRun.current || from)) motion.gsap.to(highlight, { ...to, duration: motion.MOTION.duration.base, ease: motion.MOTION.ease.out });
      else motion.gsap.set(highlight, to);
    },
    [selector, rows, memory],
  );

  useLayoutEffect(() => {
    place(true);
    firstRun.current = false;
  }, [place, watch]);

  // The chosen part also moves or grows when the list is resized (rotation, late fonts).
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    let first = true;
    const observer = new ResizeObserver(() => {
      // The first call only reports the size the slide above already used.
      if (first) first = false;
      else place(false);
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [place]);

  return { listRef, highlightRef };
}
