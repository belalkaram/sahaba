'use client';

import React from 'react';
import { Wallet } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Card } from '../../components/ui/card';
import { EmptyState } from '../../components/ui/empty-state';
import { ErrorState } from '../../components/ui/error-state';
import { Skeleton } from '../../components/ui/skeleton';
import { followUpApi } from '../../lib/follow-up-api';
import { formatCurrency, formatDate, formatNumber } from '../../lib/format';
import { ParentContacts } from './parent-contacts';
import { useFollowUp } from './use-follow-up';

/** Subscriptions that ended (or are about to) without a renewal, and unpaid instalments. */
export function DuesTab() {
  const { data, failed, retry } = useFollowUp(followUpApi.dues);
  if (failed) return <ErrorState onRetry={retry} />;
  if (!data) return <Skeleton className="h-48 w-full" />;

  return (
    <div className="space-y-3">
      <p className="text-sm text-fg-muted">
        الاشتراكات اللي انتهت خلال آخر {formatNumber(data.overdue_window_days)} يوم وما تجدّدت، واللي بتنتهي خلال {formatNumber(data.due_soon_days)} أيام، والأقساط اللي ما اندفعت.
      </p>
      {data.dues.length === 0 ? (
        <EmptyState icon={<Wallet size={24} aria-hidden />} title="ما فيه مستحقات" description="كل طلابك مسددين." />
      ) : (
        <Card padding="none">
          <ul className="divide-y divide-border-subtle">
            {data.dues.map((d) => (
              <li key={`${d.kind}-${d.id}`} className="grid gap-3 px-5 py-4 md:grid-cols-3">
                <div>
                  <p className="font-bold text-fg">{d.student_name ?? d.student_code}</p>
                  <p className="text-sm text-fg-muted">{d.kind === 'instalment' ? 'قسط من باقة' : 'تجديد باقة'} «{d.package ?? '—'}»</p>
                </div>
                <div className="space-y-1.5">
                  <p className="font-bold text-fg tabular">{formatCurrency(d.amount, d.currency)}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge size="sm" variant={d.status === 'overdue' ? 'danger' : 'warning'}>
                      {d.status === 'overdue' ? 'متأخر من' : 'موعده'} {formatDate(d.due_at)}
                    </Badge>
                    {d.payment_under_review && <Badge size="sm" variant="info">عنده دفعة قيد المراجعة</Badge>}
                  </div>
                </div>
                <ParentContacts parents={d.parents} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
