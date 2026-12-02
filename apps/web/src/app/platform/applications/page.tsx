'use client';

/**
 * F6 / OD-26 — organization sign-ups the platform team reviews before the tenant exists.
 * Approving creates the academy with the owner account the applicant chose; rejecting keeps the record
 * and frees the slug. Independent teachers do not appear here: they are activated at sign-up.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { PageHeader } from '../../../components/ui/page-header';
import { Tabs } from '../../../components/ui/tabs';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Modal } from '../../../components/ui/modal';
import { Textarea } from '../../../components/ui/textarea';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { Pagination } from '../../../components/ui/pagination';
import { useToast } from '../../../components/ui/toast';
import { ApiError } from '../../../lib/api-client';
import { formatDateTime } from '../../../lib/format';
import {
  organizationApplicationApi,
  type OrganizationApplication,
  type OrganizationApplicationStatus,
} from '../../../lib/organization-application-api';

const STATUS: Record<OrganizationApplicationStatus, { label: string; variant: 'warning' | 'success' | 'danger' }> = {
  pending: { label: 'بانتظار المراجعة', variant: 'warning' },
  approved: { label: 'تمت الموافقة', variant: 'success' },
  rejected: { label: 'مرفوض', variant: 'danger' },
};

const KIND: Record<string, string> = { center: 'مركز', academy: 'أكاديمية', school: 'مدرسة', institute: 'معهد' };
const SERVICE: Record<string, string> = { online: 'أونلاين', offline: 'حضوري' };

type Decision = { kind: 'approve' | 'reject'; item: OrganizationApplication } | null;

export default function PlatformApplicationsPage() {
  const toast = useToast();
  const [status, setStatus] = useState<OrganizationApplicationStatus>('pending');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: OrganizationApplication[]; pendingCount: number; total: number; lastPage: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [decision, setDecision] = useState<Decision>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    setData(null);
    try {
      setData(await organizationApplicationApi.list({ status, page }));
    } catch {
      setFailed(true);
    }
  }, [status, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async () => {
    if (!decision) return;
    if (decision.kind === 'reject' && !text.trim()) {
      toast.warning('اكتب سبب الرفض');
      return;
    }
    setBusy(true);
    try {
      if (decision.kind === 'approve') {
        await organizationApplicationApi.approve(decision.item.id, text.trim() || undefined);
        toast.success('اتعملت المؤسسة', `${decision.item.name} تقدر تدخل دلوقتي.`);
      } else {
        await organizationApplicationApi.reject(decision.item.id, text.trim());
        toast.success('اترفض الطلب');
      }
      setDecision(null);
      void load();
    } catch (err) {
      toast.danger('ما قدرنا نحفظ القرار', err instanceof ApiError ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="طلبات تسجيل المؤسسات"
        description="المؤسسات بتتراجع قبل ما تتعمل (OD-26). الموافقة بتعمل المؤسسة وحساب مديرها بالإيميل والباسورد اللي اختارهم. المدرس المنفرد بيتفعّل لوحده ومش بيظهر هنا."
      />
      <Tabs
        variant="underline"
        activeTab={status}
        onChange={(t) => {
          setStatus(t as OrganizationApplicationStatus);
          setPage(1);
        }}
        tabs={(Object.keys(STATUS) as OrganizationApplicationStatus[]).map((s) => ({
          id: s,
          label: s === 'pending' && data ? `${STATUS[s].label} (${data.pendingCount})` : STATUS[s].label,
        }))}
      />

      {failed ? (
        <ErrorState onRetry={() => void load()} />
      ) : !data ? (
        <div className="h-40 animate-pulse rounded-xl bg-surface-muted" aria-busy="true" />
      ) : data.items.length === 0 ? (
        <EmptyState title="مفيش طلبات هنا" description="أول ما مؤسسة تسجّل من صفحة التسجيل، طلبها بيظهر هنا." />
      ) : (
        <ul className="space-y-3">
          {data.items.map((a) => (
            <li key={a.id} className="space-y-3 rounded-xl border border-border bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-fg">{a.name}</p>
                  <p className="ltr-isolate text-xs text-fg-muted">{a.slug}</p>
                </div>
                <Badge variant={STATUS[a.status].variant}>{STATUS[a.status].label}</Badge>
              </div>
              <dl className="grid gap-3 text-sm sm:grid-cols-4">
                <Info label="النوع" value={KIND[a.organization_kind] ?? a.organization_kind} />
                <Info label="الخدمات" value={(a.services ?? []).map((s) => SERVICE[s] ?? s).join(' + ') || '—'} />
                <Info label="المدينة" value={a.city ?? '—'} />
                <Info label="المدير" value={a.admin_name} />
              </dl>
              <p className="text-sm text-fg-muted">
                <span className="ltr-isolate">{a.admin_email}</span>
                {a.admin_phone ? <> · <span className="ltr-isolate">{a.admin_phone}</span></> : null}
              </p>
              {a.status !== 'pending' && (
                <p className="text-sm text-fg-muted">
                  {a.reviewed_by_name ?? ''}
                  {a.reviewed_at ? ` · ${formatDateTime(a.reviewed_at)}` : ''}
                  {a.decision_note ? ` · ${a.decision_note}` : ''}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-fg-muted">
                <span>{formatDateTime(a.created_at)}</span>
                {a.status === 'pending' && (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="ghost" onClick={() => { setDecision({ kind: 'reject', item: a }); setText(''); }}>
                      رفض
                    </Button>
                    <Button size="sm" onClick={() => { setDecision({ kind: 'approve', item: a }); setText(''); }}>
                      موافقة وإنشاء المؤسسة
                    </Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {data && data.lastPage > 1 && (
        <Pagination currentPage={page} totalPages={data.lastPage} onPageChange={setPage} totalItems={data.total} pageSize={20} />
      )}

      <Modal
        isOpen={Boolean(decision)}
        onClose={() => !busy && setDecision(null)}
        title={decision?.kind === 'approve' ? 'الموافقة وإنشاء المؤسسة' : 'رفض الطلب'}
        subtitle={decision?.item.name}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDecision(null)} disabled={busy}>
              إلغاء
            </Button>
            <Button variant={decision?.kind === 'reject' ? 'danger' : 'primary'} onClick={() => void decide()} isLoading={busy}>
              {decision?.kind === 'approve' ? 'موافقة' : 'رفض الطلب'}
            </Button>
          </div>
        }
      >
        {decision?.kind === 'approve' ? (
          <Textarea label="ملاحظة (اختياري، للسجل)" rows={2} value={text} onChange={(e) => setText(e.target.value)} />
        ) : (
          <Textarea label="سبب الرفض" rows={3} value={text} onChange={(e) => setText(e.target.value)} required />
        )}
      </Modal>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="font-semibold text-fg">{value}</dd>
    </div>
  );
}
