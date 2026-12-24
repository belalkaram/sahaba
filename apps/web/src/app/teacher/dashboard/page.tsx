'use client';

/**
 * R7A — Teacher Dashboard Page
 * PERF-07: every number comes from one GET /dashboard/summary request, computed in the teacher's scope.
 */

import React, { useMemo } from 'react';
import { useAuth } from '../../../context/auth-context';
import { worksFromFollowUp } from '../../../config/navigation-registry';
import { Skeleton } from '../../../components/ui/skeleton';
import { TeacherHeroBanner } from '../../../features/teacher-dashboard/components/teacher-hero-banner';
import { TeacherKpiGrid } from '../../../features/teacher-dashboard/components/teacher-kpi-grid';
import { TodaySessionsCard } from '../../../features/teacher-dashboard/components/today-sessions-card';
import {
  PendingTasksCard,
  PendingTaskItem,
} from '../../../features/teacher-dashboard/components/pending-tasks-card';
import { QuickActionsCard } from '../../../features/teacher-dashboard/components/quick-actions-card';
import { useDashboardSummary } from '../../../features/dashboard/hooks/use-dashboard-summary';
import type { DashboardSectionKey } from '../../../features/dashboard/api/dashboard-api';
import { toScheduleItems } from '../../../features/dashboard/lib/summary-view';
import { DashboardSummaryError } from '../../../features/dashboard/components/dashboard-summary-error';

import { formatTime } from '../../../lib/format';
import { AssistantWorkspace } from '../../../features/follow-up/assistant-workspace';

const TEACHER_SECTIONS: DashboardSectionKey[] = ['students', 'courses', 'payments', 'upcoming_sessions', 'grading'];

/** OD-52: an assistant's home is the follow-up page, not the teacher's dashboard. */
export default function StaffDashboardPage() {
  const { experience, permissions } = useAuth();
  return experience === 'staff' && worksFromFollowUp(permissions) ? <AssistantWorkspace /> : <TeacherDashboard />;
}

function TeacherDashboard() {
  const { user } = useAuth();
  const { state, reload } = useDashboardSummary(TEACHER_SECTIONS);
  const sections = state.status === 'ready' ? state.sections : null;

  const pendingTasks: PendingTaskItem[] = useMemo(() => {
    const tasks: PendingTaskItem[] = [];
    // A task is listed only when the account may see its numbers.
    if (sections?.payments) {
      const count = sections.payments.pending_count;
      tasks.push({ id: 'payments', title: 'راجع طلبات الدفع', type: 'payment', count, link: '/teacher/payments', urgency: count > 0 ? 'high' : 'normal' });
    }
    if (sections?.grading) {
      const count = sections.grading.pending_count;
      tasks.push({ id: 'grading', title: 'صحّح الواجبات والاختبارات المقالية', type: 'grading', count, link: '/teacher/grading', urgency: count > 0 ? 'medium' : 'normal' });
    }
    return tasks;
  }, [sections]);

  const upcoming = useMemo(
    () => (sections?.upcoming_sessions ? toScheduleItems(sections.upcoming_sessions.items, (iso) => formatTime(iso)) : null),
    [sections],
  );

  if (state.status === 'loading') {
    return (
      <div className="space-y-6">
        <Skeleton className="h-44 w-full rounded-lg" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-24 w-full rounded-md" />
          <Skeleton className="h-24 w-full rounded-md" />
          <Skeleton className="h-24 w-full rounded-md" />
          <Skeleton className="h-24 w-full rounded-md" />
        </div>
      </div>
    );
  }

  const teacherName = user?.name || user?.email || '';

  return (
    <div className="space-y-6 text-start">
      <TeacherHeroBanner name={teacherName} />

      {state.status === 'error' ? (
        <DashboardSummaryError onRetry={reload} />
      ) : (
        <>
          <TeacherKpiGrid sections={state.sections} />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <TodaySessionsCard sessions={upcoming} />
            </div>
            <div className="lg:col-span-1">
              <PendingTasksCard tasks={pendingTasks} />
            </div>
          </div>
        </>
      )}

      <QuickActionsCard />
    </div>
  );
}
