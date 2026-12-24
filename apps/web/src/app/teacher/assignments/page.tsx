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
import { assessmentOverviewApi, EMPTY_FILTERS, type AssignmentOverviewRow, type AssignmentOverviewSummary, type CourseOption } from '../../../lib/assessment-overview-api';
import { formatNumber } from '../../../lib/format';
import { describeCreateError } from '../../../features/assessment/create-exam-form';
import { AssignmentOverviewCard } from '../../../features/assessment/overview/assignment-overview-card';
import { AssignmentSubmissionsModal } from '../../../features/assessment/overview/assignment-submissions-modal';
import { CreateAssignmentForm } from '../../../features/assessment/overview/create-assignment-form';
import { OverviewFilters } from '../../../features/assessment/overview/overview-filters';
import { AssessmentTabs, KpiFilterButton } from '../../../features/assessment/overview/overview-parts';
import { useTenantKind } from '../../../hooks/useTenantKind';

const STATUS_OPTIONS = [
  { value: 'published', label: 'منشور' },
  { value: 'draft', label: 'مسودة' },
  { value: 'archived', label: 'مؤرشف' },
];
const NEEDS_OPTIONS = [
  { value: 'pending_grading', label: 'بانتظار التصحيح' },
  { value: 'open_now', label: 'موعده ما خلص' },
  { value: 'past_due_missing', label: 'خلص الموعد وفيه طلاب ما سلّموا' },
  { value: 'no_submissions', label: 'منشور ومحد سلّمه' },
  { value: 'late', label: 'فيه تسليمات متأخرة' },
  { value: 'grades_unpublished', label: 'درجات غير منشورة' },
];
const SORT_OPTIONS = [
  { value: '', label: 'الأجدد أول' },
  { value: 'due_soon', label: 'الأقرب موعد' },
  { value: 'oldest', label: 'الأقدم أول' },
  { value: 'pending', label: 'الأكثر انتظار للتصحيح' },
  { value: 'participation', label: 'الأكثر تسليم' },
  { value: 'title', label: 'حسب العنوان' },
];

export default function TeacherAssignmentsPage() {
  const kind = useTenantKind();
  const canCreate = useCan('assignments.create');
  const canUpdate = useCan('assignments.update');
  const canGrade = useCan('assignments.grade');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [summary, setSummary] = useState<AssignmentOverviewSummary | null>(null);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [viewing, setViewing] = useState<AssignmentOverviewRow | null>(null);
  const [publishing, setPublishing] = useState<AssignmentOverviewRow | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const list = usePagedList<AssignmentOverviewRow>(async (page) => {
    const res = await assessmentOverviewApi.assignments(filters, page);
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
      await assessmentApi.bulkPublishGrades({ assignment_ids: [publishing.id] });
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
        title="الواجبات"
        subtitle="من هنا تتابع كل واجب: مين سلّم، ومين تأخر، ومين ما سلّم، ووش ينتظر التصحيح."
        actions={
          canCreate ? (
            <Button onClick={() => setIsCreating((v) => !v)}>
              {isCreating ? 'إلغاء' : (
                <span className="inline-flex items-center gap-2">
                  <PlusIcon size={14} />
                  سوّ واجب جديد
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
        <DataState state="empty" message="للحين ما عندك مقرر، والواجب لازم يكون تابع لمقرر. سوّ مقرر أول من صفحة المقررات." />
      )}
      {isCreating && courses.length > 0 && (
        <CreateAssignmentForm
          courses={courses}
          onCancel={() => setIsCreating(false)}
          onCreated={() => {
            setIsCreating(false);
            setMessage({ type: 'success', text: 'سوّينا الواجب وانتشر.' });
            list.retry();
          }}
        />
      )}

      <section aria-label="ملخص الواجبات" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiFilterButton label="كل الواجبات" value={summary?.total ?? null} />
        <KpiFilterButton label="منشورة" value={summary?.published ?? null} tone="success" active={filters.status === 'published'} onClick={() => toggleStatus('published')} />
        <KpiFilterButton label="خلص موعدها وفيها نقص" value={summary?.past_due_missing ?? null} tone={summary?.past_due_missing ? 'danger' : 'neutral'} active={filters.needs === 'past_due_missing'} onClick={() => toggleNeeds('past_due_missing')} />
        <KpiFilterButton label="تسليمات متأخرة" value={summary?.late ?? null} tone={summary?.late ? 'warning' : 'neutral'} active={filters.needs === 'late'} onClick={() => toggleNeeds('late')} />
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
        dateHint="آخر موعد أو تاريخ الإنشاء"
        searchPlaceholder="دوّر باسم الواجب أو المقرر..."
      />

      {list.error === 'forbidden' ? (
        <DataState state="forbidden" />
      ) : list.error ? (
        <DataState state="error" onRetry={list.retry} />
      ) : list.loading ? (
        <DataState state="loading" />
      ) : list.items.length === 0 ? (
        <DataState state="empty" message={Object.values(filters).some(Boolean) ? 'ما فيه واجبات تطابق الفلاتر.' : 'للحين ما سوّيت أي واجب.'} />
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-fg-muted">{formatNumber(list.total)} واجب</p>
          {list.items.map((assignment) => (
            <AssignmentOverviewCard key={assignment.id} assignment={assignment} canEdit={canUpdate} canGrade={canGrade} onOpenSubmissions={setViewing} onPublishGrades={setPublishing} />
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

      {viewing && <AssignmentSubmissionsModal assignment={viewing} onClose={() => setViewing(null)} onGraded={list.retry} />}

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
