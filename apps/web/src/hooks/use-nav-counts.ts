'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import type { NavCounts } from '../config/navigation-registry';
import { dashboardApi } from '../features/dashboard/api/dashboard-api';
import { countedFor, navCounts } from '../lib/nav-counts';

const NONE: NavCounts = {};

/** The menu's badges. Asks again on a page change, at most every two minutes, and only for pages this person can open. */
export function useNavCounts(userId: string | undefined, pages: string[]): NavCounts {
  const pathname = usePathname();
  const counts = useSyncExternalStore(navCounts.subscribe, navCounts.get, () => NONE);
  const wanted = countedFor(pages).join(',');

  useEffect(() => {
    if (!userId) return;
    navCounts.belongTo(userId);
    // A dashboard's own request (its effect runs first) brings the same numbers.
    if (!wanted || navCounts.isFresh()) return;
    navCounts.asked(['payments', 'grading', 'registrations']);
    // A badge is an extra: without it the menu still works, and the next page change tries again.
    dashboardApi.getSummary(countedFor(pages)).then(navCounts.received).catch(navCounts.failed);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `wanted` is `pages`, by value
  }, [userId, wanted, pathname]);

  return counts;
}
