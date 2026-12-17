'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../context/auth-context';
import {
  MyAssessmentsFailure,
  TruncatedNotice,
  combineLoadStates,
  studentKeyOf,
  useMyAssignments,
  useMyExams,
  type MyAssignment,
  type MyCourseRef,
  type MyExam,
} from '../../../features/student-assessments';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { EmptyState } from '../../../components/ui/empty-state';
import { PageHeader } from '../../../components/ui/page-header';
import { ClockIcon, AlertCircleIcon, IconBack } from '../../../components/icons';

import { GraduationCap } from 'lucide-react';
import { formatDateShort, formatNumber } from '../../../lib/format';
import { Select } from '../../../components/ui/select';
interface AssessmentItem {
  id: string;
  type: 'exam' | 'assignment';
  courseId: string;
  courseTitle: string;
  title: string;
  description?: string;
  points: number;
  dueAt?: string;
  durationMinutes?: number;
  status: string;
  isCompleted?: boolean;
  score?: number;
  maxScore?: number;
}

function fromAssignment(a: MyAssignment): AssessmentItem {
  const released = a.my_submission?.score != null;
  return {
    id: a.id,
    type: 'assignment',
    courseId: a.course.id,
    courseTitle: a.course.title,
    title: a.title,
    description: a.description,
    points: a.points_possible,
    dueAt: a.due_at,
    status: a.my_status === 'pending' ? 'open' : a.my_status,
    isCompleted: a.my_status !== 'pending',
    score: released ? Number(a.my_submission?.score) : undefined,
    maxScore: a.points_possible,
  };
}

function fromExam(e: MyExam): AssessmentItem {
  const released = e.my_attempt?.score != null;
  return {
    id: e.id,
    type: 'exam',
    courseId: e.course.id,
    courseTitle: e.course.title,
    title: e.title,
    description: e.description,
    points: e.total_points,
    dueAt: e.closes_at,
    durationMinutes: e.duration_minutes,
    status: e.my_status === 'graded' ? 'graded' : e.status,
    isCompleted: e.my_status === 'submitted' || e.my_status === 'graded',
    score: released ? Number(e.my_attempt?.score) : undefined,
    maxScore: e.total_points,
  };
}

