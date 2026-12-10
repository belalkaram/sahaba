'use client';

import { AlertCircleIcon, CheckCircleIcon } from '@/components/icons';
import type { BuilderFeedback } from '../hooks/use-exam-builder';

export function BuilderFeedbackBanner({ feedback }: { feedback: BuilderFeedback }) {
  if (!feedback) return null;
  return (
    <div
      className={`p-3 rounded-[14px] text-xs font-semibold flex items-center gap-2 ${
        feedback.type === 'success' ? 'bg-primary-subtle text-primary border border-primary/30' : 'bg-danger-subtle text-danger border border-danger/30'
      }`}
    >
      {feedback.type === 'success' ? <CheckCircleIcon className="w-4 h-4 text-primary" /> : <AlertCircleIcon className="w-4 h-4 text-danger" />}
      <span>{feedback.text}</span>
    </div>
  );
}
