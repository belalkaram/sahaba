'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Clock, MapPin, QrCode, Users } from 'lucide-react';
import { Can } from '../../../../components/guards/Can';
import { Badge } from '../../../../components/ui/badge';
import { buttonClasses } from '../../../../components/ui/button';
import { Card } from '../../../../components/ui/card';
import { ErrorState } from '../../../../components/ui/error-state';
import { PageHeader } from '../../../../components/ui/page-header';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Tabs } from '../../../../components/ui/tabs';
import { AttendanceRoster } from '../../../../features/attendance/components/attendance-roster';
import { AttendanceSummary } from '../../../../features/attendance/components/attendance-summary';
import { SessionActions } from '../../../../features/attendance/components/session-actions';
import { SESSION_STATUS } from '../../../../features/attendance/labels';
import { useSessionReport } from '../../../../features/attendance/use-session-report';
import { HomeworkPanel } from '../../../../features/offline/homework-panel';
import { PaperTestsPanel } from '../../../../features/offline/paper-tests-panel';
import { formatDateTime, formatNumber, formatTime } from '../../../../lib/format';

const TABS = [
  { id: 'attendance', label: 'الحضور' },
  { id: 'homework', label: 'الواجب' },
  { id: 'tests', label: 'الاختبارات' },
];

/** One session: its attendance, paper homework and paper tests. */
export default function StaffSessionPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState('attendance');
  const { report, error, reload } = useSessionReport(id);

  if (!report) return error ? <ErrorState description={error} onRetry={() => void reload()} /> : <Skeleton className="h-96 w-full" />;

  const { session, summary, roster } = report;
  const status = SESSION_STATUS[session.status];
  const refresh = () => void reload();

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title={session.title}
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>{session.class?.name}{session.class?.course && ` · ${session.class.course.title}`}</span>
            {session.starts_at && <span className="flex items-center gap-1"><Clock size={14} aria-hidden />{formatDateTime(session.starts_at)}{session.ends_at && ` – ${formatTime(session.ends_at)}`}</span>}
            {session.classroom && <span className="flex items-center gap-1"><MapPin size={14} aria-hidden />{session.classroom.name}</span>}
            <span className="flex items-center gap-1"><Users size={14} aria-hidden />{formatNumber(summary.total_enrolled)} طالب</span>
          </span>
        }
        breadcrumbs={[{ label: 'الحصص', href: '/teacher/sessions' }, { label: session.title }]}
        badge={<Badge variant={status.variant}>{status.label}</Badge>}
        actions={
          session.window.open && session.attendance_mode !== 'manual' && (
            <Can permission={['attendance.scan', 'attendance.record']}>
              <Link href={`/staff/attendance/scan/${session.id}`} className={buttonClasses()}>
                <QrCode size={16} aria-hidden /> امسح الحضور
              </Link>
            </Can>
          )
        }
      />

      <div className="flex flex-wrap gap-2">
        <SessionActions session={session} unrecorded={summary.unrecorded} onChanged={refresh} />
      </div>

      <Tabs fullWidth tabs={TABS} activeTab={tab} onChange={setTab} />

      <Card padding="sm" className="space-y-5">
        {tab === 'attendance' ? (
          <>
            <AttendanceSummary summary={summary} />
            <AttendanceRoster sessionId={session.id} roster={roster} window={session.window} onChanged={refresh} />
          </>
        ) : !session.class ? null : tab === 'homework' ? (
          <HomeworkPanel classId={session.class.id} sessionId={session.id} />
        ) : (
          <PaperTestsPanel classId={session.class.id} sessionId={session.id} />
        )}
      </Card>
    </div>
  );
}
