'use client';

import { useEffect, useState } from 'react';
import { platformApi } from '../../../lib/platform-api';
import { partial } from '../../../lib/partial-failure';
import type { Tenant } from '../../../types';

/**
 * All tenants, for filter dropdowns on platform pages. Loaded once on mount (PERF-06: it used to be reloaded
 * with every filter change and keystroke). A failure keeps the dropdown empty and is reported through the
 * partial-failure banner (Operating Rule §4), not shown as "no tenants".
 */
export function usePlatformTenants(): Tenant[] {
  const [tenants, setTenants] = useState<Tenant[]>([]);

  useEffect(() => {
    let active = true;
    void platformApi
      .getTenants()
      .catch(partial([] as Tenant[]))
      .then((list) => {
        if (active) setTenants(list);
      });
    return () => {
      active = false;
    };
  }, []);

  return tenants;
}
