'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Eye, ReceiptText, RotateCcw, Settings2 } from 'lucide-react';
import { PageHeader } from '../../../components/ui/page-header';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Select } from '../../../components/ui/select';
import { Textarea } from '../../../components/ui/textarea';
import { Modal } from '../../../components/ui/modal';
import { Tabs } from '../../../components/ui/tabs';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { Pagination } from '../../../components/ui/pagination';
import { useToast } from '../../../components/ui/toast';
import { formatDate, formatNumber } from '../../../lib/format';
import {
  platformPlansApi,
  type PlatformBillingCycle,
  type PlatformInvoiceRecord,
  type PlatformInvoiceStatus,
  type TenantWithPlanRow,
} from '../../../features/platform-plans/api';

const PLAN_STATUS_BADGE: Record<string, { label: string; variant: 'success' | 'danger' | 'neutral' }> = {
  active: { label: 'نشط', variant: 'success' },
  past_due: { label: 'متأخر السداد', variant: 'danger' },
  cancelled: { label: 'ملغي', variant: 'neutral' },
};

const INVOICE_STATUS_BADGE: Record<PlatformInvoiceStatus, { label: string; variant: 'warning' | 'info' | 'success' | 'neutral' }> = {
  pending: { label: 'بانتظار الدفع', variant: 'warning' },
  submitted: { label: 'تم رفع الإيصال', variant: 'info' },
  paid: { label: 'مدفوعة', variant: 'success' },
  void: { label: 'ملغاة', variant: 'neutral' },
};

const TENANT_TYPES: Record<string, string> = {
  organization: 'مؤسسة',
  individual_teacher: 'معلم مستقل',
  content_creator: 'صانع محتوى',
};

/**
 * SEG-6 / SEG-9 (ADR-012 §5): super admin console for per-tenant platform plans
 * (monthly / lifetime) and platform invoice verification.
 */
