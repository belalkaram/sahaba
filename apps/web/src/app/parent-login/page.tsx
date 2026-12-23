import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PublicPage } from '../../components/layout/public-chrome';
import { ParentLoginForm } from '../../features/auth/parent-login-form';

export const metadata: Metadata = { title: 'بوابة ولي الأمر' };

/** ADR-013: parents sign in here with their own mobile and one child's mobile or code. */
export default function ParentLoginPage() {
  return (
    <PublicPage>
      <div className="font-form mx-auto max-w-md px-4 py-10 sm:px-6 sm:py-14">
        <header className="mb-8 space-y-2 text-center">
          <h1 className="font-display text-3xl text-fg">بوابة ولي الأمر</h1>
          <p className="text-fg-muted">اكتب رقم جوالك ورقم أي واحد من أبنائك، وتابع حضورهم ودرجاتهم.</p>
        </header>
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-8">
          <Suspense fallback={<div className="h-72 animate-pulse rounded-xl bg-surface-muted" aria-busy="true" />}>
            <ParentLoginForm />
          </Suspense>
        </div>
      </div>
    </PublicPage>
  );
}
