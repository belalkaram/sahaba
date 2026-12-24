'use client';

/**
 * R7A — Teacher Payments Management Page
 * Modularized into features/payments/components (< 180 lines).
 */

import React, { useEffect, useState, useMemo } from 'react';
import { billingApi, PaymentRequestItem } from '../../../lib/billing-api';
import { Card } from '../../../components/ui/card';
import { PageHeader } from '../../../components/ui/page-header';
import { FilterBar } from '../../../components/ui/filter-bar';
import { Tabs } from '../../../components/ui/tabs';
import { Select } from '../../../components/ui/select';
import { PaymentStats } from '../../../features/payments/components/payment-stats';
import { PaymentTable } from '../../../features/payments/components/payment-table';
import { PaymentInspectionDrawer } from '../../../features/payments/components/payment-inspection-drawer';
import { PaymentApprovalModal, PaymentRejectionModal } from '../../../features/payments/components/payment-action-modals';
import { ReviewersPanel } from '../../../features/payments/payment-reviewers-panel';
import { useAuth } from '../../../context/auth-context';
import { useCan } from '../../../hooks/useCan';
import { ShieldCheck, X } from 'lucide-react';
import { CashPaymentButton } from '../../../features/offline/cash-payment-button';
import { useTenantKind } from '../../../hooks/useTenantKind';

