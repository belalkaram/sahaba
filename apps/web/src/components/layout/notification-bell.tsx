'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { notificationHref, notificationText } from '../../features/notifications/notification-text';
import { formatNumber, formatRelative } from '../../lib/format';
import { cn } from '../../lib/cn';
import { useAuth } from '../../context/auth-context';
import { useNotificationBell } from '../../features/notifications/hooks/use-notification-bell';

/** R8-2 — bell with the real unread count and the latest notifications (data: `useNotificationBell`, PERF-06). */
export function NotificationBell() {
  const { isAuthenticated } = useAuth();
  const { items, unread, failed, open, setOpen, toggle, markAllAsRead } = useNotificationBell(isAuthenticated);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={unread ? `الإشعارات: ${formatNumber(unread)} غير مقروءة` : 'الإشعارات'}
        className="relative grid h-10 w-10 place-items-center rounded-md text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
      >
        <Bell size={18} strokeWidth={1.75} aria-hidden />
        {unread > 0 && (
          <span className="absolute end-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[0.625rem] font-bold leading-none text-danger-fg">
            {unread > 99 ? '+٩٩' : formatNumber(unread)}
          </span>
        )}
      </button>
      {open && (
        <div role="menu" className="absolute end-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] glass-menu overflow-hidden rounded-md">
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
            <span className="text-sm font-bold text-fg">الإشعارات</span>
            {unread > 0 && (
              <button type="button" onClick={markAllAsRead} className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                <CheckCheck size={14} aria-hidden />
                علّم الكل مقروء
              </button>
            )}
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {failed && <li className="px-4 py-6 text-center text-sm text-fg-muted">ما قدرنا نحمّل التنبيهات.</li>}
            {!failed && items.length === 0 && <li className="px-4 py-6 text-center text-sm text-fg-muted">ما فيه تنبيهات.</li>}
            {items.map((n) => (
              <li key={n.id} className={cn('border-b border-border-subtle last:border-0', !n.read_at && 'bg-primary-subtle/50')}>
                <Link href={notificationHref(n)} onClick={() => setOpen(false)} className="block px-4 py-3 transition-colors hover:bg-surface-muted">
                  <span className="block text-sm text-fg">{notificationText(n)}</span>
                  <span className="mt-0.5 block text-xs text-fg-subtle">{formatRelative(n.created_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-border-subtle px-4 py-2.5 text-center text-sm font-semibold text-primary hover:bg-surface-muted">
            شوف كل التنبيهات
          </Link>
        </div>
      )}
    </div>
  );
}
