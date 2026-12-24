'use client';

import type { ReactNode } from 'react';
import { Skeleton } from '../../components/ui/skeleton';
import { DashboardSummaryError } from '../dashboard/components/dashboard-summary-error';
import type { DashboardSectionKey, DashboardSections } from '../dashboard/api/dashboard-api';
import { useDashboardSummary } from '../dashboard/hooks/use-dashboard-summary';

/** The part of a home built from the one summary request: loading, failed with a retry, or its content. */
export function SummaryArea({ wanted, children }: { wanted: readonly DashboardSectionKey[]; children: (sections: DashboardSections) => ReactNode }) {
  const { state, reload } = useDashboardSummary(wanted);
  if (state.status === 'error') return <DashboardSummaryError onRetry={reload} />;
  if (state.status === 'loading') {
    return (
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 w-full rounded-md" />)}
      </div>
    );
  }
  return <>{children(state.sections)}</>;
}