export default function TeacherPaymentsPage() {
  const kind = useTenantKind();
  const [payments, setPayments] = useState<PaymentRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [methodFilter, setMethodFilter] = useState('all');

  const [inspectingPayment, setInspectingPayment] = useState<PaymentRequestItem | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // PAY-REV-2: the teacher (or an assistant the teacher allowed) approves and rejects package payments.
  const { user } = useAuth();
  const canApprove = useCan('payments.approve');
  const isTeacher = user?.staff?.staff_type === 'teacher';
  const [approving, setApproving] = useState<PaymentRequestItem | null>(null);
  const [rejecting, setRejecting] = useState<PaymentRequestItem | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [acting, setActing] = useState(false);

  const review = async (action: () => Promise<void>, ok: string, fail: string) => {
    setActing(true);
    try {
      await action();
      setFeedback({ type: 'success', text: ok });
      setApproving(null);
      setRejecting(null);
      setRejectionReason('');
      setInspectingPayment(null);
      await loadPayments();
    } catch {
      setFeedback({ type: 'error', text: fail });
    } finally {
      setActing(false);
    }
  };

  const loadPayments = async () => {
    try {
      const data = await billingApi.getPaymentRequests();
      setPayments(data);
    } catch {
      setFeedback({ type: 'error', text: 'ما قدرنا نحمّل طلبات الدفع.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPayments();
  }, []);

  const getMethodLabel = (method: string) => {
    switch (method) {
      case 'bank_transfer': return 'تحويل بنكي يدوي';
      case 'card': return 'بطاقة بنكية مدى / فيزا';
      case 'apple_pay': return 'Apple Pay';
      case 'cash': return 'كاش';
      default: return method || 'أخرى';
    }
  };

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (methodFilter !== 'all' && p.payment_method !== methodFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const studentName = p.student?.user?.name?.toLowerCase() || '';
        const refCode = p.reference_code?.toLowerCase() || '';
        const phone = p.sender_phone?.toLowerCase() || '';
        const pkgName = p.package?.name?.toLowerCase() || '';
        const id = p.id.toLowerCase();
        if (
          !studentName.includes(q) &&
          !refCode.includes(q) &&
          !phone.includes(q) &&
          !pkgName.includes(q) &&
          !id.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [payments, statusFilter, methodFilter, search]);

  return (
    <div className="space-y-6 text-start pb-12">
      <PageHeader
        title="مراجعة المدفوعات"
        description={canApprove ? kind.t('راجع تحويلات طلابك، واعتمدها أو ارفضها.') : kind.t('تابع تحويلات طلابك ودفعهم (للاطلاع بس).')}
        breadcrumbs={[
          { label: 'الرئيسية', href: '/teacher/dashboard' },
          { label: 'مراجعة المدفوعات' },
        ]}
        actions={<CashPaymentButton onRecorded={() => void loadPayments()} />}
      />

      {/* PAY-REV-2: who reviews package payments */}
      <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 flex items-start gap-3">
        <ShieldCheck size={20} className="text-primary-subtle-fg shrink-0 mt-0.5" />
        <div className="space-y-0.5 text-xs">
          <div className="font-bold text-fg">مين يعتمد الدفعات؟</div>
          <p className="text-fg-muted leading-relaxed">
            {canApprove
              ? kind.t('تقدر تعتمد أو ترفض دفعات الباقات اللي تخص موادك. أول ما تعتمد، اشتراك الطالب يتفعّل على طول.')
              : 'المعلم هو اللي يعتمد دفعات باقاته، أو المساعد اللي يسمح له. هنا تتابع حالتها للاطلاع بس.'}
          </p>
        </div>
      </div>

      {isTeacher && <ReviewersPanel job="payments" />}
      {isTeacher && <ReviewersPanel job="registrations" />}

      {feedback && (
        <div
          className={`p-3 rounded-lg text-xs font-semibold flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-success-subtle text-success-subtle-fg border border-success/30'
              : 'bg-danger-subtle text-danger-subtle-fg border border-danger/30'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-xs font-bold px-2" aria-label="إغلاق"><X size={16} strokeWidth={1.75} aria-hidden /></button>
        </div>
      )}

      <PaymentStats payments={payments} />

      <Card className="p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <Tabs
            tabs={[
              { id: 'all', label: 'الكل' },
              { id: 'pending', label: 'قيد المراجعة' },
              { id: 'approved', label: 'معتمدة' },
              { id: 'rejected', label: 'مرفوضة' },
            ]}
            activeTab={statusFilter}
            onChange={(tab) => setStatusFilter(tab as any)}
          />

          <FilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder={kind.t('دوّر باسم الطالب أو الرقم المرجعي أو الجوال...')}
            actions={
              <Select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                options={[
                  { value: 'all', label: 'كل طرق الدفع' },
                  { value: 'bank_transfer', label: 'تحويل بنكي' },
                  { value: 'card', label: 'بطاقة بنكية' },
                  { value: 'apple_pay', label: 'Apple Pay' },
                  { value: 'cash', label: 'نقدي' },
                ]}
              />
            }
          />
        </div>

        <PaymentTable
          payments={filteredPayments}
          loading={loading}
          onInspect={(p) => setInspectingPayment(p)}
          getMethodLabel={getMethodLabel}
          readOnly={!canApprove}
          onApprove={(p) => setApproving(p)}
          onReject={(p) => setRejecting(p)}
        />
      </Card>

      <PaymentInspectionDrawer
        payment={inspectingPayment}
        isOpen={Boolean(inspectingPayment)}
        onClose={() => setInspectingPayment(null)}
        getMethodLabel={getMethodLabel}
        readOnly={!canApprove}
        onApprove={(p) => setApproving(p)}
        onReject={(p) => setRejecting(p)}
      />

      <PaymentApprovalModal
        payment={approving}
        isOpen={Boolean(approving)}
        onClose={() => setApproving(null)}
        isLoading={acting}
        onConfirm={() =>
          review(() => billingApi.approvePayment(approving!.id), kind.t('انعتمد الدفع وتفعّل اشتراك الطالب.'), 'ما قدرنا نعتمد الدفع. جرّب مرة ثانية.')
        }
      />
      <PaymentRejectionModal
        payment={rejecting}
        isOpen={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        isLoading={acting}
        rejectionReason={rejectionReason}
        onReasonChange={setRejectionReason}
        onConfirm={() =>
          review(() => billingApi.rejectPayment(rejecting!.id, rejectionReason), kind.t('انرفض الطلب ووصل السبب للطالب.'), 'ما قدرنا نرفض الطلب. جرّب مرة ثانية.')
        }
      />
    </div>
  );
}
