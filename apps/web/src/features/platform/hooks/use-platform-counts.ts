'use client';

import { useCallback, useEffect, useState } from 'react';
import type { NavCounts } from '../../../config/navigation-registry';
import { useVisibleInterval } from '../../../hooks/use-visible-interval';
import { platformCapacityApi } from '../../../lib/capacity-api';
import { organizationApplicationApi } from '../../../lib/organization-application-api';

/** Told after a decision, so the badge drops at once. */
const CHANGED = 'platform-counts-changed';
export const platformCountsChanged = () => window.dispatchEvent(new Event(CHANGED));

/** Requests waiting for the platform team, on the console's menu. Read again every minute while the tab is open. */
export function usePlatformCounts(can: { capacity: boolean; applications: boolean }): NavCounts {
  const [counts, setCounts] = useState<NavCounts>({});
  const { capacity, applications } = can;

  const load = useCallback(() => {
    const read = (page: string, ask: Promise<number>) =>
      // A badge is an extra: when it cannot be read the last number stays, and the page itself reports the fault.
      ask.then((n) => setCounts((c) => ({ ...c, [page]: n }))).catch(() => undefined);
    if (capacity) void read('platform.capacity', platformCapacityApi.requests({ status: 'pending' }).then((r) => r.total));
    if (applications) void read('platform.applications', organizationApplicationApi.list({ status: 'pending' }).then((r) => r.pendingCount));
  }, [capacity, applications]);

  useEffect(() => {
    load();
    window.addEventListener(CHANGED, load);
    return () => window.removeEventListener(CHANGED, load);
  }, [load]);
  useVisibleInterval(load, 60_000, { enabled: capacity || applications });

  return counts;
}
