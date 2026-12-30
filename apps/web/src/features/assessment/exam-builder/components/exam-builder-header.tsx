'use client';

import { buttonClasses } from '../../../../components/ui/button-styles';
import { Can } from '../../../../components/guards/Can';
import { memo } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { CheckCircleIcon } from '@/components/icons';
import type { Exam } from '@/types';
import { examStatusBadge } from '../lib/exam-questions';

interface Props {
  courseId: string;
  courseTitle?: string;
  exam: Exam;
  isPreviewMode: boolean;
  canPublish: boolean;
  onTogglePreview: () => void;
  onPublish: () => void;
  onClose: () => void;
}

/** Breadcrumb, exam title + status, and the preview / publish / close / exit actions. */
export const ExamBuilderHeader = memo(function ExamBuilderHeader({
  courseId,
  courseTitle,
  exam,
  isPreviewMode,
  canPublish,
  onTogglePreview,
  onPublish,
  onClose,
}: Props) {
  const status = examStatusBadge(exam.status);

  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-4">
      <div>
        <div className="flex items-center gap-2 text-xs text-secondary mb-1">
          <Link href="/teacher/courses" className="hover:text-primary">
            المواد
          </Link>
          <span>/</span>
          <Link href={`/teacher/courses/${courseId}`} className="hover:text-primary">
            {courseTitle || 'المادة'}
          </Link>
          <span>/</span>
          <span className="text-foreground font-semibold">بناء الاختبار</span>
        </div>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-black text-foreground">{exam.title}</h1>
          <Badge variant={status.variant}>{status.label}</Badge>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <button
          onClick={onTogglePreview}
          className={`px-3 py-1.5 rounded-[12px] text-xs font-bold border transition-colors ${
            isPreviewMode ? 'bg-primary text-primary-fg border-primary' : 'bg-surface text-secondary border-border hover:bg-background'
          }`}
        >
          {isPreviewMode ? 'اطلع من المعاينة' : 'شوفه كأنك طالب'}
        </button>

        {exam.status !== 'published' ? (
          <Can permission="exams.publish"><button
            onClick={onPublish}
            disabled={!canPublish}
            className={`px-4 py-1.5 rounded-[12px] text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 ${
              canPublish
                ? 'bg-success hover:bg-success/90 text-success-fg cursor-pointer'
                : 'bg-muted text-muted-foreground opacity-60 cursor-not-allowed'
            }`}
          >
            <CheckCircleIcon className="w-4 h-4" />
            انشر الاختبار للطلاب
          </button></Can>
        ) : (
          <Can permission="exams.publish"><button
            onClick={onClose}
            className="px-4 py-1.5 rounded-md text-xs font-bold bg-warning hover:bg-warning/90 text-warning-fg transition-all shadow-sm"
          >
            اقفل الاختبار
          </button></Can>
        )}

        <Link
          href={`/teacher/courses/${courseId}`}
          className={buttonClasses('secondary', 'sm')}
        >
          خروج
        </Link>
      </div>
    </div>
  );
});
