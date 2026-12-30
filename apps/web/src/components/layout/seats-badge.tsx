'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Users } from 'lucide-react';
import { useAuth } from '../../context/auth-context';
import { useCan } from '../../hooks/useCan';
import { useOpenPage } from '../../hooks/use-page-access';
import { useVisibleInterval } from '../../hooks/use-visible-interval';
import { capacityApi, type CapacitySummary } from '../../lib/capacity-api';
import { formatNumber } from '../../lib/format';

/** How many student seats the account has bought (not how many students it has), for whoever may buy more. */
export function SeatsBadge() {
  const { experience } = useAuth();
  const canBuy = useCan('capacity.request');
  const open = useOpenPage()('admin.capacity');
  return experience === 'admin' && canBuy && open ? <Badge /> : null;
}

function Badge() {
  const [seats, setSeats] = useState<CapacitySummary | null>(null);
  const load = useCallback(() => {
    // An extra in the bar: when it cannot be read it is not shown, and the capacity page reports the fault.
    capacityApi.summary().then((s) => setSeats(s.capacity)).catch(() => undefined);
  }, []);
  useEffect(load, [load]);
  useVisibleInterval(load, 300_000);

  if (!seats) return null;
  const label = `المقاعد اللي اشتريتها: ${formatNumber(seats.quota)}، والمستخدم منها ${formatNumber(seats.used)}`;
  return (
    <Link
      href="/admin/capacity"
      data-seats
      title={label}
      aria-label={label}
      className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface-raised px-3 text-sm font-bold text-fg transition-colors hover:border-primary/40"
    >
      <Users size={16} strokeWidth={1.75} className="text-primary" aria-hidden />
      {formatNumber(seats.quota)}
      <span className="hidden font-medium text-fg-muted lg:inline">مقعد</span>
    </Link>
  );
}
