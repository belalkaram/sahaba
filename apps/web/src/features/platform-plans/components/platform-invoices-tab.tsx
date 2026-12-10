'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Eye, ReceiptText, RotateCcw } from 'lucide-react';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Textarea } from '../../../components/ui/textarea';
import { Modal } from '../../../components/ui/modal';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { Pagination } from '../../../components/ui/pagination';
import { useToast } from '../../../components/ui/toast';
import { formatDate, formatNumber } from '../../../lib/format';
import { platformPlansApi, type PlatformInvoiceRecord, type PlatformInvoiceStatus } from '../api';

const INVOICE_STATUS_BADGE: Record<PlatformInvoiceStatus, { label: string; variant: 'warning' | 'info' | 'success' | 'neutral' }> = {
  pending: { label: 'بانتظار الدفع', variant: 'warning' },
  submitted: { label: 'تم رفع الإيصال', variant: 'info' },
  paid: { label: 'مدفوعة', variant: 'success' },
  void: { label: 'ملغاة', variant: 'neutral' },
};

/** SEG-6 / SEG-9 (ADR-012 §5): platform invoices — proof review, confirm payment, return to the tenant. */
export function PlatformInvoicesTab() {
  const toast = useToast();
  // Invoices tab state
  const [invoiceStatus, setInvoiceStatus] = useState<PlatformInvoiceStatus | ''>('submitted');
  const [invoicesPage, setInvoicesPage] = useState(1);
  const [invoicesData, setInvoicesData] = useState<{ invoices: PlatformInvoiceRecord[]; lastPage: number; total: number } | null>(null);
  const [invoicesFailed, setInvoicesFailed] = useState(false);
  const [returningInvoice, setReturningInvoice] = useState<PlatformInvoiceRecord | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [busyInvoiceId, setBusyInvoiceId] = useState<string | null>(null);
  const [proofUrl, setProofUrl] = useState<string | null>(null);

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
    void loadInvoices();
  }, [loadInvoices]);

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
    <>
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
    </>
  );
}
