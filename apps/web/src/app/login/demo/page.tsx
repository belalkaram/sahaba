'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ChevronLeft } from 'lucide-react';
import { useAuth } from '../../../context/auth-context';
import { publicApi } from '../../../lib/public-api';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, type DemoAccount } from '../../../features/auth/demo-accounts';
import { BrandLockup } from '../../../components/brand/brand-mark';
import { ThemeSwitcher } from '../../../components/layout/theme-switcher';

type DemoState = 'loading' | 'enabled' | 'disabled' | 'error';

/**
 * OD-20 demo sign-in. Not linked from the login page. Visible only while the
 * platform-admin switch (/platform/settings) is on; otherwise it shows "unavailable".
 */
export default function DemoLoginPage() {
  const { login, isLoading, error } = useAuth();
  const [state, setState] = useState<DemoState>('loading');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState('loading');
    publicApi
      .getConfig()
      .then((config) => {
        if (!cancelled) setState(config.demo_login_enabled === true ? 'enabled' : 'disabled');
      })
      .catch(() => {
        if (!cancelled) setState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const loginAs = (demo: DemoAccount) => {
    void login(demo.email, DEMO_PASSWORD, demo.tenantSlug);
  };

  return (
    <div className="relative isolate flex min-h-screen flex-col px-6 py-6 sm:px-10">
      <div className="flex items-center justify-between">
        <Link href="/login" aria-label="صفحة الدخول">
          <BrandLockup size={38} />
        </Link>
        <ThemeSwitcher />
      </div>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center py-10">
        <h1 className="font-display text-3xl text-fg sm:text-4xl">حسابات تجريبية</h1>
        <p className="mt-2 text-base text-fg-muted">للتجربة والعرض فقط.</p>

        <div className="mt-8">
          {state === 'loading' && <p className="text-sm text-fg-muted">جارٍ التحقق من الإعداد…</p>}

          {state === 'disabled' && (
            <div className="rounded-lg border border-border bg-surface-sunken p-5">
              <p className="text-base font-semibold text-fg">الحسابات التجريبية غير متاحة حالياً.</p>
              <Link href="/login" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
                <ChevronLeft size={16} aria-hidden />
                العودة إلى تسجيل الدخول
              </Link>
            </div>
          )}

          {state === 'error' && (
            <div role="alert" className="flex flex-col gap-3 rounded-lg border border-danger/25 bg-danger-subtle p-5 text-danger-subtle-fg">
              <p className="flex items-start gap-2 text-sm">
                <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden />
                تعذّر التحقق من الإعداد. حاول مرة أخرى.
              </p>
              <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="self-start text-sm font-semibold text-primary hover:underline">
                إعادة المحاولة
              </button>
            </div>
          )}

          {state === 'enabled' && (
            <>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((demo) => (
                  <button
                    key={demo.email}
                    type="button"
                    onClick={() => loginAs(demo)}
                    disabled={isLoading}
                    className="flex flex-col items-start gap-0.5 rounded-md border border-border bg-surface px-4 py-3 text-start transition-colors hover:border-primary/40 hover:bg-primary-subtle disabled:opacity-50"
                  >
                    <span className="text-sm font-semibold text-fg">{demo.role}</span>
                    <span className="truncate text-xs text-fg-muted">{demo.name}</span>
                  </button>
                ))}
              </div>
              {error && (
                <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-md border border-danger/25 bg-danger-subtle px-4 py-3 text-sm text-danger-subtle-fg">
                  <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden />
                  <span>{error}</span>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
