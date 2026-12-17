'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../../context/auth-context';
import {
  MyAssessmentsFailure,
  TruncatedNotice,
  studentKeyOf,
  useMyExams,
} from '../../../features/student-assessments';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { EmptyState } from '../../../components/ui/empty-state';
import { PageHeader } from '../../../components/ui/page-header';
import { buttonClasses } from '../../../components/ui/button-styles';
import { AwardIcon, ClockIcon } from '../../../components/icons';
import { GraduationCap } from 'lucide-react';
import { formatNumber } from '../../../lib/format';

/**
 * Exam directory. Exams are NOT taken here: each one opens in its own secure, full-page session
 * (/exam/[courseId]/[examId]) with a briefing, fullscreen, server timer and integrity logging.
 */
export default function StudentExamsPage() {
  const { user } = useAuth();
  // One request for every exam of the student's active enrollments (PERF-10), keyed on the student id.
  const { items: exams, total, state, reload } = useMyExams(studentKeyOf(user));
  const loading = state === 'loading';

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title="الاختبارات الإلكترونية"
        subtitle="كل اختبار يفتح في صفحة مستقلة ومحمية، بوقت محدد وضوابط صارمة."
        actions={<Badge variant="success">إجمالي الاختبارات: {formatNumber(total)}</Badge>}
      />

      <div className="flex items-start gap-3 rounded-lg border border-primary/25 bg-primary-subtle p-4 text-sm text-primary-subtle-fg">
        <ShieldCheck size={20} className="mt-0.5 shrink-0" aria-hidden />
        <p>
          قبل ما تبدأ بتطلع لك تعليمات الاختبار، وبعدها يفتح على كامل الشاشة. لو طلعت منه أو تركت الصفحة تنحسب عليك مخالفة. تأكد إن جهازك مشحون والنت عندك ثابت.
        </p>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-fg-muted">
          <div className="mb-3 inline-block h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p>لحظات...</p>
        </div>
      ) : state !== 'ready' ? (
        <MyAssessmentsFailure state={state} onRetry={reload} />
      ) : exams.length === 0 ? (
        <EmptyState
          icon={<GraduationCap size={20} strokeWidth={1.75} aria-hidden />}
          title="ما فيه اختبارات مجدولة"
          description="ما عندك اختبارات إلكترونية مجدولة في مقرراتك حالياً."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {exams.map((item) => {
            const { course } = item;
            return (
            <Card key={item.id} className="flex flex-col border-border bg-surface p-6 shadow-xs transition-colors hover:border-primary/40">
              <div className="flex items-center justify-between gap-2">
                <span className="max-w-[60%] truncate rounded-xs border border-primary/20 bg-primary-subtle px-2 py-0.5 font-mono text-xs font-bold text-primary-subtle-fg">{course.code}</span>
                <Badge variant="info">اختبار إلكتروني</Badge>
              </div>
              <h3 className="mt-3 break-words text-base font-bold text-fg">{item.title}</h3>
              <p className="mt-1 break-words text-xs text-fg-muted">المقرر: {course.title}</p>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted">
                <span className="flex items-center gap-1">
                  <ClockIcon size={14} /> المدة: {formatNumber(item.duration_minutes || 60)} دقيقة
                </span>
                {item.allow_split_sessions && <span className="rounded-xs bg-primary-subtle px-2 py-0.5 font-semibold text-primary">تقدر تحلّه على أكثر من جلسة</span>}
                <span className="flex items-center gap-1">
                  <AwardIcon size={14} className="text-primary" /> الدرجة: {formatNumber(item.total_points || 100)}
                </span>
              </div>
              <div className="mt-auto border-t border-border pt-4">
                <Link href={`/exam/${course.id}/${item.id}`} className={`${buttonClasses('primary', 'md')} mt-2 w-full`}>
                  افتح الاختبار
                </Link>
                <Link href={`/student/model-answers/exams/${course.id}/${item.id}`} className={`${buttonClasses('ghost', 'sm')} mt-2 w-full`}>
                  الحل النموذجي
                </Link>
              </div>
            </Card>
            );
          })}
        </div>
      )}
      {state === 'ready' && <TruncatedNotice shown={exams.length} total={total} />}
    </div>
  );
}
