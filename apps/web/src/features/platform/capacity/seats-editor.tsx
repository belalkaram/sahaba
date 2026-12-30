'use client';

import React, { useEffect, useState } from 'react';
import NextLink from 'next/link';
import { Button } from '../../../components/ui/button';
import { ErrorState } from '../../../components/ui/error-state';
import { Input } from '../../../components/ui/input';
import { ProgressBar } from '../../../components/ui/progress-bar';
import { Skeleton } from '../../../components/ui/skeleton';
import { Tabs } from '../../../components/ui/tabs';
import { useToast } from '../../../components/ui/toast';
import { platformCapacityApi, type TenantSeats } from '../../../lib/capacity-api';
import { getErrorMessage } from '../../../lib/error-message';
import { formatNumber, normalizeDigits } from '../../../lib/format';

const QUICK = [10, 50, 100, 500];

/** ADR-006: the super admin's own change of one academy's seats, without a request from it. */
export function SeatsEditor({ tenantId, onSaved, onBusy }: { tenantId: string; onSaved?: () => void; onBusy?: (busy: boolean) => void }) {
  const toast = useToast();
  const [seats, setSeats] = useState<TenantSeats | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<'add' | 'set'>('add');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    platformCapacityApi
      .tenant(tenantId)
      .then((s) => !cancelled && setSeats(s))
      .catch((err) => !cancelled && setFailed(getErrorMessage(err, 'جرّب مرة ثانية بعد شوي.')));
    return () => {
      cancelled = true;
    };
  }, [tenantId, attempt]);

  if (failed) return <ErrorState title="ما قدرنا نقرأ مقاعد المؤسسة" description={failed} onRetry={() => { setFailed(null); setAttempt((n) => n + 1); }} />;
  if (!seats) return <Skeleton className="h-40 w-full" />;

  const n = value.trim() === '' ? NaN : Number(normalizeDigits(value));
  const valid = Number.isInteger(n) && (mode === 'add' ? n >= 1 : n >= 0);
  const current = seats.seat_quota ?? seats.used;
  const after = mode === 'add' ? current + n : n;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    onBusy?.(true);
    setError(null);
    try {
      const quota = await platformCapacityApi.changeSeats(tenantId, mode === 'add' ? { add: n } : { seat_quota: n }, reason.trim());
      setSeats({ ...seats, seat_quota: quota });
      setValue('');
      setReason('');
      toast.success('انحفظت المقاعد', `الحد الآن ${formatNumber(quota)} مقعد، ووصل إشعار للمؤسسة.`);
      onSaved?.();
    } catch (err) {
      setError(getErrorMessage(err, 'ما قدرنا نحفظ المقاعد'));
    } finally {
      setSaving(false);
      onBusy?.(false);
    }
  };

  return (
    <form onSubmit={(e) => void save(e)} className="space-y-4">
      <div className="space-y-2 rounded-lg border border-border bg-surface-sunken p-4">
        <p className="text-sm text-fg">
          المستخدم <strong>{formatNumber(seats.used)}</strong> من <strong>{formatNumber(current)}</strong> مقعد
        </p>
        <ProgressBar value={current ? Math.min(100, (seats.used / current) * 100) : 100} variant={seats.used >= current ? 'danger' : 'primary'} />
      </div>
      {seats.pending_request && (
        <p className="rounded-md bg-warning-subtle p-3 text-sm text-warning-subtle-fg">
          عندها طلب زيادة ينتظر قرارك ({formatNumber(seats.pending_request.seats_requested)} مقعد). الإضافة من هنا ما تقفل الطلب.{' '}
          <NextLink href="/platform/capacity" className="font-semibold underline">راجع الطلب</NextLink>
        </p>
      )}
      <Tabs activeTab={mode} onChange={(id) => { setMode(id as 'add' | 'set'); setValue(''); }} tabs={[{ id: 'add', label: 'أضف مقاعد' }, { id: 'set', label: 'حدد العدد الكلي' }]} />
      {mode === 'add' && (
        <div className="flex flex-wrap gap-2">
          {QUICK.map((q) => (
            <Button key={q} type="button" size="sm" variant="secondary" aria-pressed={n === q} onClick={() => setValue(String(q))}>{`+${formatNumber(q)}`}</Button>
          ))}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label={mode === 'add' ? 'كم مقعد تضيف؟' : 'العدد الكلي للمقاعد'}
          inputMode="numeric"
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
          helperText={valid ? `الحد بعد الحفظ: ${formatNumber(after)}` : undefined}
        />
        <Input label="السبب (اختياري)" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
      {valid && after < seats.used && (
        <p className="text-sm text-warning-subtle-fg">هذا أقل من المستخدم الآن. الطلاب الحاليون يبقون، لكن ما تقدر المؤسسة تضيف أحد.</p>
      )}
      {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
      <div className="flex justify-end">
        <Button type="submit" isLoading={saving} disabled={!valid}>احفظ المقاعد</Button>
      </div>
    </form>
  );
}
