'use client';

import { useCallback, useEffect, useState } from 'react';
import { dashboardApi, type DashboardSectionKey, type DashboardSections } from '../api/dashboard-api';

export type DashboardSummaryState =
  | { status: 'loading' }
  | { status: 'ready'; sections: DashboardSections }
  | { status: 'error'; error: unknown };

/**
 * Loads the dashboard summary in ONE request. A failure is an explicit `error` state (with retry), never empty
 * data; a 401 is handled globally by the API client (sign-in).
 */
export function useDashboardSummary(sections: readonly DashboardSectionKey[]) {
  const [state, setState] = useState<DashboardSummaryState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const key = sections.join(',');

  useEffect(() => {
    let cancelled = false;
    dashboardApi
      .getSummary(key.split(',') as DashboardSectionKey[])
      .then((result) => {
        if (!cancelled) setState({ status: 'ready', sections: result });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: 'error', error });
      });
    return () => {
      cancelled = true;
    };
  }, [key, attempt]);

  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return { state, reload };
}
