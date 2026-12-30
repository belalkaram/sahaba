'use client';

import React from 'react';
import { Copy, Landmark, Smartphone } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { useToast } from '../../components/ui/toast';
import type { TransferDetails } from '../../lib/capacity-api';

/** Where the money for more seats goes: the number for visitors from Egypt (OD-72), and the bank account for everyone. */
export function TransferDetailsBox({ transfer }: { transfer: TransferDetails }) {
  const toast = useToast();
  const { phone } = transfer;
  const bank = Boolean(transfer.iban || transfer.bank_name);
  if (!phone && !bank) return null;

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('انتسخ الرقم');
    } catch {
      toast.danger('ما قدرنا ننسخ الرقم. انسخه بيدك.');
    }
  };

  return (
    <div className="mb-4 space-y-3 rounded-md border border-border bg-surface-sunken p-4 text-sm">
      {phone && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 font-semibold text-fg"><Smartphone size={16} aria-hidden /> حوّل المبلغ على هذا الرقم</p>
            <p className="ltr-isolate mt-1 select-all font-mono text-lg font-bold text-fg">{phone}</p>
          </div>
          <Button type="button" size="sm" variant="secondary" onClick={() => void copy(phone)}><Copy size={14} aria-hidden /> انسخ الرقم</Button>
        </div>
      )}
      {bank && (
        <div className="space-y-1">
          <p className="flex items-center gap-2 font-semibold text-fg"><Landmark size={16} aria-hidden /> بيانات التحويل</p>
          {transfer.bank_name && <p>البنك: {transfer.bank_name}</p>}
          {transfer.account_holder_name && <p>اسم المستفيد: {transfer.account_holder_name}</p>}
          {transfer.iban && <p>الآيبان: <span className="ltr-isolate font-mono font-semibold">{transfer.iban}</span></p>}
          {transfer.instructions && <p className="whitespace-pre-line text-fg-muted">{transfer.instructions}</p>}
        </div>
      )}
    </div>
  );
}
