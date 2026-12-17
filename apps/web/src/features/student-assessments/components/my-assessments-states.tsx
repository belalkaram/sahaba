'use client';

import React from 'react';
import { ErrorState } from '../../../components/ui/error-state';
import { Forbidden } from '../../../components/ui/forbidden';
import { formatNumber } from '../../../lib/format';
import type { LoadState } from '../hooks/use-my-assessments';

/** Honest non-data states for the student assessment pages: 403 and failure are never shown as "empty". */
export function MyAssessmentsFailure({ state, onRetry }: { state: LoadState; onRetry: () => void }) {
  if (state === 'forbidden') {
    return (
      <Forbidden
        title="هذي الصفحة للطلاب"
        description="حسابك ما عنده واجبات أو اختبارات خاصة فيه هنا."
        homeHref="/student/dashboard"
        homeLabel="ارجع للوحة"
      />
    );
  }
  if (state === 'error') {
    return <ErrorState description="ما قدرنا نجيب القائمة. جرّب مرة ثانية." onRetry={onRetry} />;
  }
  return null;
}

/** Shown when the server holds more items than the one bounded page that was loaded. */
export function TruncatedNotice({ shown, total }: { shown: number; total: number }) {
  if (total <= shown) return null;
  return (
    <p className="text-center text-xs text-fg-muted">
      نعرض أحدث {formatNumber(shown)} من أصل {formatNumber(total)}.
    </p>
  );
}
