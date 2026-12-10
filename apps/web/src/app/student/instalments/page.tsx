'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, ReceiptText, Upload } from 'lucide-react';
import { PageHeader } from '../../../components/ui/page-header';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Select } from '../../../components/ui/select';
import { Modal } from '../../../components/ui/modal';
import { FileUpload } from '../../../components/ui/file-upload';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { useToast } from '../../../components/ui/toast';
import { billingApi, type InstalmentItem } from '../../../lib/billing-api';
import { formatDate, formatNumber } from '../../../lib/format';

/**
 * SEG-7 / SEG-9 (ADR-012 §7): learner's instalment schedule + pay overdue/pending instalment.
 */
export default function StudentInstalmentsPage() {
  const toast = useToast();
  const [items, setItems] = useState<InstalmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const [paying, setPaying] = useState<InstalmentItem | null>(null);
  const [method, setMethod] = useState<'bank_transfer' | 'instapay' | 'cash'>('bank_transfer');
  const [reference, setReference] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      setItems(await billingApi.getMyInstalments());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePayInstalment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paying) return;
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append('instalment_id', paying.id);
      form.append('payment_method', method);
      if (reference.trim()) form.append('reference_code', reference.trim());
      if (senderPhone.trim()) form.append('sender_phone', senderPhone.trim());
      if (proof) form.append('proof', proof);

      await billingApi.submitPaymentRequest(form);
      toast.success('تم إرسال إيصال القسط', 'بمجرد اعتماد الدفع سيتم تحديث حالة القسط وتفعيل وصولك.');
      setPaying(null);
      setReference('');
      setSenderPhone('');
      setProof(null);
      void load();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نرسل طلب دفع القسط');
    } finally {
      setSubmitting(false);
    }
  };

  const hasOverdue = items.some((i) => i.overdue && i.status !== 'paid');

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title="أقساطي"
        subtitle="تابع جدول أقساطك الشهرية ومواعيد الاستحقاق، وارفع إيصال السداد مباشرة."
      />

      {hasOverdue && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger-subtle p-4 text-danger">
          <AlertTriangle size={20} className="mt-0.5 shrink-0" aria-hidden />
          <div className="space-y-1 text-sm">
            <p className="font-bold">يوجد قسط متأخر عن السداد</p>
            <p className="text-xs">سداد القسط المتأخر يعيد تفعيل وصولك للمحتوى تلقائياً فور اعتماد الإيصال.</p>
          </div>
        </div>
      )}

      {failed ? (
        <ErrorState onRetry={() => void load()} />
      ) : loading ? (
        <div className="h-40 animate-pulse rounded-xl bg-surface-muted" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ReceiptText size={24} aria-hidden />}
          title="لا توجد أقساط مسجّلة"
          description="عند الاشتراك في باقة تدعم التقسيط، ستظهر جميع الأقساط ومواعيدها هنا."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const isPaid = item.status === 'paid';
            const isOverdue = !isPaid && item.overdue;
            return (
              <Card key={item.id} className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-fg">
                      {item.package || 'باقة'} — القسط {formatNumber(item.sequence)} من {formatNumber(item.total)}
                    </p>
                    {isPaid ? (
                      <Badge variant="success" size="sm" icon={<CheckCircle2 size={12} aria-hidden />}>
                        مدفوع
                      </Badge>
                    ) : isOverdue ? (
                      <Badge variant="danger" size="sm" icon={<AlertTriangle size={12} aria-hidden />}>
                        متأخر
                      </Badge>
                    ) : (
                      <Badge variant="warning" size="sm" icon={<Clock size={12} aria-hidden />}>
                        مستحق
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-primary">
                    {formatNumber(item.amount)} {item.currency}
                  </p>
                  <p className="text-xs text-fg-muted">
                    تاريخ الاستحقاق: {formatDate(item.due_at)} · مهلة السماح: {formatNumber(item.grace_days)} أيام
                    {item.paid_at ? ` · سُدّد في: ${formatDate(item.paid_at)}` : ''}
                  </p>
                </div>

                {!isPaid && (
                  <Button
                    size="sm"
                    variant={isOverdue ? 'danger' : 'primary'}
                    onClick={() => setPaying(item)}
                    className="inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Upload size={14} aria-hidden /> دفع هذا القسط
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(paying)}
        onClose={() => !submitting && setPaying(null)}
        title={paying ? `سداد القسط ${formatNumber(paying.sequence)} من ${formatNumber(paying.total)}` : 'سداد القسط'}
        size="md"
      >
        <form onSubmit={handlePayInstalment} className="space-y-4">
          {paying && (
            <div className="rounded-lg border border-border bg-surface-raised p-3 text-sm">
              المبلغ المطلوب:{' '}
              <span className="font-bold text-primary">
                {formatNumber(paying.amount)} {paying.currency}
              </span>
            </div>
          )}
          <Select
            label="وسيلة الدفع"
            options={[
              { value: 'bank_transfer', label: 'تحويل بنكي' },
              { value: 'instapay', label: 'InstaPay' },
              { value: 'cash', label: 'نقدي' },
            ]}
            value={method}
            onChange={(e) => setMethod(e.target.value as 'bank_transfer' | 'instapay' | 'cash')}
          />
          <Input label="رقم المرجع (اختياري)" value={reference} onChange={(e) => setReference(e.target.value)} />
          <Input label="رقم جوال المحوّل (اختياري)" value={senderPhone} onChange={(e) => setSenderPhone(e.target.value)} />
          <FileUpload
            label="صورة أو ملف إيصال التحويل"
            accept=".jpg,.jpeg,.png,.webp,.pdf"
            maxSizeMB={5}
            selectedFile={proof}
            onFileSelect={(file) => setProof(file)}
            onClear={() => setProof(null)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setPaying(null)} disabled={submitting}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" isLoading={submitting}>
              إرسال الإيصال
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
