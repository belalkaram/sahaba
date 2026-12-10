'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ErrorState } from '../../components/ui/error-state';

/**
 * Honest failure state for server-loaded public data (PERF-11). "Try again" re-renders the route
 * on the server; failed responses are never cached, so the retry really calls the API again.
 */
export function PublicErrorState({ title, description = 'تأكد من الاتصال وجرّب مرة ثانية.' }: { title: string; description?: string }) {
  const router = useRouter();
  return <ErrorState title={title} description={description} onRetry={() => router.refresh()} />;
}
