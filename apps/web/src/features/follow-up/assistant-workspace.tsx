'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, CreditCard, GraduationCap, PhoneCall, QrCode, UserX, Wallet } from 'lucide-react';
import { buttonClasses } from '../../components/ui/button-styles';
import { Card } from '../../components/ui/card';
import { ErrorState } from '../../components/ui/error-state';
import { KpiCard } from '../../components/ui/kpi-card';
import { PageHeader } from '../../components/ui/page-header';
import { Skeleton } from '../../components/ui/skeleton';
import { Tabs } from '../../components/ui/tabs';
import { useAuth } from '../../context/auth-context';
import { useCan } from '../../hooks/useCan';
import { useOpenPage } from '../../hooks/use-page-access';
import { formatNumber } from '../../lib/format';
import { followUpApi, type FollowUpSummary } from '../../lib/follow-up-api';
import { ContactTab } from './contact-tab';
import { DuesTab } from './dues-tab';
import { GradesTab } from './grades-tab';

type Tab = 'contact' | 'grades' | 'dues';

/**
 * OD-52 — the assistant's whole job on one page: attendance, marks (numbers only), parents to call, payments to
 * review and money due. No course content, no exam papers, no manual grading: the system grades.
 */
export function AssistantWorkspace() {
  const { user, tenant } = useAuth();
  const canScan = useCan('attendance.scan');
  const isOpen = useOpenPage();
  const [tab, setTab] = useState<Tab>('contact');
  const [summary, setSummary] = useState<FollowUpSummary | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    followUpApi.summary().then(setSummary).catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const offline = tenant?.modules?.includes('offline') ?? false;
  const billing = tenant?.modules?.includes('billing') ?? false;

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title={`يا هلا ${user?.name ?? ''}، هذي مهامك اليوم`}
        subtitle="تابع حضور طلابك ودرجاتهم، وكلّم أهل اللي مستواه نازل، وراجع المدفوعات والمستحقات."
        actions={
          <div className="flex flex-wrap gap-2">
            {isOpen('staff.attendance') && canScan && (
              <Link href="/teacher/attendance" className={buttonClasses('primary')}>
                <QrCode size={16} aria-hidden />
                سجّل الحضور
              </Link>
            )}
            {isOpen('staff.payments') && summary?.can_review_payments && (
              <Link href="/teacher/payments" className={buttonClasses('secondary')}>
                <CreditCard size={16} aria-hidden />
                راجع المدفوعات ({formatNumber(summary.pending_payments)})
              </Link>
            )}
          </div>
        }
      />

      {failed ? (
        <ErrorState onRetry={load} />
      ) : !summary ? (
        <Skeleton className="h-28 w-full" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {offline && <KpiCard label="حصص اليوم" value={summary.sessions_today} hint={`حضر ${formatNumber(summary.present_today)} طالب`} icon={<CalendarCheck size={18} aria-hidden />} />}
            {offline && <KpiCard label="غايبين اليوم" value={summary.absent_today} tone={summary.absent_today ? 'danger' : 'neutral'} icon={<UserX size={18} aria-hidden />} />}
            <KpiCard label="لازم تكلّم أهلهم" value={summary.needs_contact} tone={summary.needs_contact ? 'warning' : 'success'} hint={`من ${formatNumber(summary.students)} طالب`} icon={<PhoneCall size={18} aria-hidden />} />
            {billing && <KpiCard label="دفعات تنتظر قبولك" value={summary.can_review_payments ? summary.pending_payments : null} tone="info" hint={summary.can_review_payments ? undefined : 'المعلم ما سمح لك للحين'} icon={<CreditCard size={18} aria-hidden />} />}
            {billing && <KpiCard label="مستحقات متأخرة" value={summary.overdue} tone={summary.overdue ? 'danger' : 'success'} hint={`${formatNumber(summary.due_soon)} قربت مواعيدها`} icon={<Wallet size={18} aria-hidden />} />}
          </div>
          {billing && !summary.can_review_payments && (
            <Card variant="muted" padding="sm">
              <p className="text-sm text-fg">عشان تراجع المدفوعات وتقبلها، اطلب من المعلم يضيفك من صفحة «مراجعة المدفوعات» عنده.</p>
            </Card>
          )}
          {summary.students === 0 && (
            <Card variant="muted" padding="sm">
              <p className="text-sm text-fg">للحين ما فيه طلاب مسندين لك. اطلب من المعلم يضيفك مساعد في شعبته أو مادته.</p>
            </Card>
          )}
        </>
      )}

      <Tabs
        activeTab={tab}
        onChange={(id) => setTab(id as Tab)}
        tabs={[
          { id: 'contact', label: 'تواصل مع الأهل', icon: <PhoneCall size={16} aria-hidden />, badge: summary?.needs_contact || undefined },
          { id: 'grades', label: 'درجات الواجبات والاختبارات', icon: <GraduationCap size={16} aria-hidden /> },
          ...(billing ? [{ id: 'dues', label: 'المستحقات', icon: <Wallet size={16} aria-hidden />, badge: summary?.overdue || undefined }] : []),
        ]}
      />
      {tab === 'contact' && <ContactTab />}
      {tab === 'grades' && <GradesTab />}
      {tab === 'dues' && <DuesTab />}
    </div>
  );
}
