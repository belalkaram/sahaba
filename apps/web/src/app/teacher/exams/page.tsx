'use client';

import React, { useState } from 'react';
import { PlusIcon } from '../../../components/icons';
import { Button } from '../../../components/ui/button';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog';
import { DataState } from '../../../components/ui/data-state';
import { PageHeader } from '../../../components/ui/page-header';
import { useCan } from '../../../hooks/useCan';
import { usePagedList } from '../../../hooks/use-paged-list';
import { assessmentApi } from '../../../lib/assessment-api';
import { assessmentOverviewApi, EMPTY_FILTERS, type CourseOption, type ExamOverviewRow, type ExamOverviewSummary } from '../../../lib/assessment-overview-api';
import { formatNumber } from '../../../lib/format';
import { CreateExamForm, describeCreateError } from '../../../features/assessment/create-exam-form';
import { ExamOverviewCard } from '../../../features/assessment/overview/exam-overview-card';
import { OverviewFilters } from '../../../features/assessment/overview/overview-filters';
import { AssessmentTabs, KpiFilterButton } from '../../../features/assessment/overview/overview-parts';
import { useTenantKind } from '../../../hooks/useTenantKind';

const STATUS_OPTIONS = [
  { value: 'published', label: 'منشور' },
  { value: 'draft', label: 'مسودة' },
  { value: 'closed', label: 'مغلق' },
  { value: 'archived', label: 'مؤرشف' },
];
const NEEDS_OPTIONS = [
  { value: 'pending_grading', label: 'بانتظار التصحيح' },
  { value: 'in_progress', label: 'فيه طلاب يحلّون الحين' },
  { value: 'open_now', label: 'متاح الحين' },
  { value: 'no_participation', label: 'منشور ومحد دخله' },
  { value: 'grades_unpublished', label: 'درجات غير منشورة' },
  { value: 'violations', label: 'فيه مخالفات' },
];
const SORT_OPTIONS = [
  { value: '', label: 'الأجدد أول' },
  { value: 'oldest', label: 'الأقدم أول' },
  { value: 'pending', label: 'الأكثر انتظار للتصحيح' },
  { value: 'participation', label: 'الأكثر تسليم' },
  { value: 'title', label: 'حسب العنوان' },
];

