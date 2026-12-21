'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, History } from 'lucide-react';
import { Card } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { DatePicker } from '../../components/ui/date-picker';
import { EmptyState } from '../../components/ui/empty-state';
import { ErrorState } from '../../components/ui/error-state';
import { Forbidden } from '../../components/ui/forbidden';
import { Pagination } from '../../components/ui/pagination';
import { Select } from '../../components/ui/select';
import { TableSkeleton } from '../../components/ui/skeleton';
import { ApiError } from '../../lib/api-client';
import { formatDateTime, formatNumber } from '../../lib/format';
import { actorName, type AuditPage, type AuditQuery, type AuditRow } from './audit-types';

export type { AuditPage, AuditQuery } from './audit-types';

type LoadState = 'loading' | 'ready' | 'forbidden' | 'error';
const NO_FILTERS = { group: '', from: '', to: '' };

/** The audit log as sentences: who did what, to whom, and when. Shared by tenant and platform consoles. */
export function AuditLogView({ load }: { load: (params: AuditQuery) => Promise<AuditPage> }) {
  const [state, setState] = useState<LoadState>('loading');
  const [data, setData] = useState<AuditPage | null>(null);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);

  const fetchPage = useCallback(async () => {
    setState('loading');
    try {
      setData(await load({ group: filters.group || undefined, from: filters.from || undefined, to: filters.to || undefined, page, per_page: 25 }));
      setState('ready');
    } catch (err) {
      setState(err instanceof ApiError && err.status === 403 ? 'forbidden' : 'error');
    }
  }, [load, filters, page]);

  useEffect(() => {
    fetchPage();
  }, [fetchPage]);

  if (state === 'forbidden') return <Forbidden description="ما عندك صلاحية تشوف سجل التدقيق." />;

  const change = (patch: Partial<typeof NO_FILTERS>) => {
    setPage(1);
    setFilters((f) => ({ ...f, ...patch }));
  };
  const filtered = Object.values(filters).some(Boolean);
  const totalPages = data?.pagination.last_page ?? 1;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3 lg:max-w-3xl">
        <Select
          label="الموضوع"
          value={filters.group}
          onChange={(e) => change({ group: e.target.value })}
          options={[{ value: '', label: 'كل المواضيع' }, ...(data?.groups ?? []).map((g) => ({ value: g.key, label: g.label }))]}
        />
        <DatePicker label="من تاريخ" value={filters.from} max={filters.to || undefined} onValueChange={(from) => change({ from })} />
        <DatePicker label="إلى تاريخ" value={filters.to} min={filters.from || undefined} onValueChange={(to) => change({ to })} />
      </div>
      {filtered && (
        <Button variant="link" size="sm" onClick={() => change(NO_FILTERS)}>
          امسح الفلاتر
        </Button>
      )}

      {state === 'error' ? (
        <ErrorState onRetry={fetchPage} />
      ) : state === 'loading' ? (
        <Card>
          <TableSkeleton rows={6} cols={2} />
        </Card>
      ) : !data || data.audit_logs.length === 0 ? (
        <EmptyState
          icon={<History size={24} strokeWidth={1.75} aria-hidden />}
          title="ما فيه سجلات"
          description={filtered ? 'ما صار شي يطابق هذي الفلاتر.' : 'أول ما يصير شي مهم في مؤسستك بيطلع لك هنا.'}
        />
      ) : (
        <Card padding="none">
          <ul className="divide-y divide-border-subtle">
            {data.audit_logs.map((row) => (
              <AuditEntry key={row.id} row={row} />
            ))}
          </ul>
        </Card>
      )}

      {totalPages > 1 && <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />}
      {data && <p className="text-xs text-fg-subtle">إجمالي السجلات: {formatNumber(data.pagination.total)}</p>}
    </div>
  );
}

function AuditEntry({ row }: { row: AuditRow }) {
  const summary = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-relaxed text-fg">
          <b>{actorName(row)}</b> {row.action_label}
          {row.entity_name && <b>: {row.entity_name}</b>}
        </span>
        <span className="mt-0.5 block text-xs text-fg-muted">{formatDateTime(row.created_at)}</span>
      </span>
      {row.group_label && <Badge size="sm">{row.group_label}</Badge>}
    </>
  );

  if (row.details.length === 0) return <li className="flex flex-wrap items-center gap-3 px-5 py-3.5">{summary}</li>;

  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-5 py-3.5 transition-colors hover:bg-surface-muted">
          {summary}
          <ChevronDown size={16} className="shrink-0 text-fg-muted transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <dl className="grid gap-x-6 gap-y-2 bg-surface-muted px-5 py-3 text-sm sm:grid-cols-2">
          {row.details.map((item) => (
            <div key={item.label} className="flex gap-2">
              <dt className="text-fg-muted">{item.label}:</dt>
              <dd className="min-w-0 break-words font-medium text-fg">{item.value}</dd>
            </div>
          ))}
        </dl>
      </details>
    </li>
  );
}
