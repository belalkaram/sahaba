'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { educationApi } from '../../../lib/education-api';
import type { Student, StudentAnalyticsSnapshot } from '../../../types';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { EmptyState } from '../../../components/ui/empty-state';
import { Drawer } from '../../../components/ui/drawer';
import { Input } from '../../../components/ui/input';
import { PageHeader } from '../../../components/ui/page-header';
import { IconNext } from '../../../components/icons';

import { Users } from 'lucide-react';
import { formatNumber, formatPercent } from '../../../lib/format';
import { usePagedList } from '../../../hooks/use-paged-list';
import { ErrorState } from '../../../components/ui/error-state';
import { Forbidden } from '../../../components/ui/forbidden';
import { Select } from '../../../components/ui/select';
import { Button } from '../../../components/ui/button';
import { ApiError } from '../../../lib/api-client';
import { waapiApi } from '../../../features/waapi/api';
import { useTenantKind } from '../../../hooks/useTenantKind';
interface StudentProfile extends Student {
  analytics?: StudentAnalyticsSnapshot;
}

export default function TeacherStudentsPage() {
  const kind = useTenantKind();
  // ADR-012: a creator's subscribers are adults, with no grade, no attendance and no access code.
  const creator = kind.isCreator;
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedStudent, setSelectedStudent] = useState<StudentProfile | null>(null);
  const [waMessage, setWaMessage] = useState('');
  const [waSending, setWaSending] = useState(false);
  const [waFeedback, setWaFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  useEffect(() => {
    setWaMessage('');
    setWaFeedback(null);
  }, [selectedStudent?.id]);

  const handleSendStudentWhatsApp = async () => {
    if (!selectedStudent || !waMessage.trim()) return;
    setWaSending(true);
    setWaFeedback(null);
    try {
      await waapiApi.sendStudentWhatsApp(selectedStudent.id, { message: waMessage.trim() });
      setWaFeedback({ tone: 'success', text: 'تم إرسال الرسالة للطالب على واتساب بنجاح.' });
      setWaMessage('');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'تعذر إرسال الرسالة على واتساب.';
      setWaFeedback({ tone: 'danger', text: msg });
    } finally {
      setWaSending(false);
    }
  };

  // Search runs on the server: wait for the typing to settle before asking.
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(searchQuery.trim()), 350);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  // 20 rows per request; analytics come back in the same response (no request per student).
  const list = usePagedList<StudentProfile>(
    (page) =>
      educationApi
        .getStudentsPage({
          page,
          perPage: 20,
          search: debouncedSearch,
          gradeLevel: gradeFilter === 'ALL' ? undefined : gradeFilter,
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          withAnalytics: true,
        })
        .then((r) => ({ items: r.items as StudentProfile[], total: r.total, lastPage: r.lastPage })),
    `${debouncedSearch}|${gradeFilter}|${statusFilter}`,
  );
  const students = list.items;
  const filteredStudents = students; // already filtered by the server
  const loading = list.loading;

  if (list.error === 'forbidden') return <Forbidden title="غير مصرح" description={`ما عندك صلاحية تشوف ${kind.learners}.`} />;

  return (
    <div className="space-y-6 text-start">
      {/* Header */}
      <PageHeader
        title={creator ? 'المشتركين' : 'الطلاب'}
        subtitle={creator ? 'كل المشتركين في محتواك: بيانات تواصلهم، واشتراكاتهم، وأجهزتهم.' : 'كل طلابك: حضورهم، وبيانات تواصلهم، وأجهزتهم.'}
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="success">{creator ? `عدد المشتركين: ${formatNumber(list.total)}` : `عدد الطلاب: ${formatNumber(list.total)} طالب`}</Badge>
            <Badge variant="info">المعروض الحين: {formatNumber(students.length)}</Badge>
          </div>
        }
      />

      {/* Filter and Search Bar */}
      <Card className="p-4 bg-surface border-border shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            placeholder={creator ? 'الاسم أو الإيميل أو الجوال' : 'دوّر بالاسم أو كود الطالب أو الإيميل أو الجوال...'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full"
          />

          {!creator && (
          <Select className="w-full"
            aria-label="تصفية حسب الصف"
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
          >
            <option className="bg-surface text-fg py-1.5" value="ALL">كل الصفوف</option>
            <option className="bg-surface text-fg py-1.5" value="الصف الأول الثانوي">الصف الأول الثانوي</option>
            <option className="bg-surface text-fg py-1.5" value="الصف الثاني الثانوي">الصف الثاني الثانوي</option>
            <option className="bg-surface text-fg py-1.5" value="الصف الثالث الثانوي">الصف الثالث الثانوي</option>
          </Select>
          )}

          <Select className="w-full"
            aria-label="تصفية حسب الحالة"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option className="bg-surface text-fg py-1.5" value="ALL">كل الحالات</option>
            <option className="bg-surface text-fg py-1.5" value="active">منتظم</option>
            <option className="bg-surface text-fg py-1.5" value="suspended">معلّق</option>
          </Select>
        </div>
      </Card>

      {/* Main Students Table */}
      <Card className="p-6 bg-surface border border-border shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-fg">{creator ? 'قائمة المشتركين' : 'قائمة الطلاب'}</h2>
          <span className="text-xs text-fg-muted">{creator ? 'اضغط على أي مشترك وتشوف ملفه كامل' : 'اضغط على أي طالب وتشوف ملفه كامل'}</span>
        </div>

        {list.error === 'failed' ? (
          <ErrorState title={`ما قدرنا نحمّل ${kind.learners}`} description="تأكد من الاتصال وجرّب مرة ثانية." onRetry={list.retry} />
        ) : loading ? (
          <div className="text-center text-xs text-fg-muted py-12">
            <div className="inline-block animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full mb-3" />
            <p>نجيب بيانات {kind.learners}...</p>
          </div>
        ) : filteredStudents.length === 0 ? (
          <EmptyState
            icon={<Users size={20} strokeWidth={1.75} aria-hidden />}
            title={creator ? 'ما فيه مشتركين يطابقون' : 'ما فيه طلاب يطابقون'}
            description={creator ? 'ما لقينا مشتركين يطابقون بحثك.' : 'ما لقينا طلاب يطابقون بحثك.'}
          />
        ) : (
          <div tabIndex={0} className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="border-b border-border bg-surface-raised text-fg-muted font-semibold">
                <tr>
                  {!creator && <th className="py-3 px-3">كود الطالب</th>}
                  <th className="py-3 px-3">الاسم الكامل</th>
                  {!creator && <th className="py-3 px-3">الصف الدراسي</th>}
                  {!creator && <th className="py-3 px-3">نسبة الحضور</th>}
                  {!creator && <th className="py-3 px-3">المعدل العام</th>}
                  <th className="py-3 px-3">الحالة</th>
                  <th className="py-3 px-3 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredStudents.map((student) => (
                  <tr
                    key={student.id}
                    onClick={() => setSelectedStudent(student)}
                    className="hover:bg-surface-raised/60 cursor-pointer transition-colors"
                  >
                    {!creator && (
                      <td className="py-4 px-3 font-mono font-bold text-primary">
                        {student.student_code}
                      </td>
                    )}
                    <td className="py-4 px-3 font-semibold text-fg">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-full bg-primary-subtle border border-primary/20 text-primary-subtle-fg font-bold text-xs flex items-center justify-center shrink-0">
                          {(student.user?.name || 'ط').slice(0, 1)}
                        </div>
                        <div>
                          <span>{student.user?.name || `${kind.learner} بدون اسم`}</span>
                          <span className="block text-xs text-fg-muted font-mono" dir="ltr">
                            {student.user?.email || '—'}
                          </span>
                        </div>
                      </div>
                    </td>
                    {!creator && (
                      <>
                    <td className="py-4 px-3 text-fg-muted">{student.grade_level || '—'}</td>
                    <td className="py-4 px-3 font-semibold font-mono">
                      <span className={student.analytics?.attendance_rate == null ? 'text-fg-muted' : student.analytics.attendance_rate >= 85 ? 'text-success' : 'text-danger'}>
                        {formatPercent(student.analytics?.attendance_rate)}
                      </span>
                    </td>
                    <td className="py-4 px-3 font-semibold font-mono">
                      <span className={(student.analytics?.overall_score ?? 0) >= 80 ? 'text-primary' : 'text-warning'}>
                        {formatPercent(student.analytics?.overall_score)}
                      </span>
                    </td>
                      </>
                    )}
                    <td className="py-4 px-3">
                      {student.status === 'active' ? (
                        <Badge variant="success">{creator ? 'نشط' : 'منتظم'}</Badge>
                      ) : (
                        <Badge variant="danger">{creator ? 'موقوف' : 'معلق'}</Badge>
                      )}
                    </td>
                    <td className="py-4 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-2">
                        <Link
                          href={`/teacher/students/${student.id}`}
                          className="px-3 py-1.5 rounded-sm bg-primary hover:bg-primary-hover text-primary-fg text-xs font-semibold transition-colors shadow-xs"
                        >
                          الملف كامل
                        </Link>
                        <button
                          onClick={() => setSelectedStudent(student)}
                          className="px-2.5 py-1.5 rounded-sm border border-border bg-surface hover:bg-surface-raised text-fg-muted text-xs font-medium transition-colors"
                        >
                          نظرة سريعة
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-col items-center gap-2 border-t border-border pt-4">
              <p className="text-xs text-fg-muted">
                عرض {formatNumber(students.length)} من {formatNumber(list.total)}
              </p>
              {list.hasMore && (
                <button
                  type="button"
                  onClick={list.loadMore}
                  disabled={list.loadingMore}
                  className="rounded-md border border-border bg-surface px-5 py-2 text-sm font-semibold text-fg transition-colors hover:bg-surface-muted disabled:opacity-60"
                >
                  {list.loadingMore ? 'لحظات…' : 'حمّل أكثر'}
                </button>
              )}
            </div>
          </div>
        )}
      </Card>

      {/* Student Profile Quick Drawer */}
      <Drawer
        isOpen={Boolean(selectedStudent)}
        onClose={() => setSelectedStudent(null)}
        title={selectedStudent?.user?.name || selectedStudent?.student_code || ''}
        subtitle={
          selectedStudent
            ? creator
              ? selectedStudent.user?.email || selectedStudent.user?.phone || ''
              : `${selectedStudent.student_code} • ${selectedStudent.grade_level || 'غير محدد'}`
            : ''
        }
        width="lg"
        footer={
          <div className="flex items-center justify-between w-full">
            <span className="text-xs text-fg-muted font-mono">
              رقم السجل: {selectedStudent?.id.slice(0, 12)}...
            </span>
            <button
              onClick={() => setSelectedStudent(null)}
              className="px-4 py-2 rounded-md bg-surface border border-border hover:bg-surface-raised text-fg text-xs font-semibold"
            >
              إغلاق
            </button>
          </div>
        }
      >
        {selectedStudent && (
          <div className="space-y-6 text-start">
            {!creator && (
              <>
            {/* Quick KPI Strip */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-md bg-surface-raised border border-border text-center">
                <span className="text-xs text-fg-muted block">نسبة الحضور</span>
                <span className="text-xl font-bold text-success font-mono mt-1 block">
                  {formatPercent(selectedStudent.analytics?.attendance_rate)}
                </span>
              </div>
              <div className="p-3.5 rounded-md bg-surface-raised border border-border text-center">
                <span className="text-xs text-fg-muted block">المعدل العام</span>
                <span className="text-xl font-bold text-primary font-mono mt-1 block">
                  {formatPercent(selectedStudent.analytics?.overall_score)}
                </span>
              </div>
              <div className="p-3.5 rounded-md bg-surface-raised border border-border text-center">
                <span className="text-xs text-fg-muted block">تسليم الواجبات</span>
                <span className="text-xl font-bold text-info font-mono mt-1 block">
                  {formatPercent(selectedStudent.analytics?.assignment_completion_rate)}
                </span>
              </div>
            </div>

              </>
            )}

            {/* Contact Card */}
            <div className="p-4 rounded-md bg-surface-raised border border-border space-y-2">
              <span className="text-xs font-bold text-fg block mb-2">بيانات التواصل:</span>
              <div className="flex justify-between text-xs py-1 border-b border-border">
                <span className="text-fg-muted">البريد الإلكتروني:</span>
                <span className="text-fg font-mono" dir="ltr">{selectedStudent.user?.email || 'مو متوفر'}</span>
              </div>
              <div className="flex justify-between text-xs py-1 border-b border-border">
                <span className="text-fg-muted">رقم الجوال:</span>
                <span className="text-fg font-mono" dir="ltr">{selectedStudent.user?.phone || 'مو متوفر'}</span>
              </div>
            </div>

            {/* Quick WhatsApp via WAAPI */}
            <div className="p-4 rounded-md bg-surface-raised border border-border space-y-3">
              <span className="text-xs font-bold text-fg block">إرسال رسالة واتساب للطالب:</span>
              {selectedStudent.user?.phone ? (
                <>
                  <textarea
                    rows={3}
                    value={waMessage}
                    onChange={(e) => setWaMessage(e.target.value)}
                    placeholder="اكتب رسالتك للطالب..."
                    className="w-full rounded-md border border-border bg-surface px-3 py-2 text-xs text-fg"
                  />
                  {waFeedback && (
                    <p
                      className={`text-xs font-medium ${
                        waFeedback.tone === 'success' ? 'text-success' : 'text-danger'
                      }`}
                    >
                      {waFeedback.text}
                    </p>
                  )}
                  <Button
                    size="sm"
                    isLoading={waSending}
                    disabled={!waMessage.trim()}
                    onClick={() => void handleSendStudentWhatsApp()}
                  >
                    إرسال عبر واتساب
                  </Button>
                </>
              ) : (
                <p className="text-xs text-fg-muted">لا يوجد رقم جوال مسجل لهذا الطالب</p>
              )}
            </div>

            {/* Action Shortcuts */}
            <div className="pt-2 flex flex-col sm:flex-row gap-2">
              <Link
                href={`/teacher/students/${selectedStudent.id}`}
                className="flex-1 text-center py-2.5 rounded-md bg-primary text-primary-fg hover:bg-primary-hover text-xs font-semibold shadow-xs transition-colors"
              >
                
 افتح الملف كامل <IconNext size={16} />
 </Link>
              {!creator && (
              <Link
                href="/teacher/credentials"
                className="flex-1 text-center py-2.5 rounded-md bg-surface border border-border hover:bg-surface-raised text-fg text-xs font-semibold transition-colors"
              >
                أجهزة الطالب
              </Link>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
