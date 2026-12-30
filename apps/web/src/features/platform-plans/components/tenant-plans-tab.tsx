'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Settings2 } from 'lucide-react';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Select } from '../../../components/ui/select';
import { Textarea } from '../../../components/ui/textarea';
import { Modal } from '../../../components/ui/modal';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { Pagination } from '../../../components/ui/pagination';
import { useToast } from '../../../components/ui/toast';
import { formatDate, formatNumber } from '../../../lib/format';
import { platformPlansApi, type PlatformBillingCycle, type TenantWithPlanRow } from '../api';
import { defaultCurrency } from '../../../lib/dialect';

const PLAN_STATUS_BADGE: Record<string, { label: string; variant: 'success' | 'danger' | 'neutral' }> = {
  active: { label: 'نشط', variant: 'success' },
  past_due: { label: 'متأخر السداد', variant: 'danger' },
  cancelled: { label: 'ملغي', variant: 'neutral' },
};

const TENANT_TYPES: Record<string, string> = {
  organization: 'مؤسسة',
  individual_teacher: 'معلم مستقل',
  content_creator: 'صانع محتوى',
};

/** SEG-6 / SEG-9 (ADR-012 §5): per-tenant platform plan list and the set-plan form. */
export function TenantPlansTab() {
  const toast = useToast();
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
  const [currency, setCurrency] = useState<string>(defaultCurrency());
  const [graceDays, setGraceDays] = useState('7');
  const [startsAt, setStartsAt] = useState('');
  const [notes, setNotes] = useState('');
  const [savingPlan, setSavingPlan] = useState(false);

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

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const openEditPlan = (row: TenantWithPlanRow) => {
    setEditingTenant(row);
    setCycle(row.plan?.billing_cycle ?? 'monthly');
    setAmount(String(row.plan?.amount ?? 0));
    setCurrency(row.plan?.currency ?? defaultCurrency());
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
        currency: currency.trim().toUpperCase() || defaultCurrency(),
        // 0 is a real choice: no grace at all. Only an empty field means the usual 7.
        grace_days: graceDays.trim() === '' ? 7 : Number(graceDays),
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

  return (
    <>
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
    </>
  );
}
