'use client';

import { Can } from '../../../../components/guards/Can';
import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../context/auth-context';
import {
  educationApi,
  CourseProgressOverview,
} from '../../../../lib/education-api';
import type { Course, CourseModule, Lesson } from '../../../../types';
import { Card } from '../../../../components/ui/card';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Select } from '../../../../components/ui/select';
import { Switch } from '../../../../components/ui/switch';
import { ImageUploader } from '../../../../components/ui/image-uploader';
import { Modal } from '../../../../components/ui/modal';
import { Tabs } from '../../../../components/ui/tabs';
import { StatCard } from '../../../../components/ui/stat-card';
import { EmptyState } from '../../../../components/ui/empty-state';
import { SkeletonCard } from '../../../../components/ui/skeleton';
import { BookOpenIcon, VideoIcon, FileTextIcon, CheckCircleIcon, TrashIcon, UsersIcon, SettingsIcon, IconBack } from '../../../../components/icons';

import { X } from 'lucide-react';
import { IconExternal } from '../../../../components/icons/directional';
import { formatDateTime, formatNumber, formatPercent } from '../../../../lib/format';
import { partial } from '../../../../lib/partial-failure';
import { ApiError } from '../../../../lib/api-client';
import { apiMessage } from '../../../../lib/api-message';
import { AssistantsPanel } from '../../../../features/assistants/assistants-panel';
import { useConfirm } from '../../../../components/ui/confirm-dialog';
import { useTenantKind } from '../../../../hooks/useTenantKind';
import { LessonEditor } from '../../../../features/lessons/lesson-editor';
import { LessonQuestionsManager } from '../../../../features/lessons/lesson-questions-manager';
import { TeacherPicker } from '../../../../features/teachers/teacher-picker';

/** Lesson materials: documents, images, archives, audio, and video up to 100MB (synced with LessonMaterialController). */
const MATERIAL_EXTENSIONS = [
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'rtf', 'odt', 'ods', 'odp',
  'png', 'jpg', 'jpeg', 'webp', 'gif',
  'zip', 'rar', '7z',
  'mp3', 'wav', 'm4a', 'ogg', 'aac',
  'mp4', 'webm', 'mov',
];
const MATERIAL_ACCEPT = MATERIAL_EXTENSIONS.map((ext) => `.${ext}`).join(',');
const MATERIAL_MAX_BYTES = 100 * 1024 * 1024;
interface PageProps {
  params: Promise<{ id: string }>;
}

