'use client';

import { Can } from '../../../components/guards/Can';
import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ReceiptText, Upload } from 'lucide-react';
import { PageHeader } from '../../../components/ui/page-header';
import { Card, CardHeader } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Modal } from '../../../components/ui/modal';
import { FileUpload } from '../../../components/ui/file-upload';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { Forbidden } from '../../../components/ui/forbidden';
import { useToast } from '../../../components/ui/toast';
import { ApiError } from '../../../lib/api-client';
import { formatDate, formatNumber } from '../../../lib/format';
import {
  platformPlansApi,
  type PlatformInvoiceRecord,
  type PlatformInvoiceStatus,
  type TenantPlanRecord,
} from '../../../features/platform-plans/api';

const INVOICE_BADGE: Record<PlatformInvoiceStatus, { label: string; variant: 'warning' | 'info' | 'success' | 'neutral' }> = {
  pending: { label: 'بانتظار الدفع', variant: 'warning' },
  submitted: { label: 'قيد مراجعة المنصة', variant: 'info' },
  paid: { label: 'مدفوعة', variant: 'success' },
  void: { label: 'ملغاة', variant: 'neutral' },
};

/**
 * SEG-6 / SEG-9 (ADR-012 §5): tenant owner view of their platform plan & invoices,
 * with transfer proof upload.
 */
export default function AdminPlatformPlanPage() {
  const toast = useToast();
  const [state, setState] = useState<'loading' | 'ready' | 'forbidden' | 'error'>('loading');
  const [plan, setPlan] = useState<TenantPlanRecord | null>(null);
  const [invoices, setInvoices] = useState<PlatformInvoiceRecord[]>([]);
  const [uploadingFor, setUploadingFor] = useState<PlatformInvoiceRecord | null>(null);
  const [proof, setProof] = useState<File | null>(null);
  const [reference, setReference] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const res = await platformPlansApi.getMyTenantPlan();
      setPlan(res.plan);
      setInvoices(res.invoices);
      setState('ready');
    } catch (err) {
      setState(err instanceof ApiError && err.status === 403 ? 'forbidden' : 'error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadingFor || !proof) {
      toast.warning('ارفع صورة أو ملف إيصال التحويل أولاً');
      return;
    }
    setSending(true);
    try {
      await platformPlansApi.submitTenantInvoiceProof(uploadingFor.id, proof, reference);
      toast.success('تم رفع إيصال السداد', 'ستراجعه إدارة المنصة وتحدّث حالة الفاتورة.');
      setUploadingFor(null);
      setProof(null);
      setReference('');
      void load();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نرفع الإيصال');
    } finally {
      setSending(false);
    }
  };

  if (state === 'forbidden') return <Forbidden />;
  if (state === 'error') return <ErrorState onRetry={() => void load()} />;

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title="خطة المنصة والفواتير"
        subtitle="تفاصيل اشتراك مساحتك في المنصة وفواتير السداد وإيصالات التحويل."
      />

      {plan?.status === 'past_due' && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger-subtle p-4 text-danger">
          <AlertTriangle size={20} className="mt-0.5 shrink-0" aria-hidden />
          <div className="space-y-1 text-sm">
            <p className="font-bold">فاتورة المنصة متأخرة عن السداد</p>
            <p className="text-xs leading-relaxed">
              إضافة مشتركين أو محتوى جديد متوقفة مؤقتاً حتى سداد الفاتورة المفتوحة. طلابك ومشتركوك الحاليون يحتفظون بكامل وصولهم بدون انقطاع.
            </p>
          </div>
        </div>
      )}

      <Card className="p-5">
        <CardHeader title="الخطة الحالية" description="تحددها إدارة المنصة حسب اتفاقك." />
        {state === 'loading' ? (
          <div className="h-20 animate-pulse rounded-lg bg-surface-muted" />
        ) : !plan ? (
          <p className="text-sm text-fg-muted">لا توجد خطة مفوّترة حالياً على حسابك.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-2">
            <div>
              <p className="text-xs text-fg-muted">نظام الفوترة</p>
              <p className="text-base font-bold text-fg">
                {plan.billing_cycle === 'lifetime' ? 'دفعة واحدة (مدى الحياة)' : 'اشتراك شهري'}
              </p>
            </div>
            <div>
              <p className="text-xs text-fg-muted">القيمة</p>
              <p className="text-base font-bold text-primary">
                {formatNumber(Number(plan.amount))} {plan.currency}
              </p>
            </div>
            <div>
              <p className="text-xs text-fg-muted">الحالة</p>
              <Badge variant={plan.status === 'active' ? 'success' : plan.status === 'past_due' ? 'danger' : 'neutral'}>
                {plan.status === 'active' ? 'نشط' : plan.status === 'past_due' ? 'متأخر السداد' : 'ملغي'}
              </Badge>
            </div>
          </div>
        )}
      </Card>

      <Card className="p-5 space-y-4">
        <CardHeader title="فواتير المنصة" description="ارفع إيصال التحويل لأي فاتورة مفتوحة." />
        {state === 'loading' ? (
          <div className="h-32 animate-pulse rounded-lg bg-surface-muted" />
        ) : invoices.length === 0 ? (
          <EmptyState compact icon={<ReceiptText size={22} aria-hidden />} title="لا توجد فواتير" description="ستظهر الفواتير هنا فور إصدارها." />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {invoices.map((inv) => {
              const st = INVOICE_BADGE[inv.status] ?? INVOICE_BADGE.pending;
              const canUpload = inv.status === 'pending' || inv.status === 'submitted';
              return (
                <li key={inv.id} className="flex flex-col gap-3 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-fg">
                        {formatNumber(Number(inv.amount))} {inv.currency}
                      </p>
                      <Badge variant={st.variant} size="sm">
                        {st.label}
                      </Badge>
                    </div>
                    <p className="text-xs text-fg-muted">
                      الفترة: {formatDate(inv.period_start)}
                      {inv.period_end ? ` إلى ${formatDate(inv.period_end)}` : ' (مدى الحياة)'} · الاستحقاق: {formatDate(inv.due_at)}
                    </p>
                    {inv.review_note && <p className="text-xs text-danger">ملاحظة المراجعة: {inv.review_note}</p>}
                  </div>
                  {canUpload && (
                    <Can permission="platform_plan.pay"><Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        setUploadingFor(inv);
                        setProof(null);
                        setReference(inv.reference ?? '');
                      }}
                      className="inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Upload size={14} aria-hidden /> {inv.status === 'submitted' ? 'تحديث الإيصال' : 'رفع إيصال السداد'}
                    </Button></Can>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Modal
        isOpen={Boolean(uploadingFor)}
        onClose={() => !sending && setUploadingFor(null)}
        title="رفع إيصال سداد فاتورة المنصة"
        size="md"
      >
        <form onSubmit={handleSubmitProof} className="space-y-4">
          <Input
            label="رقم المرجع / العملية (اختياري)"
            placeholder="مثال: TRF-123456"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
          <FileUpload
            label="صورة أو ملف الإيصال (JPG/PNG/WebP/PDF حتى 5MB) *"
            accept=".jpg,.jpeg,.png,.webp,.pdf"
            maxSizeMB={5}
            selectedFile={proof}
            onFileSelect={(file) => setProof(file)}
            onClear={() => setProof(null)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setUploadingFor(null)} disabled={sending}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" isLoading={sending}>
              إرسال الإيصال
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