export default function PlatformPlansPage() {
  const toast = useToast();
  const [tab, setTab] = useState<'plans' | 'invoices'>('plans');

  // Plans tab state
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [plansPage, setPlansPage] = useState(1);
  const [plansData, setPlansData] = useState<{ tenants: TenantWithPlanRow[]; lastPage: number; total: number } | null>(null);
  const [plansFailed, setPlansFailed] = useState(false);

  // Edit plan modal
  const [editingTenant, setEditingTenant] = useState<TenantWithPlanRow | null>(null);
  const [cycle, setCycle] = useState<PlatformBillingCycle>('monthly');
  const [amount, setAmount] = useState('0');
  const [currency, setCurrency] = useState('SAR');
  const [graceDays, setGraceDays] = useState('7');
  const [startsAt, setStartsAt] = useState('');
  const [notes, setNotes] = useState('');
  const [savingPlan, setSavingPlan] = useState(false);

  // Invoices tab state
  const [invoiceStatus, setInvoiceStatus] = useState<PlatformInvoiceStatus | ''>('submitted');
  const [invoicesPage, setInvoicesPage] = useState(1);
  const [invoicesData, setInvoicesData] = useState<{ invoices: PlatformInvoiceRecord[]; lastPage: number; total: number } | null>(null);
  const [invoicesFailed, setInvoicesFailed] = useState(false);
  const [returningInvoice, setReturningInvoice] = useState<PlatformInvoiceRecord | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [busyInvoiceId, setBusyInvoiceId] = useState<string | null>(null);
  const [proofUrl, setProofUrl] = useState<string | null>(null);

  const loadPlans = useCallback(async () => {
    setPlansFailed(false);
    try {
      const res = await platformPlansApi.listPlans({
        search: search.trim() || undefined,
        type: typeFilter || undefined,
        page: plansPage,
      });
      setPlansData({ tenants: res.tenants, lastPage: res.lastPage, total: res.total });
    } catch {
      setPlansFailed(true);
    }
  }, [search, typeFilter, plansPage]);

  const loadInvoices = useCallback(async () => {
    setInvoicesFailed(false);
    try {
      const res = await platformPlansApi.listInvoices({ status: invoiceStatus, page: invoicesPage });
      setInvoicesData({ invoices: res.invoices, lastPage: res.lastPage, total: res.total });
    } catch {
      setInvoicesFailed(true);
    }
  }, [invoiceStatus, invoicesPage]);

  useEffect(() => {
    if (tab === 'plans') void loadPlans();
    else void loadInvoices();
  }, [tab, loadPlans, loadInvoices]);

  const openEditPlan = (row: TenantWithPlanRow) => {
    setEditingTenant(row);
    setCycle(row.plan?.billing_cycle ?? 'monthly');
    setAmount(String(row.plan?.amount ?? 0));
    setCurrency(row.plan?.currency ?? 'SAR');
    setGraceDays(String(row.plan?.grace_days ?? 7));
    setStartsAt(row.plan?.starts_at?.slice(0, 10) ?? new Date().toISOString().slice(0, 10));
    setNotes(row.plan?.notes ?? '');
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTenant) return;
    setSavingPlan(true);
    try {
      await platformPlansApi.setTenantPlan(editingTenant.id, {
        billing_cycle: cycle,
        amount: Number(amount) || 0,
        currency: currency.trim().toUpperCase() || 'SAR',
        grace_days: Number(graceDays) || 7,
        starts_at: startsAt || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success('تم حفظ خطة المشترك بنجاح');
      setEditingTenant(null);
      void loadPlans();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نحفظ خطة المشترك');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleViewProof = async (invoiceId: string) => {
    try {
      const blob = await platformPlansApi.invoiceProofBlob(invoiceId);
      setProofUrl(URL.createObjectURL(blob));
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نفتح إيصال التحويل');
    }
  };

  const handleMarkPaid = async (inv: PlatformInvoiceRecord) => {
    setBusyInvoiceId(inv.id);
    try {
      await platformPlansApi.markInvoicePaid(inv.id);
      toast.success('تم تأكيد سداد الفاتورة');
      void loadInvoices();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نأكد سداد الفاتورة');
    } finally {
      setBusyInvoiceId(null);
    }
  };

  const handleReturnInvoice = async () => {
    if (!returningInvoice || !returnReason.trim()) {
      toast.warning('اكتب سبب إرجاع الفاتورة');
      return;
    }
    setBusyInvoiceId(returningInvoice.id);
    try {
      await platformPlansApi.returnInvoice(returningInvoice.id, returnReason.trim());
      toast.success('تم إرجاع الفاتورة للمشترك');
      setReturningInvoice(null);
      setReturnReason('');
      void loadInvoices();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نرجّع الفاتورة');
    } finally {
      setBusyInvoiceId(null);
    }
  };

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title="خطط وفواتير المنصة"
        description="تحديد باقة كل مشترك (شهري أو دفعة واحدة / مدى الحياة) ومراجعة إيصالات سداد فواتير المنصة (ADR-012 §5)."
        breadcrumbs={[{ label: 'لوحة المنصة', href: '/platform/dashboard' }, { label: 'خطط وفواتير المنصة' }]}
      />

      <Tabs
        variant="underline"
        activeTab={tab}
        onChange={(t) => setTab(t as 'plans' | 'invoices')}
        tabs={[
          { id: 'plans', label: 'خطط المشتركين' },
          { id: 'invoices', label: 'فواتير المنصة' },
        ]}
      />

      {tab === 'plans' ? (
        <div className="space-y-4">
          <Card className="p-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Input
                label="بحث بالاسم أو المعرف"
                placeholder="ابحث عن مشترك…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPlansPage(1);
                }}
              />
            </div>
            <div className="w-full sm:w-52">
              <Select
                label="النوع"
                options={[
                  { value: '', label: 'الكل' },
                  { value: 'organization', label: 'مؤسسة' },
                  { value: 'individual_teacher', label: 'معلم مستقل' },
                  { value: 'content_creator', label: 'صانع محتوى' },
                ]}
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPlansPage(1);
                }}
              />
            </div>
          </Card>

          {plansFailed ? (
            <ErrorState onRetry={() => void loadPlans()} />
          ) : !plansData ? (
            <div className="h-40 animate-pulse rounded-xl bg-surface-muted" aria-busy="true" />
          ) : plansData.tenants.length === 0 ? (
            <EmptyState title="لا يوجد مشتركون" description="جرّب تغيير كلمات البحث أو الفلتر." />
          ) : (
            <div className="space-y-3">
              {plansData.tenants.map((row) => {
                const statusInfo = row.plan ? PLAN_STATUS_BADGE[row.plan.status] ?? PLAN_STATUS_BADGE.active : null;
                return (
                  <Card key={row.id} className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-fg">{row.name}</p>
                        <Badge variant="neutral" size="sm">
                          {TENANT_TYPES[row.type] ?? row.type}
                        </Badge>
                        {statusInfo && (
                          <Badge variant={statusInfo.variant} size="sm">
                            {statusInfo.label}
                          </Badge>
                        )}
                        {row.open_invoices > 0 && (
                          <Badge variant="warning" size="sm">
                            {formatNumber(row.open_invoices)} فاتورة مفتوحة
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-fg-muted">
                        <span className="ltr-isolate">{row.slug}</span> · المقاعد: {formatNumber(row.seat_quota)}
                      </p>
                      <p className="text-sm text-fg">
                        {row.plan ? (
                          <>
                            <span className="font-semibold text-primary">
                              {formatNumber(Number(row.plan.amount))} {row.plan.currency}
                            </span>{' '}
                            — {row.plan.billing_cycle === 'lifetime' ? 'دفعة واحدة (مدى الحياة)' : 'شهرياً'}
                            {row.plan.next_due_at && (
                              <span className="text-xs text-fg-muted"> · الاستحقاق القادم: {formatDate(row.plan.next_due_at)}</span>
                            )}
                          </>
                        ) : (
                          <span className="text-fg-muted">غير مُفوّتر بعد (بدون خطة)</span>
                        )}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => openEditPlan(row)} className="inline-flex items-center gap-1.5 shrink-0">
                      <Settings2 size={14} aria-hidden /> {row.plan ? 'تعديل الخطة' : 'تعيين خطة'}
                    </Button>
                  </Card>
                );
              })}
              {plansData.lastPage > 1 && (
                <Pagination currentPage={plansPage} totalPages={plansData.lastPage} onPageChange={setPlansPage} />
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {([
              { id: 'submitted', label: 'بانتظار المراجعة' },
              { id: 'pending', label: 'غير مسددة' },
              { id: 'paid', label: 'مدفوعة' },
              { id: '', label: 'الكل' },
            ] as const).map((f) => (
              <Button
                key={f.id || 'all'}
                size="sm"
                variant={invoiceStatus === f.id ? 'primary' : 'outline'}
                onClick={() => {
                  setInvoiceStatus(f.id);
                  setInvoicesPage(1);
                }}
              >
                {f.label}
              </Button>
            ))}
          </div>

          {invoicesFailed ? (
            <ErrorState onRetry={() => void loadInvoices()} />
          ) : !invoicesData ? (
            <div className="h-40 animate-pulse rounded-xl bg-surface-muted" aria-busy="true" />
          ) : invoicesData.invoices.length === 0 ? (
            <EmptyState
              icon={<ReceiptText size={24} aria-hidden />}
              title="لا توجد فواتير في هذه الحالة"
              description="ستظهر فواتير المنصة وإيصالات المشتركين هنا."
            />
          ) : (
            <div className="space-y-3">
              {invoicesData.invoices.map((inv) => {
                const st = INVOICE_STATUS_BADGE[inv.status] ?? INVOICE_STATUS_BADGE.pending;
                const isOpen = inv.status === 'pending' || inv.status === 'submitted';
                return (
                  <Card key={inv.id} className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-fg">{inv.tenant?.name ?? inv.tenant_id}</p>
                        <Badge variant={st.variant} size="sm">
                          {st.label}
                        </Badge>
                      </div>
                      <p className="text-sm font-semibold text-primary">
                        {formatNumber(Number(inv.amount))} {inv.currency}
                      </p>
                      <p className="text-xs text-fg-muted">
                        الفترة: {formatDate(inv.period_start)}
                        {inv.period_end ? ` إلى ${formatDate(inv.period_end)}` : ' (مدى الحياة)'} · الاستحقاق: {formatDate(inv.due_at)}
                        {inv.reference ? ` · مرجع: ${inv.reference}` : ''}
                      </p>
                      {inv.review_note && <p className="text-xs text-danger">ملاحظة: {inv.review_note}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {inv.proof_path && (
                        <Button size="sm" variant="outline" onClick={() => void handleViewProof(inv.id)} className="inline-flex items-center gap-1">
                          <Eye size={14} aria-hidden /> الإيصال
                        </Button>
                      )}
                      {isOpen && (
                        <>
                          <Button
                            size="sm"
                            variant="primary"
                            isLoading={busyInvoiceId === inv.id}
                            onClick={() => void handleMarkPaid(inv)}
                            className="inline-flex items-center gap-1"
                          >
                            <CheckCircle2 size={14} aria-hidden /> تأكيد الدفع
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={busyInvoiceId === inv.id}
                            onClick={() => {
                              setReturningInvoice(inv);
                              setReturnReason('');
                            }}
                            className="inline-flex items-center gap-1"
                          >
                            <RotateCcw size={14} aria-hidden /> إرجاع
                          </Button>
                        </>
                      )}
                    </div>
                  </Card>
                );
              })}
              {invoicesData.lastPage > 1 && (
                <Pagination currentPage={invoicesPage} totalPages={invoicesData.lastPage} onPageChange={setInvoicesPage} />
              )}
            </div>
          )}
        </div>
      )}

      {/* Set Plan Modal */}
      <Modal
        isOpen={Boolean(editingTenant)}
        onClose={() => !savingPlan && setEditingTenant(null)}
        title={`خطة المشترك: ${editingTenant?.name ?? ''}`}
        size="md"
      >
        <form onSubmit={handleSavePlan} className="space-y-4">
          <Select
            label="نظام الفوترة"
            options={[
              { value: 'monthly', label: 'شهري (Monthly)' },
              { value: 'lifetime', label: 'دفعة واحدة / مدى الحياة (Lifetime)' },
            ]}
            value={cycle}
            onChange={(e) => setCycle(e.target.value as PlatformBillingCycle)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="المبلغ *"
              type="number"
              min="0"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <Input
              label="العملة"
              maxLength={3}
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="تاريخ البدء"
              type="date"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
            />
            <Input
              label="أيام السماح قبل التعليق"
              type="number"
              min="0"
              max="90"
              value={graceDays}
              onChange={(e) => setGraceDays(e.target.value)}
            />
          </div>
          <Textarea label="ملاحظات داخلية" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setEditingTenant(null)} disabled={savingPlan}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" isLoading={savingPlan}>
              حفظ الخطة
            </Button>
          </div>
        </form>
      </Modal>

      {/* Return Invoice Modal */}
      <Modal
        isOpen={Boolean(returningInvoice)}
        onClose={() => setReturningInvoice(null)}
        title="إرجاع الفاتورة للمشترك"
        size="sm"
      >
        <div className="space-y-4">
          <Textarea
            label="سبب الإرجاع *"
            rows={3}
            placeholder="مثال: الإيصال غير واضح أو المبلغ غير مطابق"
            value={returnReason}
            onChange={(e) => setReturnReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setReturningInvoice(null)}>
              إلغاء
            </Button>
            <Button variant="danger" onClick={() => void handleReturnInvoice()} isLoading={Boolean(busyInvoiceId)}>
              تأكيد الإرجاع
            </Button>
          </div>
        </div>
      </Modal>

      {/* Proof Preview Modal */}
      <Modal
        isOpen={Boolean(proofUrl)}
        onClose={() => {
          if (proofUrl) URL.revokeObjectURL(proofUrl);
          setProofUrl(null);
        }}
        title="إيصال التحويل"
        size="lg"
      >
        {proofUrl && (
          <div className="space-y-3">
            <img src={proofUrl} alt="إيصال التحويل" className="max-h-[70vh] w-full rounded-lg object-contain border border-border" />
            <div className="flex justify-end">
              <a href={proofUrl} target="_blank" rel="noreferrer" className="text-sm font-semibold text-primary hover:underline">
                فتح في نافذة جديدة
              </a>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
