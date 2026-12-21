'use client';

import React from 'react';
import { CircleCheck } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Card } from '../../components/ui/card';
import { EmptyState } from '../../components/ui/empty-state';
import { ErrorState } from '../../components/ui/error-state';
import { Skeleton } from '../../components/ui/skeleton';
import { followUpApi } from '../../lib/follow-up-api';
import { formatNumber, formatPercent } from '../../lib/format';
import { ParentContacts } from './parent-contacts';
import { useFollowUp } from './use-follow-up';

/** Students whose marks or attendance fell under the academy's limits, weakest first, with the parent to call. */
export function ContactTab() {
  const { data, failed, retry } = useFollowUp(followUpApi.needsContact);
  if (failed) return <ErrorState onRetry={retry} />;
  if (!data) return <Skeleton className="h-48 w-full" />;

  return (
    <div className="space-y-3">
      <p className="text-sm text-fg-muted">
        يطلع هنا كل طالب متوسط درجاته أقل من {formatPercent(data.thresholds.score_below)} أو حضوره أقل من {formatPercent(data.thresholds.attendance_below)}.
      </p>
      {data.students.length === 0 ? (
        <EmptyState icon={<CircleCheck size={24} aria-hidden />} title="كل طلابك تمام" description="ما فيه أحد يحتاج تكلّم أهله الحين." />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {data.students.map((s) => (
            <li key={s.student_id}>
              <Card className="h-full space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-fg">{s.student_name ?? '—'}</h3>
                    <p className="ltr-isolate text-xs text-fg-muted">{s.student_code}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {s.reasons.includes('low_score') && <Badge size="sm" variant="danger">درجات ضعيفة</Badge>}
                    {s.reasons.includes('low_attendance') && <Badge size="sm" variant="warning">غياب كثير</Badge>}
                  </div>
                </div>
                <p className="text-sm text-fg">
                  متوسط الدرجات: <b>{s.average === null ? 'ما فيه درجات' : formatPercent(s.average, 1)}</b>
                  {s.grades_count > 0 && <span className="text-fg-muted"> (من {formatNumber(s.grades_count)} تقييم)</span>}
                  <span className="mx-2 text-fg-subtle">·</span>
                  الحضور: <b>{s.attendance_rate === null ? 'ما انسجّل' : formatPercent(s.attendance_rate, 1)}</b>
                  {s.absences > 0 && <span className="text-fg-muted"> (غاب {formatNumber(s.absences)})</span>}
                </p>
                <div className="border-t border-border-subtle pt-3">
                  <ParentContacts parents={s.parents} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
