'use client';

import React from 'react';
import { Modal } from '../../../components/ui/modal';
import { Button } from '../../../components/ui/button';
import { CredentialItem, IssueCredentialResponse } from '../../../lib/credentials-api';
import type { Student } from '../../../types';

import { DatePicker } from '../../../components/ui/date-picker';
const REPLACEMENT_REASONS = [
  'الطالب اشترى جهاز جديد',
  'الجهاز القديم خربان',
  'الجهاز ضاع أو انسرق',
  'تحديث نظام وتغيّرت بصمة الجهاز',
  'ولي الأمر طلب',
];

export interface IssueCredentialModalProps {
  isOpen: boolean;
  onClose: () => void;
  student: Student | null;
  expiresAt: string;
  onExpiresAtChange: (val: string) => void;
  onConfirm: () => Promise<void>;
  isLoading: boolean;
  issuedResult: IssueCredentialResponse | null;
  onCopyCode: (code: string) => void;
  onSendWhatsApp?: () => Promise<void>;
  sendingWhatsApp?: boolean;
  whatsAppStatus?: { tone: 'success' | 'danger'; text: string } | null;
}

export const IssueCredentialModal: React.FC<IssueCredentialModalProps> = ({
  isOpen,
  onClose,
  student,
  expiresAt,
  onExpiresAtChange,
  onConfirm,
  isLoading,
  issuedResult,
  onCopyCode,
  onSendWhatsApp,
  sendingWhatsApp = false,
  whatsAppStatus = null,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !isLoading && onClose()}
      title="كود دخول جديد للطالب"
      subtitle={`بنطلّع كود دخول للطالب: ${student?.user?.name || ''}`}
      size="md"
      footer={
        !issuedResult && (
          <div className="flex items-center justify-end gap-3 w-full">
            <Button variant="ghost" onClick={onClose} disabled={isLoading}>
              إلغاء
            </Button>
            <Button variant="primary" onClick={onConfirm} isLoading={isLoading}>
              طلّع الكود
            </Button>
          </div>
        )
      }
    >
      <div className="space-y-4 py-2 text-start">
        {issuedResult ? (
          <div className="space-y-4 text-center">
            <div className="p-4 rounded-md bg-success-subtle border border-success/30 text-success">
              <h4 className="font-bold text-sm">طلع كود الدخول!</h4>
              <p className="text-xs text-fg-muted mt-1">
                الطالب يقدر يدخل بالكود هذا الحين، وينربط بجهازه.
              </p>
            </div>

            <div className="p-4 rounded-md border border-border bg-surface-raised space-y-2">
              <span className="text-xs text-fg-muted block">كود الدخول:</span>
              <div className="font-mono text-2xl font-bold text-primary tracking-widest">
                {issuedResult.credential.credential_code}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onCopyCode(issuedResult.credential.credential_code)}
                >
                  انسخ الكود
                </Button>
                {onSendWhatsApp && student?.user?.phone && (
                  <Button
                    variant="secondary"
                    size="sm"
                    isLoading={sendingWhatsApp}
                    onClick={() => void onSendWhatsApp()}
                  >
                    إرسال الكود للطالب على واتساب
                  </Button>
                )}
              </div>
              {whatsAppStatus && (
                <p
                  className={`text-xs font-medium ${
                    whatsAppStatus.tone === 'success' ? 'text-success' : 'text-danger'
                  }`}
                >
                  {whatsAppStatus.text}
                </p>
              )}
            </div>

            <Button variant="primary" className="w-full" onClick={onClose}>
              تم
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <DatePicker
              label="تاريخ انتهاء الصلاحية (اختياري)"
              value={expiresAt}
              onChange={(e) => onExpiresAtChange(e.target.value)}
              helperText="خلّه فاضي والكود يشتغل طول الفصل الدراسي" />
            <p className="text-xs text-fg-muted leading-relaxed">
              انتبه: الكود الجديد يوقف أي كود قديم للطالب، عشان ما يدخل من أكثر من جهاز.
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
};

export interface ReplaceDeviceModalProps {
  cred: CredentialItem | null;
  isOpen: boolean;
  onClose: () => void;
  replaceReason: string;
  onReplaceReasonChange: (val: string) => void;
  onConfirm: () => Promise<void>;
  isLoading: boolean;
}

export const ReplaceDeviceModal: React.FC<ReplaceDeviceModalProps> = ({
  cred,
  isOpen,
  onClose,
  replaceReason,
  onReplaceReasonChange,
  onConfirm,
  isLoading,
}) => {
  if (!cred) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !isLoading && onClose()}
      title="تغيير الجهاز"
      subtitle={`بنفك ربط الجهاز الحالي عن الكود ${cred.credential_code}. الجهاز الجديد بينربط أول ما يدخل الطالب.`}
      size="md"
      footer={
        <div className="flex items-center justify-end gap-3 w-full">
          <Button variant="ghost" onClick={onClose} disabled={isLoading}>
            إلغاء
          </Button>
          <Button
            variant="primary"
            onClick={onConfirm}
            isLoading={isLoading}
            disabled={!replaceReason.trim()}
          >
            أكّد التغيير
          </Button>
        </div>
      }
    >
      <div className="space-y-4 py-2 text-start">
        <div>
          <label className="text-xs font-semibold text-fg block mb-2">
            سبب تغيير الجهاز:
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {REPLACEMENT_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onReplaceReasonChange(r)}
                className={`text-xs px-2.5 py-1 rounded-md border transition-colors ${
                  replaceReason === r
                    ? 'border-primary bg-primary-subtle text-primary'
                    : 'border-border bg-surface text-fg-muted hover:border-primary/50'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <textarea
            className="w-full h-20 rounded-sm border border-border bg-surface px-3 py-2 text-xs text-fg placeholder:text-fg-subtle focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary resize-none"
            placeholder="اكتب السبب..."
            value={replaceReason}
            onChange={(e) => onReplaceReasonChange(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  );
};

export interface RevokeCredentialModalProps {
  cred: CredentialItem | null;
  isOpen: boolean;
  onClose: () => void;
  revokeReason: string;
  onRevokeReasonChange: (val: string) => void;
  onConfirm: () => Promise<void>;
  isLoading: boolean;
}

export const RevokeCredentialModal: React.FC<RevokeCredentialModalProps> = ({
  cred,
  isOpen,
  onClose,
  revokeReason,
  onRevokeReasonChange,
  onConfirm,
  isLoading,
}) => {
  if (!cred) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !isLoading && onClose()}
      title="وقّف كود الدخول"
      subtitle={`بنوقف الكود: ${cred.credential_code} ومحد بيقدر يدخل فيه`}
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
            disabled={!revokeReason.trim()}
          >
            أكّد الإيقاف
          </Button>
        </div>
      }
    >
      <div className="space-y-4 py-2 text-start">
        <div>
          <label className="text-xs font-semibold text-fg block mb-1.5">
            سبب الإيقاف:
          </label>
          <textarea aria-label="سبب الإيقاف:"
            className="w-full h-24 rounded-sm border border-border bg-surface px-3 py-2 text-xs text-fg placeholder:text-fg-subtle focus:border-danger focus:outline-none focus:ring-1 focus:ring-danger resize-none"
            placeholder="وش السبب؟ (تخرّج، إلغاء اشتراك، نشاط مشبوه...)"
            value={revokeReason}
            onChange={(e) => onRevokeReasonChange(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  );
};

