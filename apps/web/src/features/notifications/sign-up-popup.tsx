'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { UserPlus, X } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { useVisibleInterval } from '../../hooks/use-visible-interval';
import { useTenantKind } from '../../hooks/useTenantKind';
import { notificationApi, type AppNotification } from '../../lib/notification-api';
import { formatNumber, formatRelative } from '../../lib/format';
import { notificationHref, notificationText } from './notification-text';

const POLL_MS = 60_000;

/**
 * Wide pop-up (under any open dialog) on every page while somebody's sign-up has not been seen. «راجع» opens the request; both buttons mark
 * the shown notifications read, so it comes back only for a new sign-up. The bell keeps the full history.
 */
export function SignUpPopup() {
  const router = useRouter();
  const kind = useTenantKind();
  const [items, setItems] = useState<AppNotification[]>([]);

  const load = useCallback(() => {
    // A failed poll keeps what is shown; the next one tries again.
    notificationApi.getSignUps().then(setItems).catch(() => undefined);
  }, []);
  useEffect(load, [load]);
  useVisibleInterval(load, POLL_MS);

  if (items.length === 0) return null;

  const close = async (href?: string) => {
    const shown = items;
    setItems([]);
    if (href) router.push(href);
    // One that fails to save simply shows again on the next poll.
    await Promise.allSettled(shown.map((n) => notificationApi.markAsRead(n.id)));
  };
  const more = items.length - 3;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[45] flex justify-center px-4">
      <section
        role="alert"
        aria-label="تسجيل جديد"
        className="pointer-events-auto flex w-full max-w-4xl flex-col gap-4 rounded-xl border-2 border-primary bg-surface-raised p-5 shadow-xl sm:flex-row sm:items-center"
      >
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-primary-subtle text-primary-subtle-fg">
          <UserPlus size={28} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold text-fg">
            {items.length === 1 ? kind.t('طالب جديد سجّل') : `${formatNumber(items.length)} تسجيلات جديدة`}
          </h2>
          <ul className="mt-1 space-y-0.5 text-sm text-fg-muted">
            {items.slice(0, 3).map((n) => (
              <li key={n.id}>
                {notificationText(n)} <span className="text-xs text-fg-subtle">({formatRelative(n.created_at)})</span>
              </li>
            ))}
            {more > 0 && <li>و{formatNumber(more)} غيرهم</li>}
          </ul>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button size="lg" onClick={() => void close(notificationHref(items[0]))}>
            راجع الحين
          </Button>
          <Button variant="ghost" size="icon" aria-label="إغلاق التنبيه" onClick={() => void close()}>
            <X size={20} aria-hidden />
          </Button>
        </div>
      </section>
    </div>
  );
}
