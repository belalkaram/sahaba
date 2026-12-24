'use client';

/**
 * R7B — Student Grades & Academic Record Page
 * Built using Design System Primitives and Semantic Tokens.
 */

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '../../../context/auth-context';
import { assessmentApi } from '../../../lib/assessment-api';
import { analyticsApi } from '../../../lib/analytics-api';
import type { Grade, StudentAnalyticsSnapshot } from '../../../types';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { PageHeader } from '../../../components/ui/page-header';
import { StatCard } from '../../../components/ui/stat-card';
import { EmptyState } from '../../../components/ui/empty-state';
import { SkeletonTable } from '../../../components/ui/skeleton';
import { AwardIcon, FileTextIcon, GraduationCapIcon } from '../../../components/icons';

import { CalendarDays, GraduationCap } from 'lucide-react';
import { formatNumber, formatPercent, pctValue } from '../../../lib/format';
import { partial } from '../../../lib/partial-failure';
export default function StudentGradesPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [grades, setGrades] = useState<Grade[]>([]);
  const [snapshot, setSnapshot] = useState<StudentAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadGrades = async () => {
      if (!user?.student?.id) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const [data, snap] = await Promise.all([
          assessmentApi.getStudentGrades(user.student.id).catch(partial([])),
          analyticsApi.getStudentDashboard(user.student.id).catch(partial(null)),
        ]);
        setGrades(data);
        if (snap) setSnapshot(snap);
      } finally {
        setLoading(false);
      }
    };
    loadGrades();
  }, [user]);

  const overallScore = snapshot?.overall_score ?? null;
  const gradeText =
    overallScore === null
      ? 'ما انحسب للحين'
      : overallScore >= 90
      ? 'ممتاز'
      : overallScore >= 75
      ? 'جيد جداً'
      : overallScore >= 60
      ? 'جيد'
      : 'مقبول';

  const assignmentCount = grades.filter((g) =>
    g.gradable_type.toLowerCase().includes('assignment')
  ).length;
  const examCount = grades.filter(
    (g) =>
      g.gradable_type.toLowerCase().includes('exam') ||
      g.gradable_type.toLowerCase().includes('attempt') ||
      g.gradable_type === 'OfflineAssessment'
  ).length;

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title="درجاتي وشهاداتي"
        description="كل درجاتك في الواجبات والاختبارات في مكان واحد، مع تقديرك العام."
        breadcrumbs={[
          { label: 'الرئيسية', href: '/student/dashboard' },
          { label: 'درجاتي وشهاداتي' },
        ]}
        badge={
          <Badge variant={overallScore === null ? 'neutral' : overallScore >= 90 ? 'success' : overallScore >= 75 ? 'info' : 'warning'}>
            التقدير العام: {gradeText} ({formatPercent(overallScore)})
          </Badge>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          title="معدلك العام"
          value={`${overallScore}%`}
          subtitle={`التقدير: ${gradeText}`}
          icon={<AwardIcon size={20} />}
          variant="purple"
        />
        <StatCard
          title="متوسط الاختبارات"
          value={pctValue(snapshot?.exam_average)}
          subtitle={`${examCount} اختبار انصحّح`}
          icon={<GraduationCapIcon size={20} />}
          variant="default"
        />
        <StatCard
          title="إنجاز الواجبات"
          value={pctValue(snapshot?.assignment_completion_rate)}
          subtitle={`${assignmentCount} واجب سلّمته`}
          icon={<FileTextIcon size={20} />}
          variant="emerald"
        />
        <StatCard
          title="نسبة الحضور"
          value={pctValue(snapshot?.attendance_rate)}
          subtitle="المجموعات الدراسية"
          icon={<CalendarDays size={20} strokeWidth={1.75} aria-hidden />}
          variant="lime"
        />
      </div>

      {loading ? (
        <SkeletonTable rows={5} cols={5} />
      ) : grades.length === 0 ? (
        <EmptyState
          title="ما فيه درجات مرصودة للحين"
          description="للحين ما انرصدت لك درجات. كمّل على واجباتك واختباراتك وبتطلع لك هنا أول بأول."
          action={{
            label: 'شوف الاختبارات',
            onClick: () => {
              router.push('/student/exams');
            },
          }}
          icon={<GraduationCap size={20} strokeWidth={1.75} aria-hidden />}
        />
      ) : (
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <h2 className="text-sm font-bold text-fg">التقييمات اللي انرصدت</h2>
            <span className="text-xs text-fg-muted font-mono">{formatNumber(grades.length)} تقييم</span>
          </div>

          <div tabIndex={0} className="overflow-x-auto rounded-md border border-border bg-surface">
            <table className="w-full text-start border-collapse text-xs">
              <thead className="border-b border-border bg-surface-sunken text-fg-muted font-semibold">
                <tr>
                  <th className="py-3 px-4">نوع التقييم</th>
                  <th className="py-3 px-4">درجتك</th>
                  <th className="py-3 px-4">الدرجة العظمى</th>
                  <th className="py-3 px-4">النسبة المئوية</th>
                  <th className="py-3 px-4">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {grades.map((grade) => (
                  <tr key={grade.id} className="hover:bg-surface-raised transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-fg flex items-center gap-2">
                      <FileTextIcon size={14} className="text-primary" />
                      <span>
                        {grade.gradable_type.toLowerCase().includes('assignment')
                          ? 'واجب منزلي'
                          : grade.gradable_type === 'OfflineAssessment'
                          ? 'اختبار ورقي'
                          : 'اختبار دراسي'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-primary text-sm font-mono">
                      {grade.score}
                    </td>
                    <td className="py-3.5 px-4 text-fg-muted font-mono">{grade.max_score}</td>
                    <td className="py-3.5 px-4 font-bold text-fg font-mono">
                      {formatPercent(grade.percentage)}
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant={grade.is_published ? 'success' : 'neutral'}>
                        {grade.is_published ? 'منشورة' : 'تحت المراجعة'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
