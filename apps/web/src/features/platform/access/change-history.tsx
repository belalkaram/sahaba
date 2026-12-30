'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { DataState } from '../../../components/ui/data-state';
import { Pagination } from '../../../components/ui/pagination';
import { getErrorMessage } from '../../../lib/error-message';
import { formatDateTime } from '../../../lib/format';
import { accessPolicyApi, type HistoryItem, type Scope } from './api';

/** Mounted per scope and version, so it always starts from the first page. */
export function ChangeHistory({ scope, canRevert, onRevert }: { scope: Scope; canRevert: boolean; onRevert: (item: HistoryItem) => void }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Awaited<ReturnType<typeof accessPolicyApi.history>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { scope: kind, scope_key: key } = scope;

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await accessPolicyApi.history({ scope: kind, scope_key: key }, page));
    } catch (err) {
      setError(getErrorMessage(err, 'ما قدرنا نحمّل السجل'));
    }
  }, [kind, key, page]);
  useEffect(() => void load(), [load]);

  if (error) return <DataState state="error" message={error} onRetry={() => void load()} />;
  if (!data) return <DataState state="loading" />;
  if (data.changes.length === 0) return <p className="py-10 text-center text-sm text-fg-muted">للحين ما صار أي تغيير هنا.</p>;

  return (
    <div className="space-y-3">
      {data.changes.map((item) => (
        <article key={item.id} data-change={item.id} className="rounded-lg border border-border bg-surface p-4">
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-fg">{item.reason}</p>
              <p className="text-xs text-fg-muted">{item.actor} · {formatDateTime(item.created_at)}</p>
            </div>
            {item.reverts_id && <Badge size="sm">تراجع</Badge>}
            {canRevert && <Button variant="secondary" size="sm" icon={<RotateCcw size={14} aria-hidden />} onClick={() => onRevert(item)}>تراجع عنه</Button>}
          </div>
          <ul className="mt-3 space-y-1 text-sm text-fg-muted">
            {item.differences.map((d) => (
              <li key={`${d.section}${d.key}`}>{d.label}: كانت {describe(d.before)}، وصارت {describe(d.after)}</li>
            ))}
          </ul>
        </article>
      ))}
      <Pagination currentPage={data.pagination.current_page} totalPages={data.pagination.last_page} onPageChange={setPage} />
    </div>
  );
}

function describe(value: unknown): string {
  if (value === null || value === undefined) return 'حسب المستوى الأعلى';
  if (typeof value === 'boolean') return value ? 'مفتوحة' : 'مقفولة';
  if (typeof value === 'object') {
    const rule = value as { state?: string; until?: string };
    return (rule.state === 'closed' ? 'مقفولة' : 'مفتوحة') + (rule.until ? ` حتى ${formatDateTime(rule.until)}` : '');
  }
  return `«${String(value)}»`;
}
