'use client';

/**
 * R7B — Student Attendance Page
 * Built using Design System Primitives and Semantic Tokens.
 */

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { attendanceApi } from '../../../lib/attendance-api';
import type { StudentAttendanceSummary } from '../../../types';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { PageHeader } from '../../../components/ui/page-header';
import { StatCard } from '../../../components/ui/stat-card';
import { Tabs } from '../../../components/ui/tabs';
import { ProgressBar } from '../../../components/ui/progress-bar';
import { CalendarWeek, CalendarEvent } from '../../../components/ui/calendar-week';
import { EmptyState } from '../../../components/ui/empty-state';
import { SkeletonTable } from '../../../components/ui/skeleton';
import { QrCodeIcon } from '../../../components/icons';

import { CalendarDays } from 'lucide-react';
import { formatDateTime, formatNumber, formatPercent, formatTime } from '../../../lib/format';
import { apiMessage } from '../../../lib/api-message';
export default function StudentAttendancePage() {
  const [data, setData] = useState<StudentAttendanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'present' | 'absent' | 'late' | 'excused'>('all');

  useEffect(() => {
    const loadAttendance = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await attendanceApi.getMyAttendance();
        setData(res);
      } catch (err: unknown) {
        const e = err as { response?: { data?: { message?: string } } };
        setError(apiMessage(e, 'ما قدرنا نحمّل سجل حضورك.'));
      } finally {
        setLoading(false);
      }
    };

    loadAttendance();
  }, []);

  const summary = data?.summary || {
    total_records: 0,
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
    attended: 0,
    attendance_rate: null,
  };

  const filteredRecords = useMemo(() => {
    return (data?.records || []).filter((r) => {
      if (statusFilter === 'all') return true;
      return r.status === statusFilter;
    });
  }, [data, statusFilter]);

  // Convert records to CalendarEvents for CalendarWeek
  const calendarEvents: CalendarEvent[] = useMemo(() => {
    // Records without any date cannot be placed on the calendar (never invent "today").
    return (data?.records || [])
      .filter((r) => r.session?.session_date || r.session?.starts_at || r.recorded_at)
      .map((r) => {
      const d = new Date((r.session?.session_date || r.session?.starts_at || r.recorded_at) as string);
      const dayIdx = d.getDay(); // 0 is Sunday
      const statusLabel =
        r.status === 'present'
          ? 'حاضر'
          : r.status === 'late'
          ? 'متأخر'
          : r.status === 'excused'
          ? 'معذور'
          : 'غائب';

      return {
        id: r.id,
        dayIndex: dayIdx,
        title: `${r.session?.school_class?.name || 'حصة'}: ${statusLabel}`,
        time: formatTime(d),
        category: 'attendance',
      };
    });
  }, [data]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'present':
        return <Badge variant="success">حاضر</Badge>;
      case 'late':
        return <Badge variant="warning">متأخر</Badge>;
      case 'excused':
        return <Badge variant="info">غياب بعذر</Badge>;
      case 'absent':
      default:
        return <Badge variant="danger">غائب</Badge>;
    }
  };

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title="سجل الحضور"
        description="تابع حضورك في كل مجموعة وحصة، وكيف تسجّل حضورك، ونسبة انضباطك."
        breadcrumbs={[
          { label: 'الرئيسية', href: '/student/dashboard' },
          { label: 'سجل الحضور' },
        ]}
        badge={
          <Badge variant={summary.attendance_rate === null ? 'neutral' : summary.attendance_rate >= 80 ? 'success' : 'warning'}>
            نسبة الحضور: {summary.attendance_rate === null ? 'ما انسجّل شي' : formatPercent(summary.attendance_rate)}
          </Badge>
        }
        actions={
          <Link href="/student/card">
            <Button variant="primary" className="flex items-center gap-2">
              <QrCodeIcon size={16} />
              <span>افتح بطاقتي (QR)</span>
            </Button>
          </Link>
        }
      />

      {error && (
        <div className="p-4 rounded-md bg-danger-subtle border border-danger/30 text-danger text-xs font-semibold">
          {error}
        </div>
      )}

      {loading ? (
        <SkeletonTable rows={4} cols={6} />
      ) : (
        <>
          {/* Summary Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <StatCard
              title="نسبة انضباطك"
              value={summary.attendance_rate === null ? '—' : formatPercent(summary.attendance_rate)}
              variant="emerald"
            />
            <StatCard
              title="إجمالي الجلسات"
              value={summary.total_records}
              variant="default"
            />
            <StatCard
              title="حاضر"
              value={summary.present}
              variant="emerald"
            />
            <StatCard
              title="متأخر"
              value={summary.late}
              variant="amber"
            />
            <StatCard
              title="غياب بعذر"
              value={summary.excused}
              variant="lime"
            />
            <StatCard
              title="غائب"
              value={summary.absent}
              variant="purple"
            />
          </div>

          {/* Week Calendar Visualization */}
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-fg">حصص هذا الأسبوع</h3>
            <CalendarWeek events={calendarEvents} />
          </div>

          {/* Classes Breakdown */}
          {data?.classes && data.classes.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-fg">حضورك في كل مجموعة</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {data.classes.map((c) => (
                  <Card key={c.class_id} className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-fg truncate">{c.class_name}</h4>
                      <Badge variant={c.attendance_rate === null ? 'neutral' : c.attendance_rate >= 80 ? 'success' : 'warning'}>
                        {c.attendance_rate === null ? '—' : formatPercent(c.attendance_rate)}
                      </Badge>
                    </div>
                    <ProgressBar
                      value={c.attendance_rate ?? 0}
                      variant={(c.attendance_rate ?? 0) >= 80 ? 'success' : 'warning'}
                      size="sm"
                    />
                    <div className="flex items-center justify-between text-xs text-fg-muted pt-1">
                      <span>إجمالي الجلسات: {c.total_sessions}</span>
                      <span>حضرت: {c.present + c.late}</span>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Live online sessions: their own line, never mixed with the class attendance */}
          {data?.live && data.live.expected > 0 && (
            <Card className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-fg">حضور البث المباشر (أونلاين)</h3>
                  <p className="text-xs text-fg-muted">محسوب لحاله، وما يدخل في نسبة حضور الحصص.</p>
                </div>
                <Badge variant="info">
                  حضرت {formatNumber(data.live.attended)} من {formatNumber(data.live.expected)}
                </Badge>
              </div>
              <ul className="divide-y divide-border-subtle">
                {data.live.meetings.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-fg">{m.title}</p>
                      <p className="text-fg-muted">{m.course_title ? `${m.course_title} · ` : ''}{formatDateTime(m.start_time)}</p>
                    </div>
                    <Badge variant={m.attended ? 'success' : 'neutral'}>{m.attended ? 'حضرت' : 'ما دخلت'}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Detailed Records Table */}
          <Card className="p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <h3 className="text-sm font-bold text-fg">تفاصيل كل حصة</h3>
              <Tabs
                tabs={[
                  { id: 'all', label: 'الكل' },
                  { id: 'present', label: 'حاضر' },
                  { id: 'late', label: 'متأخر' },
                  { id: 'excused', label: 'بعذر' },
                  { id: 'absent', label: 'غائب' },
                ]}
                activeTab={statusFilter}
                onChange={(t) => setStatusFilter(t as any)}
              />
            </div>

            {filteredRecords.length === 0 ? (
              <EmptyState
                title="ما فيه سجلات تطابق"
                description="ما لقينا حصص تطابق الفلتر اللي اخترته."
                icon={<CalendarDays size={20} strokeWidth={1.75} aria-hidden />}
              />
            ) : (
              <div tabIndex={0} className="overflow-x-auto rounded-md border border-border bg-surface">
                <table className="w-full text-start border-collapse text-xs">
                  <thead className="border-b border-border bg-surface-sunken text-fg-muted font-semibold">
                    <tr>
                      <th className="py-3 px-4">الفصل / المجموعة</th>
                      <th className="py-3 px-4">تاريخ ووقت الجلسة</th>
                      <th className="py-3 px-4">طريقة الرصد</th>
                      <th className="py-3 px-4">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredRecords.map((r) => (
                      <tr key={r.id} className="hover:bg-surface-raised transition-colors">
                        <td className="py-3.5 px-4 font-semibold text-fg">
                          {r.session?.school_class?.name || 'فصل دراسي'}
                          {r.is_makeup && (
                            <span className="block font-normal text-fg-muted">
                              تعويض{r.makeup_for ? ` عن «${r.makeup_for.title}» ${formatDateTime(r.makeup_for.starts_at)}` : ''}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-fg font-mono">
                          {formatDateTime(r.session?.session_date || r.session?.starts_at || r.recorded_at)}
                        </td>
                        <td className="py-3.5 px-4 text-fg-muted">
                          {r.attendance_mode === 'qr'
                            ? 'مسح كود QR'
                            : r.attendance_mode === 'manual'
                            ? 'رصد يدوي من المعلم'
                            : 'نظامي'}
                        </td>
                        <td className="py-3.5 px-4">{getStatusBadge(r.status)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
