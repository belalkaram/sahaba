'use client';

import React from 'react';
import { ErrorState } from '../../../components/ui/error-state';

/** The summary request failed: say so (no zeros pretending to be data) and offer a retry. */
export const DashboardSummaryError: React.FC<{ onRetry: () => void }> = ({ onRetry }) => (
  <ErrorState
    title="ما قدرنا نجيب أرقام اللوحة"
    description="صار خطأ وإحنا نحسب ملخص اللوحة. جرّب مرة ثانية."
    onRetry={onRetry}
    className="min-h-[160px]"
  />
);
