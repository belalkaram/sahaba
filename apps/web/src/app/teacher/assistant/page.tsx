'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../context/auth-context';
import { useCan } from '../../../hooks/useCan';
import { assessmentApi } from '../../../lib/assessment-api';
import { attendanceApi } from '../../../lib/attendance-api';
import { educationApi } from '../../../lib/education-api';
import type { ClassSession } from '../../../types';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { StatCard } from '../../../components/ui/stat-card';
import { PageHeader } from '../../../components/ui/page-header';
import { EmptyState } from '../../../components/ui/empty-state';
import { TaskIcon, CheckIcon, ShieldIcon, CalendarIcon, QrCodeIcon, FileTextIcon, BookOpenIcon } from '../../../components/icons';

import { CalendarDays } from 'lucide-react';
import { formatDateTime, formatNumber } from '../../../lib/format';
import { partial } from '../../../lib/partial-failure';
export default function TeachingAssistantPage() {
  const { user } = useAuth();
  const canScan = useCan('attendance.scan');
  // /grading/pending is guarded by exams.grade on the backend.
  const canGrade = useCan('exams.grade');
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  // null = unknown (no permission, or the request failed): shown as "—", never as 0.
  const [pendingGradingCount, setPendingGradingCount] = useState<number | null>(null);
  const [coursesCount, setCoursesCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadAssistantData = async () => {
      try {
        setLoading(true);

        // J-04: one grading-inbox request (same scope and count as /teacher/grading) instead of
        // N+1 requests over the first 5 courses; sessions are filtered for today from the full list.
        const [coursesList, sessionsList, pending] = await Promise.all([
          educationApi.getCourses().catch(partial([])),
          attendanceApi.getSessions().catch(partial([])),
          canGrade ? assessmentApi.getPendingGrading().catch(partial(null)) : Promise.resolve(null),
        ]);

        setCoursesCount(coursesList.length);
        setSessions(sessionsList);
        setPendingGradingCount(pending ? pending.count : null);
      } finally {
        setLoading(false);
      }
    };

    loadAssistantData();
  }, [canGrade]);

  const todaySessions = sessions
    .filter((s) => {
      if (!s.starts_at && !s.session_date) return false;
      const sessionDate = new Date(s.starts_at || s.session_date || '').toDateString();
      return sessionDate === new Date().toDateString();
    })
    .sort((a, b) => new Date(a.starts_at || a.session_date || 0).getTime() - new Date(b.starts_at || b.session_date || 0).getTime());

  return (
    <div className="space-y-6 text-start">
      {/* Header Greeting & Context */}
      <PageHeader
        title={`يا هلا ${user?.name || 'مساعد المعلم'}، هذي مهامك اليوم`}
        subtitle="مكتبك كمساعد: ترصد الحضور، تمسح الأكواد، تصحّح الواجبات، وتتابع الحصص."
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/teacher/attendance"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-primary-fg text-xs font-semibold hover:bg-primary-hover shadow-xs transition-colors"
            >
              <QrCodeIcon size={14} />
              <span>سجّل حضور على طول</span>
            </Link>
            <Link
              href="/teacher/grading"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-border bg-surface hover:bg-surface-raised text-fg text-xs font-semibold transition-colors"
            >
              <FileTextIcon size={14} />
              <span>صندوق التصحيح</span>
            </Link>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="حصص اليوم"
          value={todaySessions.length}
          subtitle="حصص تبي رصد حضور"
          icon={<CalendarIcon size={18} />}
          variant="default"
        />

        <StatCard
          title="إجابات تنتظر الرصد"
          value={pendingGradingCount ?? '—'}
          subtitle="واجبات واختبارات تنتظر التصحيح"
          icon={<TaskIcon size={18} />}
          variant={pendingGradingCount ? 'amber' : 'default'}
        />

        <StatCard
          title="المقررات اللي تتابعها"
          value={coursesCount}
          subtitle="المقررات النشطة"
          icon={<BookOpenIcon size={18} />}
          variant="default"
        />

        <StatCard
          title="صلاحيتك"
          value={canScan ? 'مصرّح بالمسح' : 'مساعد'}
          subtitle="حسب صلاحياتك"
          icon={<ShieldIcon size={18} />}
          variant="emerald"
        />
      </div>

      {/* Two Columns: Sessions Checklist + Role Permissions Boundaries */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Today Sessions & Tasks */}
        <Card className="p-6 bg-surface border border-border shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="text-sm font-bold text-fg flex items-center gap-2">
              <CalendarIcon size={16} className="text-primary" />
              <span>الحصص اللي تقدر ترصدها</span>
            </h3>
            <span className="text-xs text-fg-muted font-mono">{formatNumber(todaySessions.length)} جلسة اليوم</span>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-fg-muted">نجيب الحصص...</div>
          ) : todaySessions.length === 0 ? (
            <EmptyState
              icon={<CalendarDays size={20} strokeWidth={1.75} aria-hidden />}
              title="ما فيه حصص اليوم"
              description="ما فيه حصص تبي رصد حضور الحين."
            />
          ) : (
            <div className="space-y-3">
              {todaySessions.map((session) => (
                <div
                  key={session.id}
                  className="p-3.5 rounded-md bg-surface-raised border border-border flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <h4 className="font-bold text-fg">{session.school_class?.name || 'فصل دراسي'}</h4>
                    <p className="text-xs text-fg-muted mt-0.5">
                      الموعد: {session.starts_at ? formatDateTime(session.starts_at) : 'حصة حضورية'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={session.status === 'completed' ? 'neutral' : 'success'}>
                      {session.status === 'completed' ? 'مكتملة' : 'شغّال عليها'}
                    </Badge>
                    <Link
                      href={`/teacher/attendance/scan/${session.id}`}
                      className="px-2.5 py-1 rounded-sm bg-primary text-primary-fg text-xs font-semibold hover:bg-primary-hover transition-colors shadow-xs"
                    >
                      افتح الماسح
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Right Column: Roles & Permission Invariants */}
        <Card className="p-6 bg-surface border border-border shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="text-sm font-bold text-fg flex items-center gap-2">
              <ShieldIcon size={16} className="text-primary" />
              <span>وش تقدر تسوي ووش لا</span>
            </h3>
            <Badge variant="info">مساعد أكاديمي</Badge>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-md bg-surface-raised border border-border flex items-start gap-3">
              <span className="p-1 rounded-sm bg-success-subtle text-success shrink-0 mt-0.5">
                <CheckIcon size={14} />
              </span>
              <div>
                <b className="text-fg block">تسجّل الحضور والغياب وتمسح الأكواد</b>
                <p className="text-fg-muted mt-0.5 leading-relaxed">
                  تقدر تمسح أكواد الطلاب بكاميرا الجوال أو ترصد يدوي في القاعة.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-md bg-surface-raised border border-border flex items-start gap-3">
              <span className="p-1 rounded-sm bg-success-subtle text-success shrink-0 mt-0.5">
                <CheckIcon size={14} />
              </span>
              <div>
                <b className="text-fg block">تصحّح الواجبات وترصد الدرجات المبدئية</b>
                <p className="text-fg-muted mt-0.5 leading-relaxed">
                  تراجع تسليمات الطلاب وتكتب تقييمك وملاحظاتك في صندوق التصحيح.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-md bg-surface-raised border border-border flex items-start gap-3">
              <span className="p-1 rounded-sm bg-danger-subtle text-danger shrink-0 mt-0.5">
                <ShieldIcon size={14} />
              </span>
              <div>
                <b className="text-fg block">ما تقدر تحذف مقررات، ولا تغيّر أسعار، ولا تعدّل إعدادات المؤسسة</b>
                <p className="text-fg-muted mt-0.5 leading-relaxed">
                  هذي لمدير المؤسسة والمعلم المشرف بس، عشان نحمي السجلات المالية والتعليمية.
                </p>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
