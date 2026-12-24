'use client';

import { Can } from '../../../components/guards/Can';
import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CalendarDays, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { PageHeader } from '../../../components/ui/page-header';
import { Card, CardHeader } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Select } from '../../../components/ui/select';
import { Modal } from '../../../components/ui/modal';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { useToast } from '../../../components/ui/toast';
import { useConfirm } from '../../../components/ui/confirm-dialog';
import { attendanceApi } from '../../../lib/attendance-api';
import { adminApi, type Classroom } from '../../../lib/admin-api';
import { partial } from '../../../lib/partial-failure';
import { useCan } from '../../../hooks/useCan';
import { formatDateTime, formatNumber } from '../../../lib/format';
import type { SchoolClass } from '../../../types';
import { ScheduleSlotModal } from '../../../features/schedule/schedule-slot-modal';
import { academyToday, SESSION_STATUS } from '../../../features/attendance/labels';
import { scheduleApi, type ClassScheduleItem, type WeeklyScheduleResponse } from '../../../features/schedule/api';

const DAYS = [
  { value: '6', label: 'السبت' },
  { value: '0', label: 'الأحد' },
  { value: '1', label: 'الإثنين' },
  { value: '2', label: 'الثلاثاء' },
  { value: '3', label: 'الأربعاء' },
  { value: '4', label: 'الخميس' },
  { value: '5', label: 'الجمعة' },
];

const DAY_LABEL: Record<number, string> = {
  0: 'الأحد',
  1: 'الإثنين',
  2: 'الثلاثاء',
  3: 'الأربعاء',
  4: 'الخميس',
  5: 'الجمعة',
  6: 'السبت',
};

/**
 * SEG-10 (P5 / OD-30): Weekly schedule calendar, recurring class schedule rules,
 * idempotent session generation, and live conflict / capacity warnings.
 */
