'use client';

import React, { useEffect, useState } from 'react';
import { UserCheck, UserMinus, UserPlus } from 'lucide-react';
import { ApiError } from '../../lib/api-client';
import { Card } from '../../components/ui/card';
import { Select } from '../../components/ui/select';
import { buttonClasses } from '../../components/ui/button-styles';
import { paymentReviewersApi, type PaymentReviewers } from './payment-reviewers-api';

function describeError(err: unknown, fallback: string): string {
  if (!(err instanceof ApiError)) return fallback;
  const firstField = Object.values(err.details ?? {})[0];
  if (Array.isArray(firstField) && typeof firstField[0] === 'string') return firstField[0];
  return fallback;
}

/**
 * PAY-REV-2: the teacher chooses which assistants may approve or reject the teacher's package payments.
 * Shown to teachers only; an allowed assistant sees and reviews those payments on this same page.
 */
export function PaymentReviewersPanel() {
  const [data, setData] = useState<PaymentReviewers | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    paymentReviewersApi
      .list()
      .then(setData)
      .catch(() => setLoadFailed(true));
  }, []);

  const run = async (action: () => Promise<PaymentReviewers>, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      setData(await action());
      setSelected('');
    } catch (err) {
      setError(describeError(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  if (loadFailed) {
    return (
      <Card className="p-4 text-xs text-danger" role="alert">
        ما قدرنا نحمّل المساعدين اللي يعتمدون الدفعات معك.
      </Card>
    );
  }
  if (!data) return null;

  return (
    <Card className="space-y-4 p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-primary-subtle text-primary-subtle-fg">
          <UserCheck size={18} aria-hidden />
        </span>
        <div className="space-y-0.5">
          <h2 className="text-sm font-bold text-fg">مين يعتمد الدفعات معك؟</h2>
          <p className="text-xs leading-relaxed text-fg-muted">
            أنت تعتمد دفعات باقاتك. وإذا تبي، اختار من مساعدينك اللي يقدر يعتمد أو يرفض معك.
          </p>
        </div>
      </div>

      {data.allowed.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-3 py-3 text-center text-xs text-fg-muted">
          للحين محد غيرك يعتمد دفعاتك.
        </p>
      ) : (
        <ul className="divide-y divide-border-subtle rounded-md border border-border">
          {data.allowed.map((a) => (
            <li key={a.staff_id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
              <span className="font-medium text-fg">{a.name}</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => paymentReviewersApi.revoke(a.staff_id), 'ما قدرنا نشيل الصلاحية.')}
                className={buttonClasses('ghost', 'sm', 'text-danger')}
              >
                <UserMinus size={14} aria-hidden /> شيل الصلاحية
              </button>
            </li>
          ))}
        </ul>
      )}

      {data.candidates.length > 0 ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <Select
            className="sm:max-w-xs"
            label="ضيف مساعد"
            placeholder="اختار مساعد…"
            value={selected}
            onValueChange={setSelected}
            options={data.candidates.map((c) => ({ value: c.staff_id, label: c.name }))}
          />
          <button
            type="button"
            disabled={busy || !selected}
            onClick={() => run(() => paymentReviewersApi.allow(selected), 'ما قدرنا نضيف المساعد.')}
            className={buttonClasses('secondary', 'md', 'shrink-0')}
          >
            <UserPlus size={15} aria-hidden /> خلّه يعتمد معي
          </button>
        </div>
      ) : (
        <p className="text-xs text-fg-muted">ما فيه مساعدين ثانيين تقدر تضيفهم.</p>
      )}

      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </Card>
  );
}