export default function TeacherExamsPage() {
  const kind = useTenantKind();
  const canCreate = useCan('exams.create');
  const canUpdate = useCan('exams.update');
  const canGrade = useCan('exams.grade');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [summary, setSummary] = useState<ExamOverviewSummary | null>(null);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [publishing, setPublishing] = useState<ExamOverviewRow | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const list = usePagedList<ExamOverviewRow>(async (page) => {
    const res = await assessmentOverviewApi.exams(filters, page);
    setSummary(res.summary);
    setCourses(res.courses);
    return res;
  }, JSON.stringify(filters));

  const toggleNeeds = (needs: string) => setFilters((f) => ({ ...f, needs: f.needs === needs ? '' : needs }));
  const toggleStatus = (status: string) => setFilters((f) => ({ ...f, status: f.status === status ? '' : status }));

  const publishGrades = async () => {
    if (!publishing) return;
    try {
      setIsPublishing(true);
      await assessmentApi.bulkPublishGrades({ exam_ids: [publishing.id] });
      setMessage({ type: 'success', text: kind.t(`انتشرت درجات «${publishing.title}» للطلاب.`) });
      list.retry();
    } catch (err) {
      setMessage({ type: 'error', text: describeCreateError(err, 'ما قدرنا ننشر الدرجات.') });
    } finally {
      setIsPublishing(false);
      setPublishing(null);
    }
  };

  return (
    <div className="space-y-5 text-start">
      <PageHeader
        title="الاختبارات"
        subtitle="من هنا تتابع كل اختبار: مين دخل، ومين سلّم، ومين ينتظر التصحيح، والنتايج."
        actions={
          canCreate ? (
            <Button onClick={() => setIsCreating((v) => !v)}>
              {isCreating ? 'إلغاء' : (
                <span className="inline-flex items-center gap-2">
                  <PlusIcon size={14} />
                  سوّ اختبار جديد
                </span>
              )}
            </Button>
          ) : undefined
        }
      />

      <AssessmentTabs />

      {message && (
        <p role="status" className={`rounded-md border p-3 text-xs font-semibold ${message.type === 'success' ? 'border-success/30 bg-success-subtle text-success' : 'border-danger/30 bg-danger-subtle text-danger'}`}>
          {message.text}
        </p>
      )}

      {isCreating && !list.loading && courses.length === 0 && (
        <DataState state="empty" message="للحين ما عندك مقرر، والاختبار لازم يكون تابع لمقرر. سوّ مقرر أول من صفحة المقررات." />
      )}
      {isCreating && courses.length > 0 && <CreateExamForm courses={courses} defaultCourseId={filters.course_id || courses[0].id} onCancel={() => setIsCreating(false)} />}

      <section aria-label="ملخص الاختبارات" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiFilterButton label="كل الاختبارات" value={summary?.total ?? null} />
        <KpiFilterButton label="منشورة" value={summary?.published ?? null} tone="success" active={filters.status === 'published'} onClick={() => toggleStatus('published')} />
        <KpiFilterButton label="مسودات" value={summary?.draft ?? null} active={filters.status === 'draft'} onClick={() => toggleStatus('draft')} />
        <KpiFilterButton label={kind.t('فيه طلاب يحلّون الحين')} value={summary?.in_progress ?? null} tone="info" active={filters.needs === 'in_progress'} onClick={() => toggleNeeds('in_progress')} />
        <KpiFilterButton label="بانتظار التصحيح" value={summary?.pending_grading ?? null} tone={summary?.pending_grading ? 'warning' : 'neutral'} active={filters.needs === 'pending_grading'} onClick={() => toggleNeeds('pending_grading')} />
        <KpiFilterButton label="متوسط الدرجات" value={summary?.average_percent != null ? `${formatNumber(summary.average_percent, 1)}٪` : '—'} />
      </section>

      <OverviewFilters
        value={filters}
        onChange={setFilters}
        courses={courses}
        statusOptions={STATUS_OPTIONS}
        needsOptions={NEEDS_OPTIONS}
        sortOptions={SORT_OPTIONS}
        dateHint="موعد الفتح أو تاريخ الإنشاء"
        searchPlaceholder="دوّر باسم الاختبار أو المقرر..."
      />

      {list.error === 'forbidden' ? (
        <DataState state="forbidden" />
      ) : list.error ? (
        <DataState state="error" onRetry={list.retry} />
      ) : list.loading ? (
        <DataState state="loading" />
      ) : list.items.length === 0 ? (
        <DataState state="empty" message={Object.values(filters).some(Boolean) ? 'ما فيه اختبارات تطابق الفلاتر.' : 'للحين ما سوّيت أي اختبار.'} />
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-fg-muted">{formatNumber(list.total)} اختبار</p>
          {list.items.map((exam) => (
            <ExamOverviewCard key={exam.id} exam={exam} canEdit={canUpdate} canGrade={canGrade} onPublishGrades={setPublishing} />
          ))}
          {list.hasMore && (
            <div className="flex justify-center">
              <Button variant="secondary" onClick={list.loadMore} disabled={list.loadingMore}>
                {list.loadingMore ? 'لحظات...' : 'شوف أكثر'}
              </Button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={publishing !== null}
        onClose={() => setPublishing(null)}
        onConfirm={publishGrades}
        title={kind.t('انشر الدرجات للطلاب')}
        description={kind.t(`بتطلع درجات «${publishing?.title ?? ''}» للطلاب ويوصلهم تنبيه.`)}
        confirmText="نشر الدرجات"
        isDestructive={false}
        isLoading={isPublishing}
      />
    </div>
  );
}
