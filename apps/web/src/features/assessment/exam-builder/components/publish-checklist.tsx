'use client';

import { memo } from 'react';
import { Check, X } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { formatNumber } from '@/lib/format';

interface Props {
  questionCount: number;
  canPublish: boolean;
  durationMinutes: number;
}

const Mark = ({ ok }: { ok: boolean }) => (
  <span className={ok ? 'text-primary font-bold' : 'text-danger font-bold'}>
    {ok ? <Check size={16} strokeWidth={1.75} aria-hidden /> : <X size={16} strokeWidth={1.75} aria-hidden />}
  </span>
);

/** "Ready to publish?" checklist under the settings form. */
export const PublishChecklist = memo(function PublishChecklist({ questionCount, canPublish, durationMinutes }: Props) {
  return (
    <Card className="p-4 space-y-2 text-xs">
      <h4 className="font-bold text-foreground">جاهز للنشر؟</h4>
      <ul className="space-y-1.5 text-secondary">
        <li className="flex items-center gap-2">
          <Mark ok={questionCount >= 1} />
          <span>فيه سؤال واحد على الأقل ({formatNumber(questionCount)})</span>
        </li>
        <li className="flex items-center gap-2">
          <Mark ok={canPublish} />
          <span>مجموع الدرجات أكبر من صفر</span>
        </li>
        <li className="flex items-center gap-2">
          <Mark ok />
          <span>مدة الاختبار محددة ({durationMinutes} دقيقة)</span>
        </li>
      </ul>
    </Card>
  );
});
