'use client';

import { useTenantKind } from '../../../hooks/useTenantKind';
import React from 'react';
import { Modal } from '../../../components/ui/modal';
import { Button } from '../../../components/ui/button';
import { PaymentRequestItem } from '../../../lib/billing-api';
import { currencyLabel } from '../../../lib/dialect';

const REJECTION_PRESETS = [
  'الإيصال مو واضح أو ما ينقرا',
  'المبلغ المحوّل ما يطابق سعر الباقة',
  'الرقم المرجعي مكرر أو مو موجود في كشف الحساب',
  'اسم اللي حوّل ما يطابق بيانات الطالب',
  'الإيصال قديم',
];

export interface PaymentApprovalModalProps {
  payment: PaymentRequestItem | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  isLoading: boolean;
}

export const PaymentApprovalModal: React.FC<PaymentApprovalModalProps> = ({
  payment,
  isOpen,
  onClose,
  onConfirm,
  isLoading,
}) => {
  const kind = useTenantKind();
  if (!payment) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="تعتمد التحويل وتفعّل الباقة؟"
      subtitle={kind.t('حساب الطالب بيترقّى وكل صلاحيات الباقة بتتفعّل على طول.')}
      size="md"
      footer={
        <div className="flex items-center justify-end gap-3 w-full">
          <Button variant="ghost" onClick={onClose} disabled={isLoading}>
            إلغاء
          </Button>
          <Button variant="primary" onClick={onConfirm} isLoading={isLoading}>
            اعتمد وفعّل الباقة
          </Button>
        </div>
      }
    >
      <div className="space-y-4 py-2 text-sm text-fg-muted">
        <div className="p-3.5 rounded-sm border border-border bg-surface-raised space-y-2">
          <div className="flex justify-between">
            <span className="text-fg-muted">{kind.t('الطالب:')}</span>
            <span className="text-fg font-semibold">{payment.student?.user?.name || kind.t('طالب مسجل')}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-fg-muted">الباقة:</span>
            <span className="text-primary font-semibold">{payment.package?.name || 'باقة الاشتراك'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-fg-muted">المبلغ المدفوع:</span>
            <span className="text-success font-bold font-mono">
              {payment.amount} {currencyLabel(payment.currency)}
            </span>
          </div>
        </div>

        <p className="text-xs text-fg-muted leading-relaxed">
          لما تضغط تأكيد:
          <br />
          ١. المعاملة بتصير <strong className="text-success">معتمدة</strong>.
          <br />
          {kind.t('٢. بينفتح للطالب اشتراك نشط.')}
          <br />
          ٣. صلاحيات الباقة بتتفعّل له على طول.
        </p>
      </div>
    </Modal>
  );
};

export interface PaymentRejectionModalProps {
  payment: PaymentRequestItem | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  isLoading: boolean;
  rejectionReason: string;
  onReasonChange: (reason: string) => void;
}

export const PaymentRejectionModal: React.FC<PaymentRejectionModalProps> = ({
  payment,
  isOpen,
  onClose,
  onConfirm,
  isLoading,
  rejectionReason,
  onReasonChange,
}) => {
  const kind = useTenantKind();
  if (!payment) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="رفض التحويل"
      subtitle={kind.t('اكتب سبب الرفض بوضوح عشان يوصل للطالب ويصحّح الإيصال.')}
      size="md"
      footer={
        <div className="flex items-center justify-end gap-3 w-full">
          <Button variant="ghost" onClick={onClose} disabled={isLoading}>
            إلغاء
          </Button>
          <Button
            variant="danger"
            onClick={onConfirm}
            isLoading={isLoading}
            disabled={!rejectionReason.trim()}
          >
            أكّد الرفض
          </Button>
        </div>
      }
    >
      <div className="space-y-4 py-2 text-start">
        <div>
          <label className="text-xs font-semibold text-fg block mb-2">
            أسباب شائعة (اضغط واختار):
          </label>
          <div className="flex flex-wrap gap-1.5">
            {REJECTION_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onReasonChange(kind.t(preset))}
                className={`text-xs px-2.5 py-1.5 rounded-lg border transition-all ${
                  rejectionReason === preset
                    ? 'border-primary bg-primary-subtle text-primary-subtle-fg font-medium'
                    : 'border-border bg-surface text-fg-muted hover:border-primary/50 hover:text-fg'
                }`}
              >
                {kind.t(preset)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-fg block mb-1.5">
            {kind.t('سبب الرفض (يشوفه الطالب):')}
          </label>
          <textarea aria-label={kind.t('سبب الرفض (يشوفه الطالب):')}
            className="w-full h-24 rounded-sm border border-border bg-surface px-3 py-2 text-xs text-fg placeholder:text-fg-subtle focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary resize-none"
            placeholder="اكتب السبب بالتفصيل..."
            value={rejectionReason}
            onChange={(e) => onReasonChange(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  );
};

