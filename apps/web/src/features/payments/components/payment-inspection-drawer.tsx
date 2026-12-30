'use client';

import { useTenantKind } from '../../../hooks/useTenantKind';
import React from 'react';
import { Drawer } from '../../../components/ui/drawer';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import { billingApi, PaymentRequestItem } from '../../../lib/billing-api';
import { FileTextIcon } from '../../../components/icons';

import { formatDateTime } from '../../../lib/format';
import { ProtectedImage } from '../../../components/ui/protected-image';
import { ProtectedFileLink } from '../../../components/ui/protected-file-link';
import { currencyLabel } from '../../../lib/dialect';
export interface PaymentInspectionDrawerProps {
  payment: PaymentRequestItem | null;
  isOpen: boolean;
  onClose: () => void;
  onApprove?: (payment: PaymentRequestItem) => void;
  onReject?: (payment: PaymentRequestItem) => void;
  getMethodLabel: (method: string) => string;
  readOnly?: boolean;
}

export const PaymentInspectionDrawer: React.FC<PaymentInspectionDrawerProps> = ({
  payment,
  isOpen,
  onClose,
  onApprove,
  onReject,
  getMethodLabel,
  readOnly = false,
}) => {
  const kind = useTenantKind();
  if (!payment) return null;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <Badge variant="success">انعتمدت وتفعّلت</Badge>;
      case 'rejected':
        return <Badge variant="danger">مرفوضة</Badge>;
      case 'pending':
      default:
        return <Badge variant="warning">تحت المراجعة</Badge>;
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="تفاصيل التحويل"
      subtitle={`معاملة رقم #${payment.id.slice(0, 12)} — ${payment.package?.name ?? 'باقة الاشتراك'}`}
      width="lg"
    >
      <div className="space-y-6 text-start">
        {/* Status & Highlights */}
        <div className="p-4 rounded-md border border-border bg-surface-raised flex items-center justify-between">
          <div>
            <div className="text-xs text-fg-muted">حالة الدفع</div>
            <div className="mt-1">{getStatusBadge(payment.status)}</div>
          </div>
          <div className="text-end">
            <div className="text-xs text-fg-muted">المبلغ</div>
            <div className="text-xl font-bold text-primary font-mono mt-0.5">
              {payment.amount} {currencyLabel(payment.currency)}
            </div>
          </div>
        </div>

        {/* Student & Package Summary Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-md border border-border bg-surface space-y-2">
            <h4 className="text-xs font-bold text-fg-muted uppercase tracking-wider">
              {kind.t('بيانات الطالب')}
            </h4>
            <div className="text-sm font-semibold text-fg">
              {payment.student?.user?.name || kind.t('طالب مسجل')}
            </div>
            <div className="text-xs text-fg-muted">
              البريد: {payment.student?.user?.email || 'مو مسجّل'}
            </div>
            <div className="text-xs text-fg-muted">
              الهاتف: {payment.student?.user?.phone || payment.sender_phone || 'مو مسجّل'}
            </div>
          </div>

          <div className="p-4 rounded-md border border-border bg-surface space-y-2">
            <h4 className="text-xs font-bold text-fg-muted uppercase tracking-wider">
              تفاصيل الباقة
            </h4>
            <div className="text-sm font-semibold text-fg">
              {payment.package?.name || 'باقة اشتراك شهري'}
            </div>
            <div className="text-xs text-fg-muted font-mono">
              كود الباقة: {payment.package?.code || 'PKG-BASIC'}
            </div>
            <div className="text-xs text-primary">
              الاشتراك يفتح كل الدروس والاختبارات اللي في الباقة
            </div>
          </div>
        </div>

        {/* Transfer & Proof Information */}
        <div className="p-4 rounded-md border border-border bg-surface space-y-3">
          <h4 className="text-xs font-bold text-fg-muted uppercase tracking-wider">
            بيانات الإيصال
          </h4>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-fg-muted">طريقة التحويل:</span>{' '}
              <span className="text-fg font-medium">
                {getMethodLabel(payment.payment_method)}
              </span>
            </div>
            <div>
              <span className="text-fg-muted">الرقم المرجعي:</span>{' '}
              <span className="text-fg font-mono font-medium">
                {payment.reference_code || 'مو متوفر'}
              </span>
            </div>
            <div>
              <span className="text-fg-muted">جوال اللي حوّل:</span>{' '}
              <span className="text-fg font-mono">
                {payment.sender_phone || 'مو مسجّل'}
              </span>
            </div>
            <div>
              <span className="text-fg-muted">تاريخ الإرسال:</span>{' '}
              <span className="text-fg">
                {payment.submitted_at
                  ? formatDateTime(payment.submitted_at)
                  : 'قبل شوي'}
              </span>
            </div>
          </div>

          {/* Receipt Preview Box */}
          <div className="mt-4 pt-3 border-t border-border">
            <div className="text-xs text-fg-muted mb-2">الإيصال المرفق:</div>
            {payment.proof_path ? (
              <div className="rounded-sm overflow-hidden border border-border bg-surface-sunken p-2">
                <ProtectedImage
                    url={billingApi.getPaymentProofUrl(payment.id)}
                    alt="إيصال التحويل"
                    className="max-h-64 mx-auto object-contain rounded-xs"
                    fallback={<p className="text-center text-sm text-fg-muted">الإيصال ملف وليس صورة، افتحه من الرابط تحت.</p>}
                  />
                <div className="mt-2 text-center">
                  <ProtectedFileLink url={billingApi.getPaymentProofUrl(payment.id)} className="text-xs text-primary hover:underline">
                    افتح الإيصال في نافذة جديدة
                  </ProtectedFileLink>
                </div>
              </div>
            ) : payment.proof_url ? (
              <div className="rounded-sm overflow-hidden border border-border bg-surface-sunken p-2">
                <img
                  src={payment.proof_url}
                  alt="إيصال التحويل"
                  className="max-h-64 mx-auto object-contain rounded-xs"
                />
              </div>
            ) : (
              <div className="p-6 rounded-sm border border-dashed border-border bg-surface-sunken text-center">
                <FileTextIcon size={32} className="text-fg-subtle mx-auto mb-2" />
                <p className="text-xs text-fg-muted">
                  {kind.t('الطالب ما رفع صورة للإيصال (الاعتماد على الرقم المرجعي).')}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Rejection Note */}
        {payment.status === 'rejected' && payment.rejection_reason && (
          <div className="p-4 rounded-md border border-danger/30 bg-danger-subtle/30 space-y-1">
            <div className="text-xs font-bold text-danger">سبب الرفض:</div>
            <div className="text-xs text-fg">{payment.rejection_reason}</div>
            {payment.reviewed_at && (
              <div className="text-xs text-fg-muted mt-1">
                انرفض في: {formatDateTime(payment.reviewed_at)}
              </div>
            )}
          </div>
        )}

        {/* Reviewer Note */}
        {payment.status === 'approved' && payment.reviewer && (
          <div className="p-4 rounded-md border border-success/30 bg-success-subtle/30 space-y-1">
            <div className="text-xs font-bold text-success">بيانات الاعتماد:</div>
            <div className="text-xs text-fg">
              اعتمد التحويل وفعّل الاشتراك: {payment.reviewer.name || 'المعلم'}
            </div>
          </div>
        )}

        {/* Action Buttons in Drawer */}
        {payment.status === 'pending' && readOnly && (
          <div className="p-3 rounded-md border border-warning/30 bg-warning-subtle text-xs text-warning">
            المعلم أو المساعد اللي يسمح له هو اللي يعتمد هذي الدفعة. هنا تتابعها للاطلاع بس.
          </div>
        )}
        {payment.status === 'pending' && !readOnly && onApprove && onReject && (
          <div className="flex items-center gap-3 pt-4 border-t border-border">
            <Button
              variant="primary"
              className="flex-1"
              onClick={() => onApprove(payment)}
            >
              اعتمد وفعّل الاشتراك
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={() => onReject(payment)}
            >
              ارفض التحويل
            </Button>
          </div>
        )}
      </div>
    </Drawer>
  );
};

