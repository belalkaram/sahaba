'use client';

import { useCallback, useEffect, useState } from 'react';
import { PageLink } from '../../components/guards/PageLink';
import { Card } from '../../components/ui/card';
import { ErrorState } from '../../components/ui/error-state';
import { Skeleton } from '../../components/ui/skeleton';
import { adminApi } from '../../lib/admin-api';
import { formatRelative } from '../../lib/format';
import { actorName, type AuditRow } from '../audit/audit-types';

/** The last recorded actions. Render it only when `admin.audit` is open: the request needs the same permission. */
export function ActivityCard() {
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    adminApi.getAuditLogs({ per_page: 6 }).then((d) => setRows(d.audit_logs ?? [])).catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  return (
    <Card padding="sm" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-fg">آخر العمليات</h2>
        <PageLink page="admin.audit" href="/admin/audit" className="text-sm font-semibold text-primary hover:underline">سجل التدقيق</PageLink>
      </div>
      {failed ? (
        <ErrorState title="ما قدرنا نجيب السجل" description="جرّب مرة ثانية." onRetry={load} className="min-h-[160px]" />
      ) : !rows ? (
        <Skeleton className="h-40 w-full" />
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-fg-muted">ما فيه عمليات جديدة.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((log) => (
            <li key={log.id} className="space-y-1 rounded-md border border-border bg-surface-sunken p-3">
              <p className="text-sm text-fg">
                <b>{actorName(log)}</b> {log.action_label}
                {log.entity_name && <b>: {log.entity_name}</b>}
              </p>
              <p className="text-xs text-fg-muted">{formatRelative(log.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
