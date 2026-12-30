'use client';

/**
 * G-6 follow-up: an organization applicant checks where the platform team's review stands.
 * The link (slug + tracking code) comes from the sign-up confirmation and the email; no sign-in exists yet.
 */

import { buttonClasses } from '../../../components/ui/button-styles';
import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { PublicPage } from '../../../components/layout/public-chrome';
import { Badge } from '../../../components/ui/badge';
import { ApiError } from '../../../lib/api-client';
import { organizationApplicationApi, type PublicApplicationStatus } from '../../../lib/organization-application-api';

const COPY = {
  pending: { label: 'بانتظار المراجعة', variant: 'warning' as const, text: 'فريق المنصة يراجع طلبك. بنرسل لك إيميل أول ما يتخذ قرار.' },
  approved: { label: 'تمت الموافقة', variant: 'success' as const, text: 'تم إنشاء مؤسستك. ادخل بالإيميل وكلمة المرور اللي اخترتها وقت التسجيل.' },
  rejected: { label: 'مرفوض', variant: 'danger' as const, text: 'للأسف ما قدرنا نوافق على الطلب. تقدر تقدّم طلب جديد بعد التعديل.' },
};

function StatusBody() {
  const params = useSearchParams();
  const slug = params.get('slug') ?? '';
  const code = params.get('code') ?? '';
  const [result, setResult] = useState<PublicApplicationStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug || !code) {
      setError('الرابط ناقص. افتح الرابط اللي وصلك في الإيميل أو بعد التسجيل.');
      return;
    }
    let cancelled = false;
    organizationApplicationApi
      .publicStatus(slug, code)
      .then((r) => !cancelled && setResult(r))
      .catch((e) => !cancelled && setError(e instanceof ApiError && e.status === 404 ? 'ما لقينا طلب بهذي البيانات.' : 'ما قدرنا نجيب حالة الطلب. جرّب بعد شوي.'));
    return () => {
      cancelled = true;
    };
  }, [slug, code]);

  return (
    <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-border bg-surface p-6 text-center">
      <h1 className="text-xl font-bold text-fg">حالة طلب التسجيل</h1>
      {error ? (
        <p role="alert" className="text-sm text-danger">{error}</p>
      ) : !result ? (
        <div className="h-24 animate-pulse rounded-xl bg-surface-muted" aria-busy="true" />
      ) : (
        <>
          <p className="font-semibold text-fg">{result.name}</p>
          <Badge variant={COPY[result.status].variant}>{COPY[result.status].label}</Badge>
          <p className="text-sm text-fg-muted">{COPY[result.status].text}</p>
          {result.status === 'rejected' && result.decision_note && (
            <p className="rounded-lg bg-surface-muted p-3 text-sm text-fg">السبب: {result.decision_note}</p>
          )}
          {result.status === 'approved' && result.tenant_slug && (
            <Link href={`/login?tenant=${result.tenant_slug}`} className={buttonClasses('primary', 'md', 'inline-flex')}>
              ادخل حسابك
            </Link>
          )}
        </>
      )}
    </div>
  );
}

export default function ApplicationStatusPage() {
  return (
    <PublicPage>
      <div className="font-form px-4 py-16">
        <Suspense fallback={null}>
          <StatusBody />
        </Suspense>
      </div>
    </PublicPage>
  );
}
