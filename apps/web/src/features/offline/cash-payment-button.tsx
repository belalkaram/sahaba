'use client';

import React, { useEffect, useState } from 'react';
import { Banknote } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Checkbox } from '../../components/ui/checkbox';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { OverlayPortal } from '../../components/ui/overlay-portal';
import { Select } from '../../components/ui/select';
import { Skeleton } from '../../components/ui/skeleton';
import { useToast } from '../../components/ui/toast';
import { useAuth } from '../../context/auth-context';
import { useCan } from '../../hooks/useCan';
import { apiMessage } from '../../lib/api-message';
import { cashPaymentApi, type CashOptions } from '../../lib/cash-payment-api';
import { educationApi } from '../../lib/education-api';
import { formatCurrency, formatDateShort } from '../../lib/format';
import type { Student } from '../../types';
import { defaultCurrency } from '../../lib/dialect';

/** «دفع كاش»: shown only to those who may take cash, in an academy with the offline module. */
export function CashPaymentButton({ onRecorded }: { onRecorded?: () => void }) {
  const { tenant } = useAuth();
  const modules = tenant?.modules ?? [];
  const allowed = useCan('payments.record_cash') && modules.includes('offline') && modules.includes('billing');
  const [open, setOpen] = useState(false);

  if (!allowed) return null;
  return (
    <>
      <Button variant="secondary" icon={<Banknote size={16} aria-hidden />} onClick={() => setOpen(true)}>
        دفع كاش
      </Button>
      <OverlayPortal>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="سجّل دفع كاش" subtitle="المبلغ من سعر الباقة، والاشتراك يتفعّل على طول.">
        <CashForm
          onDone={() => {
            setOpen(false);
            onRecorded?.();
          }}
        />
      </Modal>
      </OverlayPortal>
    </>
  );
}

function CashForm({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<Student[]>([]);
  const [searching, setSearching] = useState(false);
  const [options, setOptions] = useState<CashOptions | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [item, setItem] = useState('');
  const [inParts, setInParts] = useState(false);
  const [reference, setReference] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // One key per intended payment: it survives retries and changes only when what is being paid changes.
  const [key, setKey] = useState(() => crypto.randomUUID());

  useEffect(() => {
    const term = search.trim();
    if (term.length < 2) return;
    let stale = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const { items } = await educationApi.getStudentsPage({ page: 1, perPage: 8, search: term });
        if (!stale) setFound(items);
      } catch (err) {
        if (!stale) setError(apiMessage(err, 'ما قدرنا نبحث عن الطلاب.'));
      } finally {
        if (!stale) setSearching(false);
      }
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [search]);

  const intend = (change: () => void) => {
    change();
    setKey(crypto.randomUUID());
    setError(null);
  };

  const choose = async (id: string) => {
    setLoadingId(id);
    setError(null);
    try {
      const next = await cashPaymentApi.options(id);
      intend(() => {
        setOptions(next);
        setItem(next.instalments[0] ? `instalment:${next.instalments[0].id}` : '');
        setInParts(false);
      });
    } catch (err) {
      setError(apiMessage(err, 'ما قدرنا نحمّل باقات الطالب.'));
    } finally {
      setLoadingId(null);
    }
  };

  if (!options) {
    return (
      <div className="space-y-4">
        <Input label="الطالب" autoFocus placeholder="اسم الطالب أو كوده أو جواله" value={search} onChange={(e) => setSearch(e.target.value)} />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {searching ? (
          <Skeleton className="h-24 w-full" />
        ) : search.trim().length >= 2 && found.length === 0 ? (
          <p className="text-sm text-fg-muted">ما لقينا طالب بهذا الاسم.</p>
        ) : (
          <ul className="space-y-2">
            {search.trim().length >= 2 && found.map((s) => (
              <li key={s.id}>
                <Button variant="secondary" fullWidth className="justify-between" isLoading={loadingId === s.id} disabled={loadingId !== null} onClick={() => void choose(s.id)}>
                  <span className="truncate">{s.user?.name ?? 'طالب'}</span>
                  <span className="ltr-isolate font-mono text-xs text-fg-muted">{s.student_code}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const [kind, id] = item.split(':');
  const pack = kind === 'package' ? options.packages.find((p) => p.id === id) : undefined;
  const part = kind === 'instalment' ? options.instalments.find((i) => i.id === id) : undefined;
  const splits = pack?.first_instalment !== null && pack?.first_instalment !== undefined;
  const amount = part ? part.amount : inParts && splits ? pack!.first_instalment! : pack?.price;
  const currency = part?.currency ?? pack?.currency ?? defaultCurrency();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pack && !part) return;
    setSaving(true);
    setError(null);
    try {
      const { already_recorded } = await cashPaymentApi.record({
        student_id: options.student.id,
        ...(part ? { instalment_id: part.id } : { package_id: pack!.id, pay_in_instalments: inParts && splits }),
        reference_code: reference.trim() || undefined,
        idempotency_key: key,
      });
      toast.success(already_recorded ? 'هذا الدفع مسجّل من قبل' : 'انسجّل الدفع وتفعّل الاشتراك');
      onDone();
    } catch (err) {
      setError(apiMessage(err, 'ما قدرنا نسجّل الدفع. جرّب مرة ثانية، وما ينسجّل مرتين.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-md bg-surface-muted p-3">
        <p className="min-w-0 truncate text-sm font-bold text-fg">
          {options.student.name} <span className="ltr-isolate font-mono text-xs text-fg-muted">{options.student.student_code}</span>
        </p>
        <Button size="sm" variant="ghost" onClick={() => setOptions(null)}>غيّر الطالب</Button>
      </div>
      {options.subscriptions.length > 0 && (
        <p className="text-xs text-fg-muted">
          مشترك الحين في: {options.subscriptions.map((s) => `${s.package_name ?? 'باقة'}${s.ends_at ? ` (لين ${formatDateShort(s.ends_at)})` : ''}`).join('، ')}
        </p>
      )}
      <Select
        label="يدفع لـ"
        required
        placeholder="اختار الباقة أو القسط"
        value={item}
        onValueChange={(value) => intend(() => { setItem(value); setInParts(false); })}
        options={[
          ...options.instalments.map((i) => ({ value: `instalment:${i.id}`, label: `القسط ${i.sequence} من ${i.package_name ?? 'باقة'} · ${formatCurrency(i.amount, i.currency)}` })),
          ...options.packages.map((p) => ({ value: `package:${p.id}`, label: `${p.name} · ${formatCurrency(p.price, p.currency)}` })),
        ]}
      />
      {splits && <Checkbox label="يدفع أول قسط بس، والباقي على أقساط" checked={inParts} onChange={(e) => { const next = e.target.checked; intend(() => setInParts(next)); }} />}
      <Input label="رقم الإيصال (اختياري)" maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button type="submit" fullWidth isLoading={saving} disabled={amount === undefined}>
        {amount === undefined ? 'سجّل الدفع' : `استلمت ${formatCurrency(amount, currency)} كاش`}
      </Button>
    </form>
  );
}