export default function StaffWeeklySchedulePage() {
  const toast = useToast();
  const confirm = useConfirm();
  // GET /branches needs branches.view or classrooms.view; a teacher without them schedules without a hall
  // instead of triggering a 403 on every load.
  const canListRooms = useCan(['branches.view', 'classrooms.view']);

  const [weekly, setWeekly] = useState<WeeklyScheduleResponse | null>(null);
  const [schedules, setSchedules] = useState<ClassScheduleItem[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  // Create recurring schedule modal
  const [openCreate, setOpenCreate] = useState(false);
  const [classId, setClassId] = useState('');
  const [classroomId, setClassroomId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState('6');
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('17:30');
  const [effectiveFrom, setEffectiveFrom] = useState(academyToday);
  const [effectiveUntil, setEffectiveUntil] = useState('');
  const [title, setTitle] = useState('');
  const [generateWeeks, setGenerateWeeks] = useState('4');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<ClassScheduleItem | null>(null);
  const [courseId, setCourseId] = useState('');
  const [generatingId, setGeneratingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const [w, sc, cls, branches] = await Promise.all([
        scheduleApi.weekly(),
        scheduleApi.listSchedules(),
        attendanceApi.getClasses().catch(partial([])),
        canListRooms ? adminApi.getBranches().catch(partial([])) : Promise.resolve([]),
      ]);
      setWeekly(w);
      setSchedules(sc);
      setClasses(cls);
      const rooms = branches.flatMap((b) => (b.classrooms ?? []).map((r) => ({ ...r, name: `${b.name} — ${r.name}` })));
      setClassrooms(rooms);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [canListRooms]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classId) {
      toast.warning('اختر المجموعة أولاً');
      return;
    }
    setSaving(true);
    try {
      const res = await scheduleApi.createSchedule(classId, {
        classroom_id: classroomId || undefined,
        day_of_week: Number(dayOfWeek),
        start_time: startTime,
        end_time: endTime,
        effective_from: effectiveFrom,
        effective_until: effectiveUntil || undefined,
        title: title.trim() || undefined,
        generate_weeks: Number(generateWeeks) || 0,
      });
      toast.success(
        'تم حفظ الموعد المتكرر',
        res.generated_count > 0 ? `تم توليد ${formatNumber(res.generated_count)} حصة تلقائياً.` : undefined,
      );
      if (res.warnings.length > 0) {
        toast.warning('تنبيه سعة القاعة', res.warnings[0].message);
      }
      setOpenCreate(false);
      setTitle('');
      void load();
    } catch (err) {
      toast.fromError(err, 'تعذر حفظ الموعد (قد يوجد تعارض في القاعة أو المعلم)');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerate = async (id: string) => {
    setGeneratingId(id);
    try {
      const res = await scheduleApi.generateSessions(id);
      toast.success(
        'تم تحديث الحصص',
        `أُنشئت ${formatNumber(res.created_count)} حصة جديدة (تم تخطي ${formatNumber(res.skipped_existing)} موجودة مسبقاً).`,
      );
      if (res.skipped_conflicts.length > 0) {
        toast.warning('تخطي مواعيد متعارضة', `تم تخطي ${formatNumber(res.skipped_conflicts.length)} موعد بسبب تعارض.`);
      }
      void load();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نولّد الحصص');
    } finally {
      setGeneratingId(null);
    }
  };

  const handleDelete = async (item: ClassScheduleItem) => {
    const ok = await confirm({
      title: 'حذف الموعد الأسبوعي',
      description: `متأكد تبي تحذف الموعد الأسبوعي ليوم ${DAY_LABEL[item.day_of_week] ?? ''} (${item.start_time} - ${item.end_time})؟ الحصص المولّدة سابقاً لن تُحذف.`,
      confirmText: 'حذف',
    });
    if (!ok) return;
    try {
      await scheduleApi.deleteSchedule(item.id);
      toast.success('تم حذف الموعد الأسبوعي');
      void load();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نحذف الموعد');
    }
  };

  const subjects = [...new Map(classes.flatMap((c) => (c.course?.id ? [[c.course.id, c.course.title] as const] : []))).entries()];
  const weekSessions = (weekly?.sessions ?? []).filter((s) => !courseId || s.school_class?.course_id === courseId);
  const shownSchedules = schedules.filter((sc) => !courseId || sc.school_class?.course?.id === courseId);

  if (failed) return <ErrorState onRetry={() => void load()} />;

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title="الجدول الأسبوعي"
        subtitle="إدارة الجداول المتكررة للقاعات والمجموعات مع منع تعارض القاعة والمعلم تلقائياً."
        actions={
          <Can permission="schedules.create"><Button variant="primary" size="sm" onClick={() => setOpenCreate(true)} className="inline-flex items-center gap-1.5">
            <Plus size={15} aria-hidden /> موعد أسبوعي جديد
          </Button></Can>
        }
      />

      {subjects.length > 1 && (
        <Select
          className="sm:max-w-xs"
          aria-label="تصفية حسب المادة"
          value={courseId}
          onValueChange={setCourseId}
          options={[{ value: '', label: 'كل المواد' }, ...subjects.map(([value, label]) => ({ value, label }))]}
        />
      )}

      {weekly && weekly.warnings.length > 0 && (
        <div role="alert" className="space-y-2 rounded-xl border border-warning/30 bg-warning-subtle p-4 text-warning-subtle-fg">
          <p className="flex items-center gap-2 text-sm font-bold">
            <AlertTriangle size={18} aria-hidden /> تنبيهات السعة لهذا الأسبوع
          </p>
          <ul className="list-disc ps-5 text-xs space-y-1">
            {weekly.warnings.map((w, idx) => (
              <li key={idx}>
                {w.class_name ? `${w.class_name}: ` : ''}
                {w.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <Card className="p-5 space-y-4">
        <CardHeader
          title="حصص هذا الأسبوع"
          description={weekly ? `من ${weekly.week_start} إلى ${weekly.week_end}` : undefined}
        />
        {loading ? (
          <div className="h-32 animate-pulse rounded-lg bg-surface-muted" />
        ) : weekSessions.length === 0 ? (
          <EmptyState
            compact
            icon={<CalendarDays size={22} aria-hidden />}
            title="لا توجد حصص مجدولة هذا الأسبوع"
            description="أضف موعداً أسبوعياً متكرراً لتوليد الحصص تلقائياً."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {weekSessions.map((s) => (
              <div key={s.id} className="rounded-lg border border-border bg-surface-raised p-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-sm text-fg">{s.title || s.school_class?.name || 'حصة'}</p>
                  <Badge variant={SESSION_STATUS[s.status].variant} size="sm">{SESSION_STATUS[s.status].label}</Badge>
                </div>
                <p className="text-xs text-fg-muted">{formatDateTime(s.starts_at)}</p>
                {s.school_class && <p className="text-xs text-fg-muted">{s.school_class.name}{s.school_class.course && ` · ${s.school_class.course.title}`}</p>}
                {s.classroom && <p className="text-xs text-primary font-medium">القاعة: {s.classroom.name}</p>}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5 space-y-4">
        <CardHeader title="القواعد الأسبوعية المتكررة" description="يتم توليد الحصص منها بشكل آمن بدون تكرار أو تعارض." />
        {loading ? (
          <div className="h-28 animate-pulse rounded-lg bg-surface-muted" />
        ) : shownSchedules.length === 0 ? (
          <EmptyState
            compact
            title="لا توجد جداول متكررة بعد"
            description="أنشئ قاعدة أسبوعية لربط المجموعة بقاعة وموعد ثابت."
          />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {shownSchedules.map((sc) => (
              <li key={sc.id} className="flex flex-col gap-3 py-3.5 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-fg">{sc.school_class?.name || sc.title || 'مجموعة'}</p>
                    <Badge variant="neutral" size="sm">
                      كل {DAY_LABEL[sc.day_of_week] ?? sc.day_of_week}
                    </Badge>
                    <span className="ltr-isolate text-xs font-mono font-semibold text-primary">
                      {sc.start_time} - {sc.end_time}
                    </span>
                  </div>
                  <p className="text-xs text-fg-muted">
                    {sc.school_class?.course ? `${sc.school_class.course.title} · ` : ''}
                    {sc.classroom ? `القاعة: ${sc.classroom.name}` : 'بدون قاعة محددة'} · يبدأ من {sc.effective_from.slice(0, 10)}
                    {sc.effective_until ? ` حتى ${sc.effective_until.slice(0, 10)}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Can permission="schedules.update"><Button size="sm" variant="ghost" icon={<Pencil size={14} aria-hidden />} onClick={() => setEditing(sc)}>عدّل</Button></Can>
                  <Can permission="schedules.update"><Button
                    size="sm"
                    variant="outline"
                    isLoading={generatingId === sc.id}
                    onClick={() => void handleGenerate(sc.id)}
                    className="inline-flex items-center gap-1"
                  >
                    <RefreshCw size={14} aria-hidden /> توليد حصص
                  </Button></Can>
                  <Can permission="schedules.delete"><Button size="sm" variant="danger" onClick={() => void handleDelete(sc)} className="inline-flex items-center gap-1">
                    <Trash2 size={14} aria-hidden /> حذف
                  </Button></Can>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ScheduleSlotModal
        slot={editing}
        days={DAYS}
        rooms={canListRooms ? classrooms.map((r) => ({ value: r.id, label: `${r.name} (سعة ${r.capacity})` })) : null}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          void load();
        }}
      />

      <Modal isOpen={openCreate} onClose={() => !saving && setOpenCreate(false)} title="إضافة موعد أسبوعي متكرر" size="md">
        <form onSubmit={handleCreate} className="space-y-4">
          <Select
            label="المجموعة *"
            options={[
              { value: '', label: 'اختر المجموعة…' },
              ...classes.filter((c) => c.status !== 'archived').map((c) => ({ value: c.id, label: c.course ? `${c.name} · ${c.course.title}` : c.name })),
            ]}
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
          />
          <Select
            label="القاعة / المكان (اختياري)"
            options={[
              { value: '', label: 'بدون قاعة محددة' },
              ...classrooms.map((r) => ({ value: r.id, label: `${r.name} (سعة ${r.capacity})` })),
            ]}
            value={classroomId}
            onChange={(e) => setClassroomId(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select label="اليوم *" options={DAYS} value={dayOfWeek} onChange={(e) => setDayOfWeek(e.target.value)} />
            <Input label="من *" type="time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            <Input label="إلى *" type="time" required value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="يبدأ من *" type="date" required value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
            <Input label="ينتهي في (اختياري)" type="date" value={effectiveUntil} onChange={(e) => setEffectiveUntil(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="عنوان الحصة (اختياري)" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Input
              label="توليد حصص مسبقاً (عدد الأسابيع)"
              type="number"
              min="0"
              max="16"
              value={generateWeeks}
              onChange={(e) => setGenerateWeeks(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setOpenCreate(false)} disabled={saving}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              حفظ الموعد
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
