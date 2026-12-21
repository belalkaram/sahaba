'use client';

import React, { useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { KpiCard } from '../../../components/ui/kpi-card';
import { Skeleton } from '../../../components/ui/skeleton';
import { useConfirm } from '../../../components/ui/confirm-dialog';
import { useToast } from '../../../components/ui/toast';
import { usePagedList } from '../../../hooks/use-paged-list';
import { useTenantKind } from '../../../hooks/useTenantKind';
import { assessmentApi } from '../../../lib/assessment-api';
import { assessmentOverviewApi, EMPTY_FILTERS, type ExamOverviewRow, type ExamOverviewSummary } from '../../../lib/assessment-overview-api';
import { formatNumber, formatPercent } from '../../../lib/format';

/** Exams are graded by the system: this shows the numbers, and lets the teacher publish them. */
export function AutoResultsPanel({ courseId }: { courseId: string }) {
  const kind = useTenantKind();
  const toast = useToast();
  const confirm = useConfirm();
  const [summary, setSummary] = useState<ExamOverviewSummary | null>(null);
  const [publishing, setPublishing] = useState<string | null>(null);
  const list = usePagedList<ExamOverviewRow>(async (page) => {
    const res = await assessmentOverviewApi.exams({ ...EMPTY_FILTERS, course_id: courseId, sort: 'participation' }, page);
    setSummary(res.summary);
    return res;
  }, courseId);

  const publish = async (exam: ExamOverviewRow) => {
    const ok = await confirm({ title: 'نشر الدرجات', description: kind.t(`بتطلع درجات «${exam.title}» للطلاب. متأكد؟`), confirmText: 'انشر', isDestructive: false });
    if (!ok) return;
    setPublishing(exam.id);
    try {
      await assessmentApi.bulkPublishGrades({ exam_ids: [exam.id] });
      toast.success('انتشرت الدرجات');
      list.retry();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا ننشر الدرجات');
    } finally {
      setPublishing(null);
    }
  };

  if (list.error) return <ErrorState onRetry={list.retry} />;
  if (list.loading || !summary) return <Skeleton className="h-64 w-full" />;

  const sat = list.items.filter((e) => e.stats.completed > 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="محاولات انسلّمت" value={summary.submitted} />
        <KpiCard label="صحّحها النظام" value={Math.max(0, summary.submitted - summary.pending_grading)} tone="success" />
        <KpiCard label="متوسط الدرجات" value={summary.average_percent} unit="percent" tone="info" />
      </div>
      {sat.length === 0 && !list.hasMore ? (
        <EmptyState icon={<ClipboardCheck size={24} aria-hidden />} title="ما فيه نتايج للحين" description={kind.t('أول ما يسلّم الطلاب اختبار، النظام يصحّحه والنتيجة تطلع هنا.')} />
      ) : (
        <Card padding="none" className="overflow-x-auto" tabIndex={0}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-fg-muted">
                {['الاختبار', 'سلّموا', 'المتوسط', 'الأعلى', 'الأقل', 'ناجح', 'راسب', 'الدرجات'].map((h) => (
                  <th key={h} className="px-4 py-3 text-start font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {sat.map((exam) => {
                const pct = (score: number | null) => (score !== null && exam.total_points ? formatPercent((score / exam.total_points) * 100) : '—');
                return (
                  <tr key={exam.id}>
                    <td className="px-4 py-3">
                      <span className="block font-semibold text-fg">{exam.title}</span>
                      <span className="block text-xs text-fg-muted">{exam.course?.title}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-fg tabular">{formatNumber(exam.stats.completed)} من {formatNumber(exam.stats.enrolled)}</td>
                    <td className="px-4 py-3 font-bold text-fg tabular">{pct(exam.stats.average_score)}</td>
                    <td className="px-4 py-3 text-fg tabular">{pct(exam.stats.highest_score)}</td>
                    <td className="px-4 py-3 text-fg tabular">{pct(exam.stats.lowest_score)}</td>
                    <td className="px-4 py-3 text-success tabular">{exam.passing_score === null ? '—' : formatNumber(exam.stats.passed)}</td>
                    <td className="px-4 py-3 text-danger tabular">{exam.passing_score === null ? '—' : formatNumber(exam.stats.failed)}</td>
                    <td className="px-4 py-3">
                      {exam.is_grades_published ? (
                        <Badge size="sm" variant="success">منشورة</Badge>
                      ) : (
                        <Button size="sm" variant="secondary" isLoading={publishing === exam.id} onClick={() => void publish(exam)}>انشرها</Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
      {list.hasMore && (
        <div className="flex justify-center">
          <Button variant="secondary" isLoading={list.loadingMore} onClick={list.loadMore}>شوف أكثر</Button>
        </div>
      )}
    </div>
  );
}