export default function StudentAssessmentsPage() {
  const { user } = useAuth();
  // Two requests in total (PERF-10), scoped by the backend to the student's active enrollments.
  const studentKey = studentKeyOf(user);
  const assignments = useMyAssignments(studentKey);
  const exams = useMyExams(studentKey);
  const state = combineLoadStates(assignments.state, exams.state);
  const [activeTab, setActiveTab] = useState<'all' | 'open' | 'submitted' | 'graded'>('all');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('all');

  const items = useMemo(
    () => [...assignments.items.map(fromAssignment), ...exams.items.map(fromExam)],
    [assignments.items, exams.items],
  );
  // The course filter lists only courses that actually carry items (enrolled ones), not the catalog.
  const courses = useMemo(() => {
    const byId = new Map<string, MyCourseRef>();
    for (const item of [...assignments.items, ...exams.items]) byId.set(item.course.id, item.course);
    return [...byId.values()].sort((a, b) => a.title.localeCompare(b.title));
  }, [assignments.items, exams.items]);

  const filteredItems = items.filter((item) => {
    if (selectedCourseId !== 'all' && item.courseId !== selectedCourseId) return false;

    if (activeTab === 'submitted') return item.isCompleted && item.status !== 'graded';
    if (activeTab === 'graded') return item.status === 'graded';
    if (activeTab === 'open') return !item.isCompleted;
    return true;
  });

  if (state === 'loading') {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16 text-start">
      {/* Header */}
      <PageHeader
        title="اختباراتي وواجباتي"
        subtitle="تابع مواعيد التسليم والاختبارات المفتوحة ودرجاتك أول بأول."
        actions={
          courses.length > 0 ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-fg-muted font-bold shrink-0">المقرر:</span>
              <Select
                aria-label="تصفية حسب المقرر"
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
              >
                <option className="bg-surface text-fg py-1.5" value="all">جميع المقررات ({formatNumber(items.length)})</option>
                {courses.map((c) => (
                  <option className="bg-surface text-fg py-1.5" key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </Select>
            </div>
          ) : undefined
        }
      />

      {/* Tabs */}
      <div tabIndex={0} className="flex items-center gap-2 border-b border-border pb-1 overflow-x-auto">
        <button
          onClick={() => setActiveTab('all')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors shrink-0 ${
            activeTab === 'all' ? 'bg-primary text-primary-fg shadow-xs' : 'text-fg-muted hover:text-fg hover:bg-surface-raised'
          }`}
        >
          الكل ({formatNumber(items.length)})
        </button>
        <button
          onClick={() => setActiveTab('open')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors shrink-0 ${
            activeTab === 'open' ? 'bg-primary text-primary-fg shadow-xs' : 'text-fg-muted hover:text-fg hover:bg-surface-raised'
          }`}
        >
          مفتوح الحين
        </button>
        <button
          onClick={() => setActiveTab('submitted')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors shrink-0 ${
            activeTab === 'submitted' ? 'bg-primary text-primary-fg shadow-xs' : 'text-fg-muted hover:text-fg hover:bg-surface-raised'
          }`}
        >
          سلّمته
        </button>
        <button
          onClick={() => setActiveTab('graded')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors shrink-0 ${
            activeTab === 'graded' ? 'bg-primary text-primary-fg shadow-xs' : 'text-fg-muted hover:text-fg hover:bg-surface-raised'
          }`}
        >
          انصحّح
        </button>
      </div>

      {/* Assessment Items Grid */}
      {state !== 'ready' ? (
        <MyAssessmentsFailure
          state={state}
          onRetry={() => {
            assignments.reload();
            exams.reload();
          }}
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={<GraduationCap size={20} strokeWidth={1.75} aria-hidden />}
          title="ما فيه شي هنا"
          description="ما عليك شي معلّق في هذا القسم. كفو!"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredItems.map((item) => (
            <Card key={item.id} className="p-5 flex flex-col justify-between space-y-4 hover:border-primary/40 transition-colors bg-surface border border-border shadow-xs">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Badge variant={item.type === 'exam' ? 'warning' : 'neutral'}>
                    {item.type === 'exam' ? 'اختبار إلكتروني' : 'واجب'}
                  </Badge>
                  <span className="text-xs font-bold text-fg-muted">{item.points} درجة</span>
                </div>

                <div>
                  <span className="text-xs font-bold text-primary">{item.courseTitle}</span>
                  <h3 className="text-base font-bold text-fg leading-snug">{item.title}</h3>
                </div>

                {item.description && (
                  <p className="text-xs text-fg-muted line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>
                )}

                <div className="pt-2 flex items-center gap-3 text-xs text-fg-muted border-t border-border flex-wrap">
                  {item.durationMinutes && (
                    <div className="flex items-center gap-1">
                      <ClockIcon className="w-3.5 h-3.5" />
                      <span>{item.durationMinutes} دقيقة</span>
                    </div>
                  )}

                  {item.dueAt && (
                    <div className="flex items-center gap-1 text-warning font-semibold">
                      <AlertCircleIcon className="w-3.5 h-3.5" />
                      <span>الموعد: {formatDateShort(item.dueAt)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Button */}
              <div className="pt-2 border-t border-border flex items-center justify-between">
                {item.score !== undefined ? (
                  <div className="text-xs font-bold text-success">
                    الدرجة: {item.score} / {item.maxScore}
                  </div>
                ) : (
                  <div className="text-xs text-fg-muted">
                    {item.isCompleted ? 'ينتظر تصحيح المعلم' : 'تقدر تبدأ'}
                  </div>
                )}

                {item.type === 'exam' ? (
                  <Link
                    href={`/student/exams`}
                    className="px-4 py-2 rounded-md bg-primary text-primary-fg text-xs font-bold hover:bg-primary-hover transition-colors shadow-xs flex items-center gap-1.5"
                  >
                    <span>ابدأ الاختبار</span>
                    <IconBack className="w-3.5 h-3.5 rotate-180" />
                  </Link>
                ) : (
                  <Link
                    href={`/student/assignments`}
                    className="px-4 py-2 rounded-md bg-primary text-primary-fg text-xs font-bold hover:bg-primary-hover transition-colors shadow-xs flex items-center gap-1.5"
                  >
                    <span>{item.isCompleted ? 'شوف تسليمك' : 'سلّم الواجب'}</span>
                    <IconBack className="w-3.5 h-3.5 rotate-180" />
                  </Link>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
      <TruncatedNotice shown={assignments.items.length} total={assignments.total} />
      <TruncatedNotice shown={exams.items.length} total={exams.total} />
    </div>
  );
}
