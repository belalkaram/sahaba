'use client';

import React from 'react';
import Link from 'next/link';
import { AlertCircleIcon } from '../../../components/icons';
import { formatCurrency, formatNumber } from '../../../lib/format';
import type { PaymentsSummary } from '../api/dashboard-api';

/** Shown only when there are payment receipts waiting for review. */
export const PendingPaymentsAlert: React.FC<{ payments?: PaymentsSummary }> = ({ payments }) => {
  if (!payments || payments.pending_count === 0) return null;

  return (
    <div className="p-4 rounded-lg bg-amber-subtle text-amber-subtle-fg border border-amber/30 flex items-center justify-between gap-4 text-xs">
      <div className="flex items-center gap-2.5">
        <AlertCircleIcon size={18} className="text-amber shrink-0" />
        <span>
          عندك <strong className="font-bold font-mono">{formatNumber(payments.pending_count)}</strong> إيصالات دفع تنتظر مراجعتك، مجموعها{' '}
          <strong className="font-bold font-mono">{formatCurrency(payments.pending_amount)}</strong>.
        </span>
      </div>
      <Link
        href="/teacher/payments"
        className="px-3.5 py-1.5 rounded-md bg-amber text-amber-fg text-xs font-bold shrink-0 hover:opacity-90 transition-opacity"
      >
        راجع الإيصالات الحين
      </Link>
    </div>
  );
};
