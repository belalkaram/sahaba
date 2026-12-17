import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PublicPage } from '../../components/layout/public-chrome';
import { ForgotPasswordForm } from '../../features/auth/forgot-password-form';

export const metadata: Metadata = { title: 'نسيت كلمة المرور' };

export default function ForgotPasswordPage() {
  return (
    <PublicPage>
      <div className="font-form mx-auto max-w-md px-4 py-10 sm:px-6 sm:py-14">
        <header className="mb-8 space-y-2 text-center">
          <h1 className="font-display text-3xl text-fg">نسيت كلمة المرور؟</h1>
          <p className="text-fg-muted">هنبعت رمز على إيميل حسابك، وبعدها تختار كلمة مرور جديدة.</p>
        </header>
        <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-8">
          <Suspense fallback={<div className="h-56 animate-pulse rounded-xl bg-surface-muted" aria-busy="true" />}>
            <ForgotPasswordForm />
          </Suspense>
        </div>
      </div>
    </PublicPage>
  );
}
