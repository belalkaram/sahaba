'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CalendarDays, Users } from 'lucide-react';
import { Card } from '../../../../components/ui/card';
import { EmptyState } from '../../../../components/ui/empty-state';
import { ErrorState } from '../../../../components/ui/error-state';
import { PageHeader } from '../../../../components/ui/page-header';
import { Select } from '../../../../components/ui/select';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Tabs } from '../../../../components/ui/tabs';
import { SESSION_STATUS } from '../../../../features/attendance/labels';
import { HomeworkPanel } from '../../../../features/offline/homework-panel';
import { PaperTestsPanel } from '../../../../features/offline/paper-tests-panel';
import { useCan } from '../../../../hooks/useCan';
import { attendanceApi } from '../../../../lib/attendance-api';
import { formatDateTime } from '../../../../lib/format';
import { partial } from '../../../../lib/partial-failure';
import type { ClassSession, SchoolClass } from '../../../../types';

/** The session whose homework is marked first: the latest one that has started, otherwise the nearest coming one. */
function defaultSession(sessions: ClassSession[]): string {
  const now = Date.now();
  return (sessions.find((s) => s.starts_at && new Date(s.starts_at).getTime() <= now) ?? sessions[sessions.length - 1])?.id ?? '';
}

function PaperWork() {
  const params = useSearchParams();
  const canHomework = useCan('homework_checks.record');
  const canTests = useCan(['offline_scores.record', 'offline_assessments.manage']);
  const [classes, setClasses] = useState<SchoolClass[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [classId, setClassId] = useState(params.get('class') ?? '');
  const [sessions, setSessions] = useState<{ classId: string; items: ClassSession[] } | null>(null);
  const [sessionId, setSessionId] = useState(params.get('session') ?? '');
  const [tab, setTab] = useState(params.get('tab') === 'tests' || !canHomework ? 'tests' : 'homework');

  useEffect(() => {
    let stale = false;
    attendanceApi
      .getClasses({ status: 'active' })
      .then((list) => {
        if (stale) return;
        setClasses(list);
        setFailed(false);
        setClassId((id) => (list.some((c) => c.id === id) ? id : (list[0]?.id ?? '')));
      })
      .catch(() => !stale && setFailed(true));
    return () => {
      stale = true;
    };
  }, [attempt]);

  useEffect(() => {
    if (!classId) return;
    let stale = false;
    void attendanceApi
      .getSessions({ class_id: classId })
      .catch(partial([] as ClassSession[]))
      .then((list) => {
        if (stale) return;
        const items = list.filter((s) => s.status !== 'cancelled');
        setSessions({ classId, items });
        setSessionId((id) => (items.some((s) => s.id === id) ? id : defaultSession(items)));
      });
    return () => {
      stale = true;
    };
  }, [classId]);

  if (failed) return <ErrorState onRetry={() => setAttempt((n) => n + 1)} />;
  if (!classes) return <Skeleton className="h-64 w-full" />;
  if (classes.length === 0) {
    return <EmptyState icon={<Users size={28} aria-hidden />} title="ما فيه شعب عندك" description="أول ما تنربط بشعبة تقدر تتابع واجباتها واختباراتها الورقية." />;
  }

  const current = sessions?.classId === classId ? sessions.items : null;
  const tabs = [...(canHomework ? [{ id: 'homework', label: 'الواجبات' }] : []), ...(canTests ? [{ id: 'tests', label: 'الاختبارات' }] : [])];

  return (
    <>
      <Card padding="sm" className="grid gap-3 sm:grid-cols-2">
        <Select label="الشعبة" options={classes.map((c) => ({ value: c.id, label: c.course ? `${c.name} · ${c.course.title}` : c.name }))} value={classId} onValueChange={setClassId} />
        <Select
          label="الحصة"
          disabled={!current || current.length === 0}
          placeholder={current?.length === 0 ? 'ما فيه حصص' : 'اختار الحصة'}
          options={(current ?? []).map((s) => ({ value: s.id, label: `${s.title} · ${formatDateTime(s.starts_at)} · ${SESSION_STATUS[s.status].label}` }))}
          value={current ? sessionId : ''}
          onValueChange={setSessionId}
        />
      </Card>

      {tabs.length > 1 && <Tabs fullWidth tabs={tabs} activeTab={tab} onChange={setTab} />}

      {!current ? (
        <Skeleton className="h-64 w-full" />
      ) : tab === 'tests' ? (
        <PaperTestsPanel key={`${classId}|${sessionId}`} classId={classId} sessionId={sessionId || undefined} />
      ) : sessionId ? (
        <HomeworkPanel key={sessionId} classId={classId} sessionId={sessionId} />
      ) : (
        <EmptyState compact icon={<CalendarDays size={24} aria-hidden />} title="ما فيه حصص لهذه الشعبة" description="الواجب يتسجّل على حصة. جدول حصة للشعبة أول." />
      )}
    </>
  );
}

export default function PaperWorkPage() {
  return (
    <div className="space-y-6 text-start">
      <PageHeader title="الواجبات والاختبارات الورقية" description="علّم مين كتب واجبه، واكتب درجات الاختبارات الورقية على طول." />
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <PaperWork />
      </Suspense>
    </div>
  );
}
