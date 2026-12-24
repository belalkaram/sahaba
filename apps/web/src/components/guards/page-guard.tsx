'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarClock, Lock } from 'lucide-react';
import { pageAccess, pageForPath, pageLabel, type AccessContext } from '../../lib/access';
import { formatDateTime } from '../../lib/format';
import { buttonClasses } from '../ui/button';
import { Forbidden } from '../ui/forbidden';

export interface PageGuardProps extends AccessContext {
  homeHref: string;
  children: React.ReactNode;
}

/**
 * DAC-8: one guard for every portal, inside the shell, so the menu and sign-out stay in reach (OD-58). The API refuses
 * by itself; this says why instead of showing a page full of failed requests.
 */
export function PageGuard({ homeHref, children, ...ctx }: PageGuardProps) {
  const key = pageForPath(usePathname() ?? '');
  const state = key ? pageAccess(key, ctx) : null;
  if (!key || !state || state.open) return <>{children}</>;

  if (state.reason === 'hidden' || state.reason === 'permission') {
    return <Forbidden description="هذي الصفحة مو متاحة لحسابك. لو تحتاجها، كلّم مدير المؤسسة." homeHref={homeHref} homeLabel="ارجع للوحتي" />;
  }
  return <PageClosed title={pageLabel(key, ctx.access)} moduleOff={state.reason === 'module'} message={state.message} until={state.until} homeHref={homeHref} />;
}

export function PageClosed({ title, message, until, moduleOff, homeHref }: { title: string; message?: string | null; until?: string | null; moduleOff?: boolean; homeHref: string }) {
  return (
    <div role="status" data-page-closed className="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-6 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-warning-subtle text-warning-subtle-fg">
        <Lock size={26} strokeWidth={1.75} aria-hidden />
      </span>
      <div className="max-w-md space-y-1.5">
        <h1 className="text-xl font-bold text-fg">«{title}» مقفولة حالياً</h1>
        <p className="text-sm leading-relaxed text-fg-muted">{message || (moduleOff ? 'هذي الخدمة مو مفعّلة عند مؤسستك.' : 'قفلتها إدارة المنصة مؤقتاً. باقي حسابك شغّال عادي.')}</p>
        {until && (
          <p className="flex items-center justify-center gap-1.5 text-sm font-semibold text-fg">
            <CalendarClock size={16} aria-hidden /> ترجع {formatDateTime(until)}
          </p>
        )}
      </div>
      <Link href={homeHref} className={buttonClasses('secondary', 'md')}>
        ارجع للوحتي
      </Link>
    </div>
  );
}