export default function TeacherCourseBuilderPage({ params }: PageProps) {
  const kind = useTenantKind();
  const confirm = useConfirm();
  const { id } = use(params);
  const router = useRouter();
  const { tenant } = useAuth();

  const [course, setCourse] = useState<Course | null>(null);
  const [progressOverview, setProgressOverview] = useState<CourseProgressOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'outline' | 'settings' | 'students'>('outline');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modal States
  const [isAddModuleModalOpen, setIsAddModuleModalOpen] = useState(false);
  const [moduleTitle, setModuleTitle] = useState('');
  const [moduleDesc, setModuleDesc] = useState('');

  const [isAddLessonModalOpen, setIsAddLessonModalOpen] = useState(false);
  const [targetModuleId, setTargetModuleId] = useState<string | null>(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonContent, setLessonContent] = useState('');
  const [lessonType, setLessonType] = useState<'video' | 'document' | 'text' | 'assignment' | 'exam' | 'live'>('video');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [isFreePreview, setIsFreePreview] = useState(false);

  const [isAddMaterialModalOpen, setIsAddMaterialModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [questionsLesson, setQuestionsLesson] = useState<Lesson | null>(null);
  const [targetLessonId, setTargetLessonId] = useState<string | null>(null);
  const [materialTitle, setMaterialTitle] = useState('');
  const [materialKind, setMaterialKind] = useState<'file' | 'link'>('file');
  const [materialUrl, setMaterialUrl] = useState('');
  const [materialFile, setMaterialFile] = useState<File | null>(null);

  // Course Settings Form
  const [settingsForm, setSettingsForm] = useState({
    title: '',
    code: '',
    description: '',
    level: 'intermediate' as 'beginner' | 'intermediate' | 'advanced',
    is_free: false,
    is_public: false,
    units_in_order: false,
    teacher_staff_id: '',
    status: 'draft' as 'draft' | 'published' | 'archived',
  });
  const [coverVersion, setCoverVersion] = useState(0);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadCourseData = async (quiet = false) => {
    try {
      if (!quiet) setLoading(true);
      const [outlineData, progressData] = await Promise.all([
        educationApi.getCourseOutline(id),
        educationApi.getCourseProgress(id).catch(partial(null)),
      ]);
      setCourse(outlineData);
      setProgressOverview(progressData);
      setSettingsForm({
        title: outlineData.title,
        code: outlineData.code || '',
        description: outlineData.description || '',
        level: (outlineData.level as 'beginner' | 'intermediate' | 'advanced') || 'intermediate',
        is_free: Boolean(outlineData.is_free),
        is_public: Boolean(outlineData.is_public),
        units_in_order: Boolean(outlineData.units_in_order),
        teacher_staff_id: outlineData.teacher_staff_id ?? '',
        status: (outlineData.status as 'draft' | 'published' | 'archived') || 'draft',
      });
    } catch {
      setFeedback({ type: 'error', text: 'ما قدرنا نحمّل المادة ومحتواه.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourseData();
  }, [id]);

  // Actions: Module
  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleTitle.trim()) return;
    try {
      setIsSubmitting(true);
      await educationApi.createModule(id, {
        title: moduleTitle.trim(),
        description: moduleDesc.trim() || undefined,
      });
      setIsAddModuleModalOpen(false);
      setModuleTitle('');
      setModuleDesc('');
      setFeedback({ type: 'success', text: 'انضافت الوحدة.' });
      loadCourseData();
    } catch {
      setFeedback({ type: 'error', text: 'صار خطأ وإحنا نسوّي الوحدة.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteModule = async (moduleId: string) => {
    const ok = await confirm({
      title: 'حذف الوحدة',
      description: 'متأكد تبي تحذف الوحدة وكل دروسها؟',
      confirmText: 'حذف',
    });
    if (!ok) return;
    try {
      await educationApi.deleteModule(moduleId);
      setFeedback({ type: 'success', text: 'انحذفت الوحدة.' });
      loadCourseData();
    } catch {
      setFeedback({ type: 'error', text: 'صار خطأ وإحنا نحذف الوحدة.' });
    }
  };

  // Actions: Lesson
  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonTitle.trim()) return;
    try {
      setIsSubmitting(true);
      await educationApi.createLesson(id, {
        module_id: targetModuleId,
        title: lessonTitle.trim(),
        content: lessonContent.trim() || undefined,
        type: lessonType,
        duration_seconds: durationMinutes * 60,
        is_free_preview: isFreePreview,
        status: 'published',
      });
      setIsAddLessonModalOpen(false);
      setLessonTitle('');
      setLessonContent('');
      setTargetModuleId(null);
      setFeedback({ type: 'success', text: 'انضاف الدرس.' });
      loadCourseData();
    } catch {
      setFeedback({ type: 'error', text: 'صار خطأ وإحنا نضيف الدرس.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    const ok = await confirm({
      title: 'حذف الدرس',
      description: 'متأكد تبي تحذف الدرس ومرفقاته؟',
      confirmText: 'حذف',
    });
    if (!ok) return;
    try {
      await educationApi.deleteLesson(lessonId);
      setFeedback({ type: 'success', text: 'انحذف الدرس.' });
      loadCourseData();
    } catch {
      setFeedback({ type: 'error', text: 'صار خطأ وإحنا نحذف الدرس.' });
    }
  };

  const handleTogglePublishLesson = async (lesson: Lesson) => {
    try {
      if (lesson.status === 'published') {
        await educationApi.unpublishLesson(lesson.id);
        setFeedback({ type: 'success', text: 'رجع الدرس مسودة.' });
      } else {
        await educationApi.publishLesson(lesson.id);
        setFeedback({ type: 'success', text: 'انتشر الدرس.' });
      }
      loadCourseData();
    } catch {
      setFeedback({ type: 'error', text: 'صار خطأ وإحنا نغيّر حالة الدرس.' });
    }
  };

  // Actions: Material
  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetLessonId || !materialTitle.trim()) return;
    if (materialKind === 'file' && materialFile) {
      const ext = materialFile.name.split('.').pop()?.toLowerCase() ?? '';
      if (!MATERIAL_EXTENSIONS.includes(ext)) {
        setFeedback({ type: 'error', text: 'نوع الملف هذا غير مدعوم. ارفع مستند أو صورة أو ملف مضغوط أو صوت أو فيديو.' });
        return;
      }
      if (materialFile.size > MATERIAL_MAX_BYTES) {
        setFeedback({ type: 'error', text: 'حجم الملف لازم ما يزيد عن ١٠٠ ميجابايت.' });
        return;
      }
    }
    try {
      setIsSubmitting(true);
      const formData = new FormData();
      formData.append('title', materialTitle.trim());
      formData.append('kind', materialKind);
      if (materialKind === 'file' && materialFile) {
        formData.append('file', materialFile);
      } else if (materialKind === 'link' && materialUrl.trim()) {
        formData.append('url', materialUrl.trim());
      }

      await educationApi.createMaterial(targetLessonId, formData);
      setIsAddMaterialModalOpen(false);
      setMaterialTitle('');
      setMaterialUrl('');
      setMaterialFile(null);
      setTargetLessonId(null);
      setFeedback({ type: 'success', text: 'انضاف المرفق.' });
      loadCourseData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError && err.status === 413
          ? 'الملف أكبر من الحد المسموح على السيرفر.'
          : err instanceof ApiError && err.message
            ? err.message
            : 'صار خطأ وإحنا نرفع المرفق.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteMaterial = async (materialId: string) => {
    const ok = await confirm({
      title: 'حذف المرفق',
      description: 'متأكد تبي تحذف المرفق؟',
      confirmText: 'حذف',
    });
    if (!ok) return;
    try {
      await educationApi.deleteMaterial(materialId);
      setFeedback({ type: 'success', text: 'انحذف المرفق.' });
      loadCourseData();
    } catch {
      setFeedback({ type: 'error', text: 'صار خطأ وإحنا نحذف المرفق.' });
    }
  };

  // Actions: Save Settings
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSavingSettings(true);
      const { teacher_staff_id: teacherId, ...form } = settingsForm;
      const moved = teacherId && teacherId !== course?.teacher_staff_id;
      await educationApi.updateCourse(id, moved ? { ...form, teacher_staff_id: teacherId } : form);
      setFeedback({ type: 'success', text: 'انحفظت إعدادات المادة.' });
      loadCourseData();
    } catch (err) {
      setFeedback({ type: 'error', text: apiMessage(err, 'صار خطأ وإحنا نحدّث المادة.') });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleDeleteCourse = async () => {
    const ok = await confirm({
      title: 'حذف المادة بالكامل',
      description: 'انتبه: متأكد تبي تحذف المادة كاملة؟ ما تقدر ترجعها بعدين.',
      confirmText: 'حذف المادة',
    });
    if (!ok) return;
    try {
      await educationApi.deleteCourse(id);
      router.push('/teacher/courses');
    } catch {
      setFeedback({ type: 'error', text: 'صار خطأ وإحنا نحذف المادة.' });
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 max-w-6xl mx-auto py-8">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="max-w-xl mx-auto py-12 text-center space-y-4">
        <p className="text-secondary">هذي المادة مو موجودة أو انحذفت.</p>
        <Link href="/teacher/courses">
          <Button variant="secondary">ارجع للمواد</Button>
        </Link>
      </div>
    );
  }

  // Lessons added without a module («+ درس سريع») are shown as their own group at the end.
  const UNASSIGNED_ID = '__unassigned';
  const outline: CourseModule[] = [
    ...(course.modules || []),
    ...(course.unassigned_lessons?.length
      ? [{ id: UNASSIGNED_ID, course_id: course.id, title: 'دروس بدون وحدة', description: 'دروس انضافت مباشرة للمادة بدون ما تكون داخل وحدة.', sort_order: 9999, lessons: course.unassigned_lessons } as CourseModule]
      : []),
  ];
  const moduleCount = course.modules?.length || 0;
  const totalLessons = outline.reduce((acc, m) => acc + (m.lessons?.length || 0), 0);

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      {/* Top Breadcrumb */}
      <div>
        <Link
          href="/teacher/courses"
          className="inline-flex items-center gap-1.5 text-xs text-secondary hover:text-foreground transition-colors"
        >
          <IconBack size={14} />
          <span>ارجع للمواد</span>
        </Link>
      </div>

      {/* Header Profile */}
      <div className="p-6 rounded-2xl bg-card border border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-primary-subtle-fg bg-primary/10 px-2 py-0.5 rounded-xs border border-primary/20">
              {course.code || 'COURSE'}
            </span>
            <Badge variant={course.status === 'published' ? 'success' : 'neutral'}>
              {course.status === 'published' ? kind.t('منشور للطلاب') : course.status}
            </Badge>
            {course.is_free && <Badge variant="neutral">مادة مجانية</Badge>}
          </div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">{course.title}</h1>
          {course.description && (
            <p className="text-xs text-secondary max-w-2xl">{course.description}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Link href={`/student/courses/${course.id}`} target="_blank">
            <Button variant="secondary" size="sm">
              
 {kind.t('شوفه كأنك طالب')} <IconExternal size={16} />
 </Button>
          </Link>
          <Can permission="lessons.create"><Button
            variant="primary"
            size="sm"
            onClick={() => {
              setTargetModuleId(course.modules?.[0]?.id || null);
              setIsAddLessonModalOpen(true);
            }}
          >
            + درس سريع
          </Button></Can>
        </div>
      </div>

      {/* Feedback banner */}
      {feedback && (
        <div
          className={`rounded-xl border p-4 text-xs flex items-center justify-between ${
            feedback.type === 'success'
              ? 'border-primary/30 bg-primary/10 text-primary-subtle-fg'
              : 'border-danger/30 bg-danger/10 text-danger'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircleIcon size={16} /> : <TrashIcon size={16} />}
            <span>{feedback.text}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-secondary hover:text-foreground" aria-label="إغلاق">
            
 <X size={16} strokeWidth={1.75} aria-hidden />
 </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <Tabs
        tabs={[
          { id: 'outline', label: 'المحتوى والوحدات', badge: course.modules?.length || 0 },
          { id: 'students', label: kind.t('الطلاب ووين وصلوا'), badge: progressOverview?.total_students || 0 },
          { id: 'settings', label: 'إعدادات المادة' },
        ]}
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as typeof activeTab)}
        variant="pill"
      />

      {/* TAB 1: OUTLINE BUILDER */}
      {activeTab === 'outline' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <BookOpenIcon size={18} className="text-primary" />
                <span>الوحدات والدروس:</span>
              </h2>
              <p className="text-xs text-secondary mt-0.5">
                إجمالي {moduleCount} وحدات • {totalLessons} درساً
              </p>
            </div>
            <Can permission="courses.update"><Button variant="secondary" size="sm" onClick={() => setIsAddModuleModalOpen(true)}>
              + وحدة جديدة
            </Button></Can>
          </div>

          {/* Modules List */}
          {outline.length === 0 ? (
            <Card className="p-12 text-center">
              <EmptyState
                title="للحين ما فيه وحدات في المادة"
                description={kind.t('ابدأ بأول وحدة عشان ترتب دروسك للطلاب.')}
                action={{
                  label: 'سوّ أول وحدة',
                  onClick: () => setIsAddModuleModalOpen(true),
                }}
              />
            </Card>
          ) : (
            <div className="space-y-4">
              {outline.map((mod, modIdx) => (
                <Card key={mod.id} className="p-5 rounded-xl space-y-4 border border-border">
                  {/* Module Header */}
                  <div className="flex items-center justify-between border-b border-border/80 pb-3">
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-sm bg-primary/10 text-primary-subtle-fg font-bold text-xs flex items-center justify-center">
                        {mod.id === UNASSIGNED_ID ? '•' : modIdx + 1}
                      </span>
                      <div>
                        <h3 className="text-sm font-bold text-foreground">{mod.title}</h3>
                        {mod.description && (
                          <p className="text-xs text-secondary mt-0.5">{mod.description}</p>
                        )}
                      </div>
                    </div>

                    {mod.id !== UNASSIGNED_ID && (
                    <div className="flex items-center gap-2">
                      <Can permission="lessons.create"><Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setTargetModuleId(mod.id);
                          setIsAddLessonModalOpen(true);
                        }}
                      >
                        + درس في الوحدة
                      </Button></Can>
                      <Can permission="courses.delete"><button
                        onClick={() => handleDeleteModule(mod.id)}
                        className="p-1.5 text-secondary hover:text-danger rounded-sm transition-colors"
                        title="احذف الوحدة"
                      >
                        <TrashIcon size={14} />
                      </button></Can>
                    </div>
                    )}
                  </div>

                  {/* Lessons List in Module */}
                  {!mod.lessons || mod.lessons.length === 0 ? (
                    <div className="py-6 text-center text-xs text-secondary border border-dashed border-border/60 rounded-md">
                      ما فيه دروس في هذه الوحدة. اضغط «+ درس في الوحدة» وضيف درس.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {mod.lessons.map((lesson, lesIdx) => (
                        <div
                          key={lesson.id}
                          className="p-3.5 rounded-md bg-background border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-3">
                            <span className="text-secondary font-mono text-xs">
                              {modIdx + 1}.{lesIdx + 1}
                            </span>
                            <div className="p-1.5 rounded-sm bg-card border border-border text-primary">
                              {lesson.type === 'video' ? (
                                <VideoIcon size={14} />
                              ) : (
                                <FileTextIcon size={14} />
                              )}
                            </div>
                            <div>
                              <div className="font-semibold text-foreground flex items-center gap-2">
                                <span>{lesson.title}</span>
                                {lesson.is_free_preview && (
                                  <span className="text-xs px-1.5 py-0.2 rounded-xs bg-primary/10 text-primary-subtle-fg border border-primary/20">
                                    معاينة مجانية
                                  </span>
                                )}
                                <span className={`text-xs px-1.5 py-0.2 rounded-xs ${lesson.status === 'published' ? 'bg-primary/10 text-primary-subtle-fg' : 'bg-card text-secondary'}`}>
                                  {lesson.status === 'published' ? 'منشور' : 'مسودة'}
                                </span>
                              </div>
                              <div className="text-secondary text-xs mt-0.5 flex items-center gap-3">
                                <span>النوع: {lesson.type || 'فيديو'}</span>
                                {lesson.duration_seconds && (
                                  <span>• المدة: {Math.round(lesson.duration_seconds / 60)} دقيقة</span>
                                )}
                                {lesson.materials && lesson.materials.length > 0 && (
                                  <span className="text-primary">
                                    • {formatNumber(lesson.materials.length)} مرفقات
                                  </span>
                                )}
                                {lesson.available_from && <span>• يفتح {formatDateTime(lesson.available_from)}</span>}
                                {lesson.available_until && <span>• يقفل {formatDateTime(lesson.available_until)}</span>}
                              </div>
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="flex flex-wrap items-center justify-end gap-2 self-end sm:self-center">
                            <Can permission="lessons.update">
                              <Button variant="secondary" size="sm" onClick={() => setEditingLesson(lesson)}>عدّل</Button>
                              <Button variant="secondary" size="sm" onClick={() => setQuestionsLesson(lesson)}>الأسئلة</Button>
                            </Can>
                            <Can permission="materials.create"><Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setTargetLessonId(lesson.id);
                                setIsAddMaterialModalOpen(true);
                              }}
                              title="ارفق ملفات أو روابط"
                            >
                              + مرفق
                            </Button></Can>

                            <Can permission="lessons.update"><button
                              onClick={() => handleTogglePublishLesson(lesson)}
                              className={`px-2 py-1 rounded text-xs font-medium border transition-colors ${
                                lesson.status === 'published'
                                  ? 'border-border text-secondary hover:text-foreground'
                                  : 'border-success/30 text-success bg-success/10'
                              }`}
                            >
                              {lesson.status === 'published' ? 'إلغاء النشر' : 'نشر'}
                            </button></Can>

                            <Can permission="lessons.delete"><button
                              onClick={() => handleDeleteLesson(lesson.id)}
                              className="p-1.5 text-secondary hover:text-danger rounded-sm transition-colors"
                              title="احذف الدرس"
                            >
                              <TrashIcon size={14} />
                            </button></Can>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: STUDENTS PROGRESS */}
      {activeTab === 'students' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              title={kind.t('عدد الطلاب')}
              value={progressOverview?.total_students || 0}
              icon={<UsersIcon size={20} />}
              variant="default"
            />
            <StatCard
              title="إجمالي الدروس"
              value={totalLessons}
              icon={<BookOpenIcon size={20} />}
              variant="lime"
            />
            <StatCard
              title="متوسط الإنجاز"
              value={
                progressOverview?.students && progressOverview.students.length > 0
                  ? `${Math.round(
                      progressOverview.students.reduce((acc, s) => acc + s.completion_percent, 0) /
                        progressOverview.students.length
                    )}%`
                  : '0%'
              }
              icon={<CheckCircleIcon size={20} />}
              variant="emerald"
            />
          </div>

          <Card className="overflow-hidden">
            <div className="p-4 border-b border-border font-bold text-foreground text-xs">
              {kind.t('وين وصل كل طالب:')}
            </div>
            {!progressOverview?.students || progressOverview.students.length === 0 ? (
              <div className="p-12 text-center text-xs text-secondary">
                {kind.t('للحين ما فيه طلاب مسجّلين في هذي المادة.')}
              </div>
            ) : (
              <div tabIndex={0} className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead className="bg-card/60 border-b border-border text-secondary">
                    <tr>
                      <th className="py-3 px-4 font-semibold">{kind.t('الطالب / الكود')}</th>
                      <th className="py-3 px-4 font-semibold">الدروس المكتملة</th>
                      <th className="py-3 px-4 font-semibold">نسبة الإكمال</th>
                      <th className="py-3 px-4 font-semibold">آخر نشاط</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {progressOverview.students.map((student) => (
                      <tr key={student.student_id} className="hover:bg-card/40">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-foreground">{student.name || kind.t('طالب مسجل')}</div>
                          <div className="text-xs text-secondary font-mono mt-0.5">
                            {student.student_code}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono">
                          {student.lessons_completed} من {student.total_lessons}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <div className="w-24 h-2 rounded-full bg-background overflow-hidden border border-border">
                              <div
                                className="h-full bg-primary rounded-full transition-all"
                                style={{ width: `${student.completion_percent}%` }}
                              />
                            </div>
                            <span className="font-mono font-bold text-foreground">
                              {formatPercent(student.completion_percent)}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-secondary">
                          {student.last_active
                            ? formatDateTime(student.last_active)
                            : 'ما بدأ للحين'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: SETTINGS */}
      {activeTab === 'settings' && (
        <div className="max-w-2xl mx-auto space-y-6">
        {/* Assistants (AUD-9) */}
        <AssistantsPanel target="courses" resourceId={id} />
        <Card className="p-6 rounded-xl space-y-6">
          <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
            <h2 className="text-sm font-bold text-fg border-b border-border pb-3 flex items-center gap-2">
              <SettingsIcon size={16} className="text-primary" />
              <span>عدّل المادة</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-fg font-medium mb-1 block">اسم المادة *</label>
                <Input
                  required
                  value={settingsForm.title}
                  onChange={(e) => setSettingsForm({ ...settingsForm, title: e.target.value })}
                />
              </div>
              <div>
                <label className="text-fg font-medium mb-1 block">كود المادة</label>
                <Input
                  value={settingsForm.code}
                  onChange={(e) => setSettingsForm({ ...settingsForm, code: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="text-fg font-medium mb-1 block">الوصف</label>
              <textarea aria-label="الوصف"
                rows={3}
                className="w-full rounded-md border border-border bg-background p-3 text-xs text-fg focus:outline-none focus:ring-1 focus:ring-primary"
                value={settingsForm.description}
                onChange={(e) => setSettingsForm({ ...settingsForm, description: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-fg font-medium mb-1 block">المستوى</label>
                <Select
                  options={[
                    { value: 'beginner', label: 'مبتدئ' },
                    { value: 'intermediate', label: 'متوسط' },
                    { value: 'advanced', label: 'متقدم' },
                  ]}
                  value={settingsForm.level}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, level: e.target.value as typeof settingsForm.level })
                  }
                />
              </div>
              <div>
                <label className="text-fg font-medium mb-1 block">حالة النشر</label>
                <Select
                  options={[
                    { value: 'draft', label: 'مسودة' },
                    { value: 'published', label: kind.t('منشور للطلاب') },
                    { value: 'archived', label: 'مؤرشف' },
                  ]}
                  value={settingsForm.status}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, status: e.target.value as typeof settingsForm.status })
                  }
                />
              </div>
              <div>
                <label className="text-fg font-medium mb-1 block">نوع الوصول</label>
                <Select
                  options={[
                    { value: 'false', label: 'مدفوع (يبي باقة)' },
                    { value: 'true', label: 'مجاني للكل' },
                  ]}
                  value={String(settingsForm.is_free)}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, is_free: e.target.value === 'true' })
                  }
                />
              </div>
            </div>

            <TeacherPicker value={settingsForm.teacher_staff_id} onChange={(teacher_staff_id) => setSettingsForm((prev) => ({ ...prev, teacher_staff_id }))} />

            <div className="rounded-lg border border-border p-4">
              <Switch
                checked={settingsForm.units_in_order}
                onChange={(units_in_order) => setSettingsForm((prev) => ({ ...prev, units_in_order }))}
                label="الوحدات بالترتيب"
                description={kind.t('إذا فعّلته، ما تفتح وحدة للطالب إلا بعد ما يخلّص دروس الوحدة اللي قبلها. وإذا وقفته، كل الوحدات مفتوحة.')}
              />
            </div>

            <div className="rounded-lg border border-border p-4 space-y-4">
              <ImageUploader
                label="صورة المادة"
                hint="تطلع في قائمة المواد وصفحة المادة العامة. الأفضل تكون بنسبة 16:9."
                hasImage={Boolean(course.has_cover)}
                version={coverVersion}
                loadCurrent={() => educationApi.courseCoverBlob(id)}
                onUpload={async (file) => {
                  await educationApi.uploadCourseCover(id, file);
                  setCoverVersion((v) => v + 1);
                  await loadCourseData(true);
                }}
                onRemove={async () => {
                  await educationApi.deleteCourseCover(id);
                  await loadCourseData(true);
                }}
              />
              <div className="space-y-2">
                <Switch
                  checked={settingsForm.is_public}
                  onChange={async (checked) => {
                    setSettingsForm((prev) => ({ ...prev, is_public: checked }));
                    try {
                      await educationApi.updateCourse(id, { is_public: checked });
                      setFeedback({
                        type: 'success',
                        text: checked ? 'المادة صارت ظاهرة للناس في الصفحة العامة.' : 'خبّينا المادة عن الصفحة العامة.',
                      });
                    } catch {
                      setSettingsForm((prev) => ({ ...prev, is_public: !checked }));
                      setFeedback({ type: 'error', text: 'ما قدرنا نغيّر ظهور المادة.' });
                    }
                  }}
                  label="طلّع المادة في الصفحة العامة"
                  description={kind.t('ما يطلع للزوار إلا إذا كانت المادة «منشور للطلاب».')}
                />
                <div className="flex items-center gap-2 pr-8">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                    settingsForm.is_public ? 'bg-success/15 text-success border border-success/30' : 'bg-muted text-secondary border border-border'
                  }`}>
                    {settingsForm.is_public ? 'ظاهر للناس' : 'مخفي عن الناس'}
                  </span>
                  {tenant?.slug && settingsForm.is_public && (
                    <Link
                      href={`/a/${tenant.slug}/courses/${id}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      شوف صفحة المادة العامة <IconExternal size={12} />
                    </Link>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-border flex items-center justify-between">
              <Can permission="courses.delete"><Button
                variant="danger"
                type="button"
                onClick={handleDeleteCourse}
              >
                احذف المادة
              </Button></Can>

              <Can permission="courses.update"><Button
                variant="primary"
                type="submit"
                disabled={isSavingSettings}
                isLoading={isSavingSettings}
              >
                احفظ التعديلات
              </Button></Can>
            </div>
          </form>
        </Card>
        </div>
      )}

      {/* Modal: Add Module */}
      <Modal
        isOpen={isAddModuleModalOpen}
        onClose={() => setIsAddModuleModalOpen(false)}
        title="وحدة جديدة"
        subtitle="الوحدات تقسّم المنهج لأجزاء مرتّبة."
        size="md"
      >
        <form onSubmit={handleCreateModule} className="space-y-4 py-2 text-xs">
          <div>
            <label className="text-fg font-medium mb-1 block">عنوان الوحدة *</label>
            <Input
              required
              placeholder="مثلاً: الوحدة الأولى: الحركة الدائرية"
              value={moduleTitle}
              onChange={(e) => setModuleTitle(e.target.value)}
            />
          </div>
          <div>
            <label className="text-fg font-medium mb-1 block">وصف الوحدة</label>
            <Input
              placeholder="وش تتكلم عنه الوحدة باختصار"
              value={moduleDesc}
              onChange={(e) => setModuleDesc(e.target.value)}
            />
          </div>
          <div className="pt-3 border-t border-border flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setIsAddModuleModalOpen(false)}>
              إلغاء
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting} isLoading={isSubmitting}>
              سوّ الوحدة
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add Lesson */}
      <Modal
        isOpen={isAddLessonModalOpen}
        onClose={() => setIsAddLessonModalOpen(false)}
        title="درس جديد"
        subtitle="حدد نوع الدرس وتفاصيله."
        size="lg"
      >
        <form onSubmit={handleCreateLesson} className="space-y-4 py-2 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-fg font-medium mb-1 block">عنوان الدرس *</label>
              <Input
                required
                placeholder="مثلاً: قوانين نيوتن للحركة وتطبيقاتها"
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
              />
            </div>
            <div>
              <label className="text-fg font-medium mb-1 block">الوحدة</label>
              <Select
                options={[
                  { value: '', label: 'بدون وحدة' },
                  ...(course.modules?.map((m) => ({ value: m.id, label: m.title })) || []),
                ]}
                value={targetModuleId || ''}
                onChange={(e) => setTargetModuleId(e.target.value || null)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-fg font-medium mb-1 block">نوع الدرس</label>
              <Select
                options={[
                  { value: 'video', label: 'فيديو' },
                  { value: 'document', label: 'ملف PDF' },
                  { value: 'text', label: 'نص وملاحظات' },
                ]}
                value={lessonType}
                onChange={(e) => setLessonType(e.target.value as typeof lessonType)}
              />
            </div>
            <div>
              <label className="text-fg font-medium mb-1 block">المدة تقريباً (بالدقايق)</label>
              <Input
                type="number"
                min="1"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="text-fg font-medium mb-1 block">المعاينة المجانية</label>
              <Select
                options={[
                  { value: 'false', label: 'مقفول (يبي اشتراك)' },
                  { value: 'true', label: 'مفتوح للكل كمعاينة مجانية' },
                ]}
                value={String(isFreePreview)}
                onChange={(e) => setIsFreePreview(e.target.value === 'true')}
              />
            </div>
          </div>

          <div>
            <label className="text-fg font-medium mb-1 block">ملاحظات الدرس أو نصه</label>
            <textarea aria-label="ملاحظات الدرس أو نصه"
              rows={3}
              placeholder={kind.t('اكتب نبذة عن الدرس أو نصه كامل للطلاب...')}
              className="w-full rounded-md border border-border bg-background p-3 text-xs text-fg focus:outline-none focus:ring-1 focus:ring-primary"
              value={lessonContent}
              onChange={(e) => setLessonContent(e.target.value)}
            />
          </div>

          <div className="pt-3 border-t border-border flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setIsAddLessonModalOpen(false)}>
              إلغاء
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting} isLoading={isSubmitting}>
              ضيف الدرس
            </Button>
          </div>
        </form>
      </Modal>

      {editingLesson && (
        <LessonEditor
          lesson={editingLesson}
          modules={course.modules ?? []}
          onClose={() => setEditingLesson(null)}
          onSaved={() => {
            setEditingLesson(null);
            setFeedback({ type: 'success', text: 'انحفظ الدرس.' });
            void loadCourseData(true);
          }}
        />
      )}
      {questionsLesson && <LessonQuestionsManager lesson={questionsLesson} onClose={() => setQuestionsLesson(null)} />}

      {/* Modal: Add Material */}
      <Modal
        isOpen={isAddMaterialModalOpen}
        onClose={() => setIsAddMaterialModalOpen(false)}
        title="ارفق ملف للدرس"
        subtitle={kind.t('ارفع ملف PDF أو ملخص، أو حط رابط خارجي يفيد الطلاب.')}
        size="md"
      >
        <form onSubmit={handleAddMaterial} className="space-y-4 py-2 text-xs">
          <div>
            <label className="text-fg font-medium mb-1 block">اسم المرفق *</label>
            <Input
              required
              placeholder="مثلاً: ملخص الدرس وقوانين الحركة PDF"
              value={materialTitle}
              onChange={(e) => setMaterialTitle(e.target.value)}
            />
          </div>

          <div>
            <label className="text-fg font-medium mb-1 block">نوع المرفق</label>
            <Select
              options={[
                { value: 'file', label: 'ملف من جهازك (PDF / Word / Excel / PowerPoint لين 100MB)' },
                { value: 'link', label: 'رابط خارجي (Drive / Website)' },
              ]}
              value={materialKind}
              onChange={(e) => setMaterialKind(e.target.value as typeof materialKind)}
            />
          </div>

          {materialKind === 'file' ? (
            <div>
              <label className="text-fg font-medium mb-1 block">اختار الملف</label>
              <input aria-label="اختار الملف"
                type="file"
                required
                accept={MATERIAL_ACCEPT}
                onChange={(e) => setMaterialFile(e.target.files?.[0] || null)}
                className="w-full rounded-md border border-border bg-background p-2 text-xs text-secondary"
              />
            </div>
          ) : (
            <div>
              <label className="text-fg font-medium mb-1 block">الرابط الخارجي (URL) *</label>
              <Input
                required
                type="url"
                placeholder="https://..."
                value={materialUrl}
                onChange={(e) => setMaterialUrl(e.target.value)}
              />
            </div>
          )}

          <div className="pt-3 border-t border-border flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setIsAddMaterialModalOpen(false)}>
              إلغاء
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting} isLoading={isSubmitting}>
              ارفق
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

