'use client';

import { Can } from '../../../../components/guards/Can';
import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { attendanceApi, type StudyMode } from '../../../../lib/attendance-api';
import { adminApi } from '../../../../lib/admin-api';
import type { Classroom, SchoolClass } from '../../../../types';
import { BuildingIcon, CalendarIcon, ClockIcon, PlusIcon, QrCodeIcon, TrashIcon, UsersIcon, IconBack } from '../../../../components/icons';

import { X } from 'lucide-react';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { AddStudentModal } from '../../../../features/classes/add-student-modal';
import { ClassFormModal } from '../../../../features/classes/class-form-modal';
import { SESSION_STATUS, STUDY_MODES } from '../../../../features/attendance/labels';
import { useCan } from '../../../../hooks/useCan';
import { formatDateTime, formatNumber } from '../../../../lib/format';
import { partial } from '../../../../lib/partial-failure';
import { Select } from '../../../../components/ui/select';
import { DatePicker } from '../../../../components/ui/date-picker';
import { AssistantsPanel } from '../../../../features/assistants/assistants-panel';
import { useToast } from '../../../../components/ui/toast';
import { useConfirm } from '../../../../components/ui/confirm-dialog';
import { apiMessage } from '../../../../lib/api-message';
export default function TeacherClassDetailPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const params = useParams();
  const router = useRouter();
  const classId = params?.id as string;

  const [classData, setClassData] = useState<SchoolClass | null>(null);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const canManageStudents = useCan('classes.manage_students');
  const [editing, setEditing] = useState(false);
  const [modeSavingId, setModeSavingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Tabs
  const [activeTab, setActiveTab] = useState<'students' | 'sessions'>('students');

  // Add Student Modal
  const [isAddingStudent, setIsAddingStudent] = useState(false);

  // Schedule Session Modal
  const [isSchedulingSession, setIsSchedulingSession] = useState(false);
  const [sessionSubmitting, setSessionSubmitting] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionClassroomId, setSessionClassroomId] = useState('');
  const [sessionStartsAt, setSessionStartsAt] = useState('');
  const [sessionMode, setSessionMode] = useState<'both' | 'qr' | 'manual'>('both');
  const [sessionTimingMode, setSessionTimingMode] = useState<'scheduled' | 'open'>('scheduled');

  const loadData = useCallback(async () => {
    if (!classId) return;
    try {
      setLoading(true);
      setError(null);
      const data = await attendanceApi.getClass(classId);
      setClassData(data);

      // Load classrooms if class has a branch
      if (data.branch_id) {
        adminApi.getBranch(data.branch_id).then((b) => {
          if (b.classrooms) setClassrooms(b.classrooms);
        }).catch(partial(undefined));
      }
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setError(apiMessage(e, 'ما قدرنا نحمّل بيانات المجموعة.'));
    } finally {
      setLoading(false);
    }
  }, [classId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleModeChange = async (studentId: string, mode: StudyMode) => {
    setModeSavingId(studentId);
    try {
      await attendanceApi.setStudentMode(classId, studentId, mode);
      setClassData((prev) => prev && { ...prev, students: prev.students?.map((s) => (s.id === studentId ? { ...s, pivot: { ...s.pivot, mode } } : s)) });
      toast.success('تغيّرت طريقة الدراسة');
    } catch (err: unknown) {
      toast.fromError(err, 'ما قدرنا نغيّر طريقة الدراسة');
    } finally {
      setModeSavingId(null);
    }
  };

  const handleDeleteClass = async () => {
    const ok = await confirm({
      title: 'حذف الشعبة',
      description: 'لو للشعبة حصص أو اختبارات تتأرشف وتبقى سجلاتها، ولو ما لها تنحذف نهائي. متأكد؟',
      confirmText: 'احذف',
    });
    if (!ok) return;
    try {
      const { archived } = await attendanceApi.deleteClass(classId);
      toast.success(archived ? 'تأرشفت الشعبة وسجلاتها محفوظة' : 'انحذفت الشعبة');
      if (archived) await loadData();
      else router.push('/teacher/classes');
    } catch (err: unknown) {
      toast.fromError(err, 'ما قدرنا نحذف الشعبة');
    }
  };

  const handleRemoveStudent = async (studentId: string, studentName: string) => {
    const ok = await confirm({
      title: 'إزالة طالب من المجموعة',
      description: `متأكد تبي تشيل الطالب "${studentName}" من المجموعة؟`,
      confirmText: 'إزالة',
    });
    if (!ok) return;
    try {
      await attendanceApi.removeStudent(classId, studentId);
      await loadData();
      toast.success('تمت إزالة الطالب من المجموعة');
    } catch (err: unknown) {
      toast.fromError(err, 'ما قدرنا نشيل الطالب');
    }
  };

  const handleScheduleSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionTitle.trim()) return;

    try {
      setSessionSubmitting(true);
      await attendanceApi.createSession(classId, {
        title: sessionTitle.trim(),
        classroom_id: sessionClassroomId || undefined,
        // A time without a zone is read as Riyadh time by the API.
        starts_at: sessionStartsAt || undefined,
        attendance_mode: sessionMode,
        timing_mode: sessionTimingMode,
        status: 'scheduled',
      });
      setSessionTitle('');
      setSessionClassroomId('');
      setSessionStartsAt('');
      setIsSchedulingSession(false);
      await loadData();
      setActiveTab('sessions');
      toast.success('تم جدولة الحصة بنجاح');
    } catch (err: unknown) {
      toast.fromError(err, 'ما قدرنا نجدول الحصة');
    } finally {
      setSessionSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center text-secondary text-sm">
        <div className="inline-block animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full mb-3" />
        <p>نجيب بيانات المجموعة...</p>
      </div>
    );
  }

  if (error || !classData) {
    return (
      <div className="p-8 rounded-2xl bg-card border border-border text-center max-w-lg mx-auto mt-12 space-y-4">
        <h3 className="text-base font-bold text-foreground">ما قدرنا نفتح المجموعة</h3>
        <p className="text-xs text-secondary">{error || 'المجموعة هذي مو موجودة.'}</p>
        <Link
          href="/teacher/classes"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
        >
          <IconBack size={14} />
          ارجع للمجموعات
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Navigation */}
      <div className="flex items-center gap-2 text-xs text-secondary">
        <Link href="/teacher/classes" className="hover:text-primary transition-colors flex items-center gap-1">
          <IconBack size={14} />
          المجموعات الدراسية
        </Link>
        <span>/</span>
        <span className="font-semibold text-foreground truncate max-w-xs">{classData.name}</span>
      </div>

      {/* Hero Header Card */}
      <div className="rounded-2xl bg-card border border-border p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-primary-subtle-fg px-2.5 py-1 rounded-sm bg-primary/10 border border-primary/20">
              {classData.code || 'CLASS'}
            </span>
            {classData.branch && (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-secondary/10 text-secondary border border-border flex items-center gap-1">
                <BuildingIcon size={12} />
                {classData.branch.name}
              </span>
            )}
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary-subtle-fg border border-primary/20">
              {classData.status === 'archived' ? 'مؤرشفة' : 'نشطة'}
            </span>
          </div>

          <h1 className="text-2xl font-bold text-foreground tracking-tight">{classData.name}</h1>

          {classData.teacher?.user && (
            <p className="text-xs text-secondary">
              المعلم المسؤول: <strong className="text-foreground">{classData.teacher.user.name}</strong>
            </p>
          )}
          <p className="text-xs text-secondary">
            المادة: <strong className="text-foreground">{classData.course?.title ?? 'غير محددة'}</strong>
            {classData.capacity ? ` · السعة ${formatNumber(classData.capacity)} طالب` : ''}
          </p>
        </div>

        {/* Quick Header Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Can permission="classes.update"><Button variant="ghost" size="sm" onClick={() => setEditing(true)}>عدّل</Button></Can>
          <Can permission="classes.delete"><Button variant="ghost" size="sm" onClick={() => void handleDeleteClass()}>احذف</Button></Can>
          {classData.status !== 'archived' && <>
          <Can permission="classes.manage_students"><button
            onClick={() => setIsAddingStudent(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-background transition-colors"
          >
            <PlusIcon size={14} />
            ضيف طالب
          </button></Can>
          <Can permission="sessions.create"><button
            onClick={() => setIsSchedulingSession(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity shadow-sm"
          >
            <CalendarIcon size={14} />
            جدول حصة
          </button></Can>
          </>}
        </div>
      </div>

      {/* Assistants (AUD-9) */}
      <AssistantsPanel target="classes" resourceId={classId} />

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <button
          onClick={() => setActiveTab('students')}
          className={`px-4 py-2 rounded-[14px] text-xs font-semibold transition-all flex items-center gap-2 ${
            activeTab === 'students'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-secondary hover:text-foreground'
          }`}
        >
          <UsersIcon size={14} />
          الطلاب ({classData.students?.length ?? 0})
        </button>

        <button
          onClick={() => setActiveTab('sessions')}
          className={`px-4 py-2 rounded-[14px] text-xs font-semibold transition-all flex items-center gap-2 ${
            activeTab === 'sessions'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-secondary hover:text-foreground'
          }`}
        >
          <CalendarIcon size={14} />
          الحصص ({classData.sessions?.length ?? 0})
        </button>
      </div>

      {/* Tab 1: Students Roster */}
      {activeTab === 'students' && (
        <div className="space-y-4">
          {(!classData.students || classData.students.length === 0) ? (
            <div className="p-12 text-center rounded-2xl bg-card border border-border space-y-3">
              <UsersIcon size={36} className="mx-auto text-secondary/40" />
              <h3 className="text-sm font-bold text-foreground">للحين ما فيه طلاب في هذه المجموعة</h3>
              <p className="text-xs text-secondary">
                ضيف الطلاب للمجموعة عشان ترصد حضورهم بكود QR أو يدوي.
              </p>
              <Can permission="classes.manage_students"><button
                onClick={() => setIsAddingStudent(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90"
              >
                <PlusIcon size={14} />
                ضيف أول طالب
              </button></Can>
            </div>
          ) : (
            <div className="rounded-2xl bg-card border border-border overflow-hidden shadow-sm">
              <div className="divide-y divide-border">
                {classData.students.map((st, idx) => (
                  <div
                    key={st.id}
                    className="p-4 sm:px-6 flex items-center justify-between gap-3 hover:bg-background/40 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-full bg-primary/10 text-primary-subtle-fg font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-foreground block truncate">
                          {st.user?.name || 'طالب'}
                        </span>
                        <div className="flex items-center gap-2 text-xs text-secondary mt-0.5">
                          <span className="font-mono bg-background px-1.5 py-0.5 rounded-xs border border-border">
                            {st.student_code}
                          </span>
                          {st.grade_level && <span>• {st.grade_level}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canManageStudents ? (
                        <Select
                          controlSize="sm"
                          className="w-36"
                          aria-label={`طريقة دراسة ${st.user?.name ?? st.student_code}`}
                          options={STUDY_MODES}
                          disabled={modeSavingId === st.id}
                          value={st.pivot?.mode ?? 'offline'}
                          onValueChange={(mode) => void handleModeChange(st.id, mode as StudyMode)}
                        />
                      ) : (
                        <Badge size="sm" variant="neutral">{STUDY_MODES.find((m) => m.value === (st.pivot?.mode ?? 'offline'))?.label}</Badge>
                      )}
                      <Can permission="classes.manage_students"><button
                        onClick={() => handleRemoveStudent(st.id, st.user?.name || st.student_code)}
                        className="text-secondary hover:text-danger p-2 rounded-sm transition-colors"
                        title="شيله من المجموعة"
                        aria-label={`شيل ${st.user?.name ?? st.student_code} من الشعبة`}
                      >
                        <TrashIcon size={14} />
                      </button></Can>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Sessions List */}
      {activeTab === 'sessions' && (
        <div className="space-y-4">
          {(!classData.sessions || classData.sessions.length === 0) ? (
            <div className="p-12 text-center rounded-2xl bg-card border border-border space-y-3">
              <CalendarIcon size={36} className="mx-auto text-secondary/40" />
              <h3 className="text-sm font-bold text-foreground">للحين ما فيه حصص لهذه المجموعة</h3>
              <p className="text-xs text-secondary">
                جدول حصص الأسبوع أو الشهر الجاي عشان تقدر تحضّر بالماسح.
              </p>
              <Can permission="sessions.create"><button
                onClick={() => setIsSchedulingSession(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90"
              >
                <PlusIcon size={14} />
                جدول أول حصة
              </button></Can>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {classData.sessions.map((sess) => (
                <div
                  key={sess.id}
                  className="rounded-xl bg-card border border-border p-5 shadow-sm space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Badge size="sm" variant={SESSION_STATUS[sess.status].variant}>{SESSION_STATUS[sess.status].label}</Badge>

                      {sess.classroom && (
                        <span className="text-xs text-secondary font-medium">
                          قاعة: {sess.classroom.name}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-foreground line-clamp-1">{sess.title}</h3>

                    <div className="flex items-center gap-1.5 text-xs text-secondary">
                      <ClockIcon size={13} />
                      <span>
                        {sess.starts_at ? formatDateTime(sess.starts_at) : '---'}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border/80 flex items-center justify-between gap-2">
                    <Link
                      href={`/staff/sessions/${sess.id}`}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-primary hover:opacity-90 text-primary-foreground font-semibold text-xs shadow-sm"
                    >
                      كشف الحضور
                    </Link>

                    <Link
                      href={`/teacher/attendance/scan/${sess.id}`}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-md border border-border text-secondary hover:text-foreground hover:bg-background text-xs font-semibold"
                      title="افتح الماسح"
                    >
                      <QrCodeIcon size={14} />
                      الماسح
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <AddStudentModal
        isOpen={isAddingStudent}
        classId={classId}
        enrolled={classData.students ?? []}
        onClose={() => setIsAddingStudent(false)}
        onAdded={() => {
          setIsAddingStudent(false);
          void loadData();
        }}
      />
      <ClassFormModal
        isOpen={editing}
        item={classData}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          void loadData();
        }}
      />

      {/* Schedule Session Modal */}
      {isSchedulingSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <CalendarIcon size={18} className="text-primary" />
                جدول حصة جديدة
              </h2>
              <button
                onClick={() => setIsSchedulingSession(false)}
                className="text-secondary hover:text-foreground text-sm font-semibold p-1"
               aria-label="إغلاق">
                
 <X size={16} strokeWidth={1.75} aria-hidden />
 </button>
            </div>

            <form onSubmit={handleScheduleSession} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-secondary mb-1">
                  عنوان الحصة <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="مثلاً: مراجعة قوانين نيوتن والجاذبية"
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3.5 py-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-secondary mb-1">موعد البداية</label>
                <DatePicker withTime aria-label="موعد البداية"
                  value={sessionStartsAt}
                  onChange={(e) => setSessionStartsAt(e.target.value)} />
              </div>

              {classrooms.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">القاعة التدريبية</label>
                  <Select className="w-full" aria-label="القاعة التدريبية"
                    value={sessionClassroomId}
                    onChange={(e) => setSessionClassroomId(e.target.value)}
                  >
                    <option className="bg-surface text-fg py-1.5" value="">بدون قاعة</option>
                    {classrooms.map((room) => (
                      <option className="bg-surface text-fg py-1.5" key={room.id} value={room.id}>
                        {room.name} (سعة {room.capacity} طالب)
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">طريقة التحضير</label>
                  <Select className="w-full" aria-label="طريقة التحضير"
                    value={sessionMode}
                    onChange={(e) => setSessionMode(e.target.value as 'both' | 'qr' | 'manual')}
                  >
                    <option className="bg-surface text-fg py-1.5" value="both">QR ويدوي مع بعض</option>
                    <option className="bg-surface text-fg py-1.5" value="qr">QR بس</option>
                    <option className="bg-surface text-fg py-1.5" value="manual">يدوي بس</option>
                  </Select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">وقت التحضير</label>
                  <Select className="w-full" aria-label="وقت التحضير"
                    value={sessionTimingMode}
                    onChange={(e) => setSessionTimingMode(e.target.value as 'scheduled' | 'open')}
                  >
                    <option className="bg-surface text-fg py-1.5" value="scheduled">حسب الموعد (سماح ٣٠ دقيقة)</option>
                    <option className="bg-surface text-fg py-1.5" value="open">مفتوح (لين تنتهي الحصة)</option>
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsSchedulingSession(false)}
                  className="px-4 py-2 rounded-lg border border-border text-xs text-secondary hover:text-foreground"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={sessionSubmitting}
                  className="px-5 py-2 rounded-lg bg-primary text-primary-foreground font-semibold text-xs hover:opacity-90 disabled:opacity-50 shadow-sm"
                >
                  {sessionSubmitting ? 'نحفظ...' : 'جدول الحصة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
