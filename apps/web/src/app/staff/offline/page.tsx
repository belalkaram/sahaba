'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ClipboardCheck, Clock, MapPin, QrCode, UserCheck } from 'lucide-react';
import { Can } from '../../../components/guards/Can';
import { Badge } from '../../../components/ui/badge';
import { Button, buttonClasses } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { DatePicker } from '../../../components/ui/date-picker';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { PageHeader } from '../../../components/ui/page-header';
import { Skeleton } from '../../../components/ui/skeleton';
import { AttendanceSummary } from '../../../features/attendance/components/attendance-summary';
import { SessionActions } from '../../../features/attendance/components/session-actions';
import { SessionAttendanceModal } from '../../../features/attendance/components/session-attendance-modal';
import { academyToday, SESSION_STATUS } from '../../../features/attendance/labels';
import { CashPaymentButton } from '../../../features/offline/cash-payment-button';
import { useLatestRequest } from '../../../hooks/use-latest-request';
import { attendanceApi, type TodaySession } from '../../../lib/attendance-api';
import { formatNumber, formatTime } from '../../../lib/format';

/** The desk of a centre: the day's sessions, and scan, record and finish from one place. */
export default function OfflineTodayPage() {
  const [date, setDate] = useState(academyToday);
  const [sessions, setSessions] = useState<TodaySession[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const begin = useLatestRequest();

  const load = useCallback(async () => {
    const isLatest = begin();
    try {
      const day = await attendanceApi.getOfflineDay(date);
      if (!isLatest()) return;
      setSessions(day.sessions);
      setFailed(false);
    } catch {
      if (isLatest()) setFailed(true);
    }
  }, [date, begin]);

  useEffect(() => {
    void load();
  }, [load]);

  const changeDay = (next: string) => {
    if (!next || next === date) return;
    setSessions(null);
    setDate(next);
  };

  return (
    <div className="space-y-6 text-start">
      <PageHeader title="حصص اليوم" description="حضّر الطلاب، وشوف مين باقي، وأنهِ الحصة من مكان واحد." actions={<CashPaymentButton />} />

      <div className="flex items-end gap-2">
        <DatePicker className="sm:max-w-xs" label="اليوم" value={date} onValueChange={changeDay} />
        {date !== academyToday() && <Button variant="ghost" onClick={() => changeDay(academyToday())}>ارجع لليوم</Button>}
      </div>

      {failed ? (
        <ErrorState onRetry={() => void load()} />
      ) : !sessions ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={<CalendarDays size={28} aria-hidden />}
          title="ما فيه حصص في هذا اليوم"
          description="الحصص تطلع هنا من الجدول الأسبوعي أو من صفحة الشعبة."
          action={<Can permission="sessions.view"><Link href="/staff/schedule" className={buttonClasses('secondary', 'sm')}>الجدول الأسبوعي</Link></Can>}
        />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {sessions.map((session) => (
            <li key={session.id}>
              <SessionCard session={session} onOpen={() => setOpenId(session.id)} onChanged={() => void load()} />
            </li>
          ))}
        </ul>
      )}

      <SessionAttendanceModal sessionId={openId} onClose={() => setOpenId(null)} onChanged={() => void load()} />
    </div>
  );
}

function SessionCard({ session, onOpen, onChanged }: { session: TodaySession; onOpen: () => void; onChanged: () => void }) {
  const status = SESSION_STATUS[session.status];
  const missing = session.unrecorded;

  return (
    <Card padding="sm" className="flex h-full flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="truncate text-base font-bold text-fg">{session.title}</h2>
          <p className="text-sm text-fg-muted">
            {session.class?.name ?? 'بدون شعبة'}
            {session.class?.course && ` · ${session.class.course.title}`}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
            <span className="flex items-center gap-1"><Clock size={14} aria-hidden />{formatTime(session.starts_at)}{session.ends_at && ` – ${formatTime(session.ends_at)}`}</span>
            {session.classroom && <span className="flex items-center gap-1"><MapPin size={14} aria-hidden />{session.classroom.name}</span>}
            {session.class?.teacher_name && <span>{session.class.teacher_name}</span>}
          </p>
        </div>
        <Badge variant={status.variant}>{status.label}</Badge>
      </div>

      <AttendanceSummary summary={session.summary} />

      {missing.length > 0 && (
        <p className="text-sm text-fg">
          <span className="font-semibold">للحين ما انسجّل: </span>
          {missing.slice(0, 3).map((s) => s.name ?? s.student_code).join('، ')}
          {missing.length > 3 && ` و${formatNumber(missing.length - 3)} غيرهم`}
        </p>
      )}
      {!session.window.open && session.window.message && <p className="text-xs text-fg-muted">{session.window.message}</p>}

      <div className="mt-auto flex flex-wrap gap-2 border-t border-border-subtle pt-4">
        {session.window.open && session.attendance_mode !== 'manual' && (
          <Can permission={['attendance.scan', 'attendance.record']}>
            <Link href={`/staff/attendance/scan/${session.id}`} className={buttonClasses('primary', 'sm')}>
              <QrCode size={14} aria-hidden /> امسح
            </Link>
          </Can>
        )}
        <Button size="sm" variant={session.window.open && session.attendance_mode === 'manual' ? 'primary' : 'secondary'} icon={<UserCheck size={14} aria-hidden />} onClick={onOpen}>
          كشف الحضور
        </Button>
        {session.class && session.status !== 'cancelled' && (
          <Can permission={['homework_checks.record', 'offline_scores.record', 'offline_assessments.manage']}>
            <Link href={`/staff/offline/assessments?class=${session.class.id}&session=${session.id}`} className={buttonClasses('ghost', 'sm')}>
              <ClipboardCheck size={14} aria-hidden /> الواجب والاختبار
            </Link>
          </Can>
        )}
        <SessionActions session={session} unrecorded={session.summary.unrecorded} onChanged={onChanged} />
      </div>
    </Card>
  );
}
