'use client';

import React, { useLayoutEffect } from 'react';
import Link from 'next/link';
import type { ActiveNav, NavCounts, NavItem, OpenSection } from '../../config/navigation-registry';
import { cn } from '../../lib/cn';
import { formatNumber } from '../../lib/format';
import { SegmentBadge, segmentHighlight, segmentPart, segmentTrack, useSlidingHighlight } from '../ui/segmented';

/**
 * The pages of the open section, as the segmented control of the login page: full width, centred names, a highlight that
 * slides. Real links, so they open in a new tab and work before hydration.
 */
export function SectionTabs({ section, active, pathname, counts }: { section: OpenSection; active: ActiveNav; pathname: string; counts: NavCounts }) {
  const groups = (section.section.tabGroups ?? []).map((g) => ({ ...g, items: section.items.filter((i) => i.tabGroup === g.id) })).filter((g) => g.items.length > 0);
  const row = (id: string, items: NavItem[]) => <TabRow key={id} name={`${section.id}:${id}`} items={items} activeId={active.item} pathname={pathname} counts={counts} />;

  return (
    <nav aria-label={`صفحات ${section.label}`} data-section-tabs={section.id} className="mx-auto mb-6 w-full max-w-[var(--content-max)] space-y-2">
      {groups.length > 1
        ? groups.map((g) => (
            <div key={g.id} role="group" aria-label={g.label} className="sm:flex sm:items-center sm:gap-3">
              <p aria-hidden className="mb-1 px-3 text-xs font-bold text-fg-muted sm:mb-0 sm:w-16 sm:shrink-0 sm:px-0">{g.label}</p>
              {row(g.id, g.items)}
            </div>
          ))
        : row('all', section.items)}
    </nav>
  );
}

const ONE_ROW = 'grid-flow-col auto-cols-[minmax(max-content,1fr)]';

/**
 * Phone: up to 4 pages are two even columns, more stay on one line that scrolls inside itself. From `sm`, more than 4
 * take even rows of 3 or 4, and one row again from `xl`. A short last row is filled by its last part.
 */
function layout(count: number): { track: string; last: string } {
  if (count <= 2) return { track: 'grid-cols-2 rounded-full', last: '' };
  if (count <= 4) {
    const wide = count === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-4';
    return { track: `grid-cols-2 rounded-3xl ${wide} sm:rounded-full`, last: count === 3 ? 'col-span-2 sm:col-span-1' : '' };
  }
  const three = count === 5 || count === 6 || count === 9;
  const short = count % (three ? 3 : 4) === (three ? 2 : 3);
  return {
    track: `${ONE_ROW} rounded-full sm:grid-flow-row sm:auto-cols-auto ${three ? 'sm:grid-cols-3' : 'sm:grid-cols-4'} sm:rounded-3xl xl:grid-flow-col xl:auto-cols-[minmax(max-content,1fr)] xl:grid-cols-none xl:rounded-full`,
    last: short ? 'sm:col-span-2 xl:col-span-1' : '',
  };
}

function TabRow({ name, items, activeId, pathname, counts }: { name: string; items: NavItem[]; activeId: string | null; pathname: string; counts: NavCounts }) {
  const { listRef, highlightRef } = useSlidingHighlight<HTMLDivElement, HTMLSpanElement>({
    selector: '[aria-current]',
    watch: `${activeId}|${items.map((i) => `${i.id}${i.label}${counts[i.page] ?? 0}`).join()}`,
    rows: true,
    memory: name,
  });

  // On a row that scrolls, bring the open page to the middle. Only the row moves, never the page.
  useLayoutEffect(() => {
    const list = listRef.current;
    const tab = list?.querySelector('[aria-current]');
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    const box = list.getBoundingClientRect();
    const at = tab.getBoundingClientRect();
    list.scrollBy({ left: at.left + at.width / 2 - (box.left + box.width / 2), behavior: 'instant' });
  }, [listRef, activeId, items.length]);

  const { track, last } = layout(items.length);
  return (
    <div ref={listRef} className={cn(segmentTrack, 'grid w-full min-w-0 overflow-x-auto [scrollbar-width:none]', track)}>
      <span ref={highlightRef} aria-hidden className={cn(segmentHighlight, 'top-0')} />
      {items.map((item, i) => {
        const isActive = item.id === activeId;
        const count = counts[item.page] ?? 0;
        return (
          <Link
            key={item.id}
            href={item.href}
            // `page` for the page itself, `true` for a page inside it (one session, one student…).
            aria-current={isActive ? (pathname === item.href ? 'page' : 'true') : undefined}
            className={segmentPart(isActive, cn('min-w-0 justify-center px-3 text-center outline-none focus-visible:shadow-[var(--focus-ring)]', i === items.length - 1 && last))}
          >
            <span className={items.length <= 4 ? 'truncate' : undefined}>{item.label}</span>
            {count > 0 && (
              <SegmentBadge active={isActive}>
                {formatNumber(count)}
                <span className="sr-only"> تنتظر</span>
              </SegmentBadge>
            )}
          </Link>
        );
      })}
    </div>
  );
}
