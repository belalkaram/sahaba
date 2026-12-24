'use client';

import { Can } from '../../../components/guards/Can';
import React, { useEffect, useState } from 'react';
import { integrationApi } from '../../../lib/integration-api';
import { educationApi } from '../../../lib/education-api';
import type { Meeting, Course, MeetingAttendanceReport } from '../../../types';
import { Card } from '../../../components/ui/card';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import { ClockIcon, VideoIcon, CheckCircleIcon } from '../../../components/icons';

import { Check, Copy, Presentation, Video, X } from 'lucide-react';
import { formatDateTime, formatNumber } from '../../../lib/format';
import { partial } from '../../../lib/partial-failure';
import { ApiError } from '../../../lib/api-client';
import { Select } from '../../../components/ui/select';
import { DatePicker } from '../../../components/ui/date-picker';
import { useToast } from '../../../components/ui/toast';
import { useConfirm } from '../../../components/ui/confirm-dialog';
import { useTenantKind } from '../../../hooks/useTenantKind';

export default function TeacherMeetingsPage() {
  // ADR-012: a creator goes live («بث مباشر»); there are no sessions, classes or students to mark present.
  const creator = useTenantKind().isCreator;
  const toast = useToast();
  const confirm = useConfirm();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedAt, setLoadedAt] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attendanceFor, setAttendanceFor] = useState<string | null>(null);
  const [attendance, setAttendance] = useState<MeetingAttendanceReport | null>(null);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [courseId, setCourseId] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [startTime, setStartTime] = useState('');
  const [customMeetUrl, setCustomMeetUrl] = useState('');
  // R8-6: 'google' creates a real Meet through the academy's Google connection; 'manual' stores a pasted link.
  const [linkMode, setLinkMode] = useState<'google' | 'manual'>('google');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [meets, crs] = await Promise.all([
        integrationApi.getMeetings(),
        educationApi.getCourses().catch(partial([])),
      ]);
      setMeetings(meets);
      setLoadedAt(Date.now());
      setCourses(crs);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : creator ? 'تعذّر تحميل البث المباشر. حدّث الصفحة وحاول مرة ثانية.' : 'تعذّر تحميل الحصص المباشرة. حدّث الصفحة وحاول مرة ثانية.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (!courseId) {
      setFeedbackMsg({ type: 'error', text: creator ? 'اختر المحتوى اللي يتبعه البث المباشر.' : 'اختر المادة اللي تتبعها الحصة المباشرة.' });
      return;
    }

    try {
      setIsSubmitting(true);
      setFeedbackMsg(null);

      const created = await integrationApi.createMeeting({
        title: title.trim(),
        description: description.trim() || undefined,
        provider: linkMode === 'google' ? 'google_meet' : 'manual',
        course_id: courseId,
        duration_minutes: Number(durationMinutes),
        // datetime-local has no zone; send the teacher's local time as an absolute instant (Google needs it).
        start_time: startTime ? new Date(startTime).toISOString() : undefined,
        meet_url: linkMode === 'manual' ? customMeetUrl.trim() : undefined,
        idempotency_key: linkMode === 'google' ? crypto.randomUUID() : undefined,
      });

      setMeetings((prev) => [created, ...prev]);
      setLoadedAt(Date.now());
      setTitle('');
      setDescription('');
      setStartTime('');
      setCustomMeetUrl('');
      setIsCreating(false);
      setFeedbackMsg({
        type: 'success',
        text: linkMode === 'google' ? 'سوّينا اجتماع Google Meet وحفظنا رابطه.' : creator ? 'انحفظ البث ورابطه.' : 'انحفظت الحصة ورابطها.',
      });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : null;
      setFeedbackMsg({
        type: 'error',
        text:
          code === 'GOOGLE_NOT_CONNECTED'
            ? creator ? 'حساب Google مو مربوط. اربطه من صفحة التكاملات، أو اختار «رابط يدوي».' : 'حساب Google مو مربوط. اطلب من مدير المؤسسة يربطه من صفحة التكاملات، أو اختار «رابط يدوي».'
            : code === 'FORBIDDEN'
              ? 'ما تقدر تضيف حصة مباشرة لمادة مدرس ثاني.'
            : code === 'PROVIDER_ERROR' || code === 'PROVIDER_TIMEOUT'
              ? 'ما قدرنا نسوّي الاجتماع في Google. جرّب مرة ثانية أو الصق رابط يدوي.'
              : creator ? 'ما قدرنا نحفظ البث. تأكد إن الرابط يبدأ بـ https://' : 'ما قدرنا نحفظ الحصة. تأكد إن الرابط يبدأ بـ https://',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyLink = (url: string, id: string) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const toggleAttendance = async (id: string) => {
    if (attendanceFor === id) {
      setAttendanceFor(null);
      return;
    }
    setAttendanceFor(id);
    setAttendance(null);
    setAttendanceError(null);
    try {
      setAttendance(await integrationApi.getMeetingAttendance(id));
    } catch (err) {
      setAttendanceError(err instanceof ApiError ? err.message : 'تعذّر تحميل حضور الحصة.');
    }
  };

  const handleCancelMeeting = async (id: string) => {
    const ok = await confirm({
      title: 'إلغاء الاجتماع',
      description: 'متأكد تبي تلغي الاجتماع؟',
      confirmText: 'إلغاء الاجتماع',
    });
    if (!ok) return;
    try {
      await integrationApi.cancelMeeting(id);
      setMeetings((prev) => prev.filter((m) => m.id !== id));
      setFeedbackMsg({ type: 'success', text: 'انلغى الاجتماع.' });
      toast.success('تم إلغاء الاجتماع');
    } catch (err) {
      setFeedbackMsg({ type: 'error', text: 'ما قدرنا نلغي الاجتماع.' });
      toast.fromError(err, 'ما قدرنا نلغي الاجتماع');
    }
  };

  const handleEndMeeting = async (meeting: Meeting) => {
    const ok = await confirm({
      title: creator ? 'أنهِ البث' : 'أنهِ الحصة المباشرة',
      description: `ما يقدر أحد يدخل «${meeting.title}» بعد الإنهاء. متأكد؟`,
      confirmText: 'أنهِ الحين',
    });
    if (!ok) return;
    try {
      const ended = await integrationApi.endMeeting(meeting.id);
      setMeetings((prev) => prev.map((m) => (m.id === ended.id ? { ...m, status: ended.status, ended_at: ended.ended_at } : m)));
      toast.success(creator ? 'انتهى البث' : 'انتهت الحصة المباشرة');
    } catch (err) {
      toast.fromError(err, 'ما قدرنا ننهيها');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <VideoIcon size={24} className="text-primary" />
              {creator ? 'البث المباشر' : 'الحصص المباشرة'}
            </h1>
          </div>
          <p className="text-sm text-secondary mt-1">
            {creator ? 'سوّ بث على Google Meet تلقائي من حسابك، أو الصق رابط من أي خدمة ثانية.' : 'سوّ اجتماع Google Meet تلقائي من حساب المؤسسة، أو الصق رابط من أي خدمة ثانية.'}
          </p>
        </div>

        <Can permission="meetings.create"><button
          onClick={() => {
            setIsCreating((v) => !v);
            setFeedbackMsg(null);
          }}
          className="inline-flex items-center gap-2 bg-primary hover:bg-primary-hover text-primary-fg font-semibold px-4 py-2.5 rounded-md text-xs transition-all shadow-xs"
        >
          <VideoIcon size={16} />
          {isCreating ? 'سكّر النموذج' : creator ? '+ بث مباشر جديد' : '+ حصة مباشرة جديدة'}
        </button></Can>
      </div>


      {feedbackMsg && (
        <div
          className={`p-4 rounded-[16px] text-xs font-semibold border ${
            feedbackMsg.type === 'success'
              ? 'bg-primary/10 text-primary-subtle-fg border-primary/30'
              : 'bg-danger/10 text-danger border-danger/30'
          }`}
        >
          {feedbackMsg.text}
        </div>
      )}

      {/* Create Meeting Form */}
      {isCreating && (
        <Card className="p-6 border-primary/30 bg-[color-mix(in_srgb,var(--tq)_5%,transparent)] shadow-lg animate-in fade-in duration-200">
          <div className="flex items-center justify-between pb-4 border-b border-border mb-4">
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <span className="text-primary"><Video size={16} strokeWidth={1.75} aria-hidden /></span>
              {creator ? 'بيانات البث المباشر' : 'بيانات الحصة المباشرة'}
            </h2>
            <div className="flex gap-2" role="radiogroup" aria-label="طريقة الرابط">
              {([['google', 'Google Meet تلقائي'], ['manual', 'رابط يدوي']] as const).map(([value, label]) => (
                <button key={value} type="button" role="radio" aria-checked={linkMode === value}
                  onClick={() => setLinkMode(value)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${linkMode === value ? 'border-primary bg-primary text-primary-fg' : 'border-border text-secondary'}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleCreateMeeting} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-secondary mb-1">
                  {creator ? 'عنوان البث' : 'عنوان الحصة'} <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="مثلاً: مراجعة نهائية - الفيزياء الحديثة"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-secondary mb-1">
                  المادة <span className="text-danger">*</span>
                </label>
                <Select className="w-full" aria-label="المادة" required
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                >
                  <option className="bg-surface text-fg py-1.5" value="">-- اختار المادة --</option>
                  {courses.map((crs) => (
                    <option className="bg-surface text-fg py-1.5" key={crs.id} value={crs.id}>
                      {crs.code} - {crs.title}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-secondary mb-1">موعد البداية</label>
                <DatePicker withTime aria-label="موعد البداية"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)} />
              </div>

              <div>
                <label className="block text-xs font-semibold text-secondary mb-1">مدة الحصة</label>
                <Select className="w-full" aria-label="مدة الحصة"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                >
                  <option className="bg-surface text-fg py-1.5" value={30}>نص ساعة</option>
                  <option className="bg-surface text-fg py-1.5" value={45}>٤٥ دقيقة</option>
                  <option className="bg-surface text-fg py-1.5" value={60}>ساعة</option>
                  <option className="bg-surface text-fg py-1.5" value={90}>ساعة ونص</option>
                  <option className="bg-surface text-fg py-1.5" value={120}>ساعتين</option>
                </Select>
              </div>

              {linkMode === 'manual' ? (
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">
                    رابط الاجتماع *
                  </label>
                  <input aria-label="رابط الاجتماع"
                    type="text"
                    placeholder="https://meet.google.com/abc-defg-hij"
                    required
                    dir="ltr"
                    value={customMeetUrl}
                    onChange={(e) => setCustomMeetUrl(e.target.value)}
                    className="w-full bg-background border border-border rounded-lg px-3.5 py-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-all font-mono"
                  />
                </div>
              ) : (
                <p className="self-end text-xs text-secondary">{creator ? 'الرابط ينسوّى في Google Calendar حقك، وما يطلع للمشتركين إلا وقت البث.' : 'الرابط ينسوّى في Google Calendar حق المؤسسة، وما يطلع للطلاب إلا وقت الحصة.'}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-secondary mb-1">{creator ? 'وصف البث وملاحظات للمشتركين' : 'وصف الحصة وملاحظات للطلاب'}</label>
              <textarea aria-label={creator ? 'وصف البث وملاحظات للمشتركين' : 'وصف الحصة وملاحظات للطلاب'}
                rows={2}
                placeholder="كيف يدخلون، وش بنناقش، وش يجهزون..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3.5 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-all"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="px-4 py-2 rounded-lg border border-border text-xs text-secondary hover:text-foreground transition-colors"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-md bg-primary hover:bg-primary-hover text-primary-fg font-semibold text-xs shadow-xs transition-all disabled:opacity-50"
              >
                {isSubmitting ? 'نحفظ...' : <><Check size={16} strokeWidth={1.75} aria-hidden /> {creator ? 'احفظ البث' : 'احفظ الحصة'}</>}
              </button>
            </div>
          </form>
        </Card>
      )}

      {/* Meetings List */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-foreground">{creator ? 'البث المجدول' : 'الحصص المجدولة'} ({formatNumber(meetings.length)})</h2>
          <span className="text-xs text-secondary">الأجدد أول</span>
        </div>

        {loading ? (
          <div className="py-16 text-center text-secondary text-sm">{creator ? 'نجيب البث...' : 'نجيب الحصص...'}</div>
        ) : loadError ? (
          <Card className="p-8 text-center text-danger text-sm" role="alert">
            {loadError}
            <button type="button" onClick={loadData} className="block mx-auto mt-3 text-xs font-semibold text-primary underline">
              جرّب مرة ثانية
            </button>
          </Card>
        ) : meetings.length === 0 ? (
          <Card className="p-12 text-center text-secondary">
            {creator ? 'ما فيه بث مباشر مجدول للحين.' : 'ما فيه حصص مباشرة مجدولة للحين.'}
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {meetings.map((meeting) => {
              const isManual = meeting.provider === 'manual';
              const over = meeting.status === 'ended' || meeting.status === 'completed' || meeting.status === 'cancelled';
              return (
                <Card
                  key={meeting.id}
                  className="p-5 border border-border hover:border-primary/40 transition-all shadow-sm flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary-subtle-fg border border-primary/20">
                          <span><Video size={16} strokeWidth={1.75} aria-hidden /></span>
                          <span>{isManual ? 'رابط يدوي' : meeting.provider === 'google_meet' ? 'Google Meet' : meeting.provider}</span>
                        </span>
                        {isManual && meeting.external_meeting_id && (
                          <span className="font-mono text-xs font-semibold text-secondary bg-background px-2 py-0.5 rounded-xs border border-border">
                            {meeting.external_meeting_id}
                          </span>
                        )}
                      </div>
                      <Badge variant={meeting.status === 'cancelled' ? 'danger' : over ? 'neutral' : 'success'}>
                        {meeting.status === 'cancelled' ? 'ملغاة' : over ? 'منتهية' : 'جاهزة'}
                      </Badge>
                    </div>

                    <h3 className="mt-3 text-base font-bold text-foreground">{meeting.title}</h3>
                    {meeting.course?.title && (
                      <p className="text-xs text-secondary mt-0.5">المادة: {meeting.course.title}</p>
                    )}
                    {meeting.description && (
                      <p className="text-xs text-secondary mt-1 leading-relaxed line-clamp-2">
                        {meeting.description}
                      </p>
                    )}

                    <div className="mt-4 pt-3 border-t border-border/80 flex items-center justify-between text-xs text-secondary">
                      <span className="flex items-center gap-1">
                        <ClockIcon size={14} className="text-secondary" />
                        المدة: {meeting.duration_minutes} دقيقة
                      </span>
                      {meeting.start_time && (
                        <span>
                          الموعد: {formatDateTime(meeting.start_time)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 pt-3 border-t border-border flex flex-col gap-2">
                    {over && meeting.ended_at && <p className="text-xs text-secondary">انتهت {formatDateTime(meeting.ended_at)}</p>}
                    {!over && (<>
                    <div className="flex items-center gap-2">
                      {/* Host Direct Launch */}
                      <a
                        href={meeting.host_url || meeting.join_url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-2 rounded-md bg-primary hover:bg-primary-hover text-primary-fg font-semibold text-xs py-2.5 transition-all shadow-xs"
                      >
                        <span><Presentation size={16} strokeWidth={1.75} aria-hidden /> ادخل كمعلم</span>
                      </a>

                      {/* Copy Link */}
                      <button
                        onClick={() => handleCopyLink(meeting.join_url ?? '', meeting.id)}
                        className="px-3.5 py-2.5 rounded-lg border border-border hover:bg-background text-xs font-medium text-secondary hover:text-foreground transition-colors"
                        title={creator ? 'انسخ رابط المشترك' : 'انسخ رابط الطالب'}
                      >
                        {copiedId === meeting.id ? (
                          <span className="text-primary flex items-center gap-1">
                            <CheckCircleIcon size={14} /> انتسخ
                          </span>
                        ) : (
                          <><Copy size={16} strokeWidth={1.75} aria-hidden /> انسخ الرابط</>
                        )}
                      </button>

                      {/* Cancel */}
                      <Can permission="meetings.manage"><button
                        onClick={() => handleCancelMeeting(meeting.id)}
                        className="px-3 py-2.5 rounded-lg border border-danger/20 text-danger hover:bg-danger/10 text-xs transition-colors"
                        title={creator ? 'ألغِ البث' : 'ألغِ الحصة'}
                       aria-label={creator ? 'ألغِ البث' : 'ألغِ الحصة'}>
                        
 <X size={16} strokeWidth={1.75} aria-hidden />
 </button></Can>
                    </div>

                    <span className="text-xs text-secondary truncate font-mono text-center opacity-70">
                      {meeting.join_url}
                    </span>
                    {/* Before its start time a meeting is cancelled, not ended. */}
                    {(!meeting.start_time || new Date(meeting.start_time).getTime() <= loadedAt) && (
                      <Can permission="meetings.manage"><Button size="sm" variant="danger" onClick={() => void handleEndMeeting(meeting)}>
                        {creator ? 'أنهِ البث الآن' : 'أنهِ المباشر الآن'}
                      </Button></Can>
                    )}
                    </>)}

                    {!creator && (
                    <button
                      type="button"
                      onClick={() => toggleAttendance(meeting.id)}
                      aria-expanded={attendanceFor === meeting.id}
                      className="text-xs font-semibold text-primary hover:underline self-center"
                    >
                      {attendanceFor === meeting.id ? 'إخفاء الحضور' : 'عرض الحضور'}
                    </button>
                    )}

                    {attendanceFor === meeting.id && (
                      <div className="rounded-md border border-border bg-background p-3 text-xs">
                        {attendanceError ? (
                          <p className="text-danger" role="alert">{attendanceError}</p>
                        ) : !attendance ? (
                          <p className="text-secondary">نجيب الحضور...</p>
                        ) : attendance.students.length === 0 ? (
                          <p className="text-secondary">ما فيه طلاب مسجلين في المادة.</p>
                        ) : (
                          <>
                            <p className="font-semibold text-foreground mb-2">
                              حضر {formatNumber(attendance.summary.attended)} من {formatNumber(attendance.summary.expected)}
                            </p>
                            <ul className="space-y-1 max-h-48 overflow-y-auto">
                              {attendance.students.map((s) => (
                                <li key={s.student_id} className="flex items-center justify-between gap-2">
                                  <span className="text-foreground">{s.name ?? s.student_code}</span>
                                  {s.attended ? (
                                    <Badge variant="success">حضر{s.first_joined_at ? ` · ${formatDateTime(s.first_joined_at)}` : ''}</Badge>
                                  ) : (
                                    <Badge variant="neutral">ما دخل</Badge>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
