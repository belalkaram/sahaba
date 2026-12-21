'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { IconChevronNext, IconChevronPrev } from '../../components/icons/directional';
import { cn } from '../../lib/cn';

interface Position {
  /** Snap position the row is on, counted from the first card. */
  index: number;
  /** How many snap positions exist (cards minus the ones visible together, plus one). */
  stops: number;
  atStart: boolean;
  atEnd: boolean;
}

/** Distance from the row's inline start to a card's inline start, positive when the card is further along. */
function offsetOf(track: HTMLElement, item: HTMLElement): number {
  const t = track.getBoundingClientRect();
  const i = item.getBoundingClientRect();
  const style = getComputedStyle(track);
  return style.direction === 'rtl'
    ? t.right - parseFloat(style.paddingRight) - i.right
    : i.left - t.left - parseFloat(style.paddingLeft);
}

/**
 * Row of cards that scrolls sideways: one card on phones (the next one peeks in), two on tablets,
 * three on desktop. The browser does the scrolling (touch, trackpad, keyboard focus); the buttons
 * only ask it to move. Positions come from element geometry, so RTL's negative scrollLeft never
 * matters. When every card fits, the row is centred and the controls are not shown.
 */
export function CardSlider({ children, label }: { children: React.ReactNode; label: string }) {
  const items = React.Children.toArray(children);
  const count = items.length;
  const trackRef = useRef<HTMLUListElement>(null);
  const [position, setPosition] = useState<Position>({ index: 0, stops: count, atStart: true, atEnd: false });

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let frame = 0;

    const measure = () => {
      frame = 0;
      const cards = Array.from(track.children) as HTMLElement[];
      if (!cards.length) return;
      const max = track.scrollWidth - track.clientWidth;
      const scrolled = Math.abs(track.scrollLeft);
      const step = cards.length > 1 ? offsetOf(track, cards[1]) - offsetOf(track, cards[0]) : track.clientWidth;
      const visible = Math.max(1, Math.floor((track.clientWidth + 1) / step));
      const stops = Math.max(1, cards.length - visible + 1);
      const atEnd = scrolled >= max - 2;
      const next: Position = {
        stops,
        index: atEnd ? stops - 1 : Math.min(stops - 1, Math.round(scrolled / step)),
        atStart: scrolled <= 2,
        atEnd,
      };
      setPosition((p) => (p.index === next.index && p.stops === next.stops && p.atStart === next.atStart && p.atEnd === next.atEnd ? p : next));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    schedule();
    track.addEventListener('scroll', schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(track);
    return () => {
      track.removeEventListener('scroll', schedule);
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [count]);

  const go = useCallback((direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const cards = Array.from(track.children) as HTMLElement[];
    const offsets = cards.map((card) => offsetOf(track, card));
    // The nearest card beyond the current edge in the requested direction.
    const distance = direction === 1 ? offsets.find((o) => o > 4) : offsets.filter((o) => o < -4).pop();
    if (distance === undefined) return;
    const sign = getComputedStyle(track).direction === 'rtl' ? -1 : 1;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollBy({ left: sign * distance, behavior: reduced ? 'auto' : 'smooth' });
  }, []);

  // Which widths need controls follows from the CSS below, so the server can decide it too.
  const controls = count === 1 ? 'hidden' : count === 2 ? 'flex sm:hidden' : count === 3 ? 'flex lg:hidden' : 'flex';
  const arrow =
    'grid h-11 w-11 place-items-center rounded-full border border-border bg-surface text-primary shadow-xs transition-colors hover:border-primary/40 hover:bg-primary-subtle disabled:pointer-events-none disabled:text-fg-subtle disabled:opacity-50';

  return (
    <div role="group" aria-label={label} data-reveal>
      <ul
        ref={trackRef}
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto overscroll-x-contain px-4 py-2 [scrollbar-width:none] sm:-mx-2 sm:scroll-px-2 sm:px-2 lg:gap-5 [&::-webkit-scrollbar]:hidden"
      >
        {items.map((child, i) => (
          <li
            key={i}
            className={cn(
              // Auto margins centre the row when it fits and vanish when it overflows.
              'shrink-0 snap-start first:ms-auto last:me-auto',
              count === 1 ? 'w-full max-w-md' : 'w-[86%] sm:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2.5rem)/3)]',
            )}
          >
            {child}
          </li>
        ))}
      </ul>

      <div className={cn('mt-4 items-center justify-center gap-4', controls)}>
        <button type="button" onClick={() => go(-1)} disabled={position.atStart} className={arrow} aria-label="السابق">
          <IconChevronPrev size={20} />
        </button>
        <span className="flex items-center gap-1.5" aria-hidden>
          {Array.from({ length: position.stops }, (_, i) => (
            <span key={i} className={cn('h-2 rounded-full transition-[width,background-color] duration-300', i === position.index ? 'w-6 bg-primary' : 'w-2 bg-border-strong')} />
          ))}
        </span>
        <button type="button" onClick={() => go(1)} disabled={position.atEnd} className={arrow} aria-label="التالي">
          <IconChevronNext size={20} />
        </button>
      </div>
    </div>
  );
}
