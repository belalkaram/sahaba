'use client';

import { Can } from '../../../components/guards/Can';
import React, { useEffect, useState, useMemo } from 'react';
import { educationApi } from '../../../lib/education-api';
import type { Course } from '../../../types';
import { BookOpenIcon, SearchIcon, PlusIcon } from '../../../components/icons';

import { X } from 'lucide-react';
import { Select } from '../../../components/ui/select';
import { useToast } from '../../../components/ui/toast';
import { useConfirm } from '../../../components/ui/confirm-dialog';
import { useTenantKind } from '../../../hooks/useTenantKind';
import { apiMessage } from '../../../lib/api-message';
import { useCan } from '../../../hooks/useCan';
import { CourseCard } from '../../../features/courses/course-card';
import { TeacherPicker } from '../../../features/teachers/teacher-picker';

export default function TeacherCoursesPage() {
  const kind = useTenantKind();
  const toast = useToast();
  const confirm = useConfirm();
  const canPublish = useCan('courses.publish');
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived'>('all');

  // Modal State
  const [isCreating, setIsCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newLevel, setNewLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [newIsFree, setNewIsFree] = useState(false);
  const [newTeacher, setNewTeacher] = useState('');

  const loadCourses = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await educationApi.getCourses();
      setCourses(data);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setError(apiMessage(e, 'ما قدرنا نحمّل المواد.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourses();
  }, []);

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    try {
      setSubmitting(true);
      const created = await educationApi.createCourse({
        title: newTitle.trim(),
        code: newCode.trim() || undefined,
        description: newDesc.trim() || undefined,
        level: newLevel,
        is_free: newIsFree,
        teacher_staff_id: newTeacher || undefined,
        status: 'draft',
      });
      setNewTitle('');
      setNewCode('');
      setNewDesc('');
      setNewTeacher('');
      setIsCreating(false);
      await loadCourses();
      toast.success('تم إنشاء المادة بنجاح');
    } catch (err: unknown) {
      toast.fromError(err, 'صار خطأ وإحنا نسوّي المادة');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePublish = async (course: Course) => {
    const isCurrentlyPublished = course.status === 'published';
    const actionName = isCurrentlyPublished ? 'إلغاء نشر' : 'نشر';
    const ok = await confirm({
      title: `${actionName} المادة`,
      description: `هل أنت متأكد من ${actionName} مادة "${course.title}"؟`,
      confirmText: actionName,
      isDestructive: isCurrentlyPublished,
    });
    if (!ok) return;

    try {
      if (isCurrentlyPublished) {
        await educationApi.unpublishCourse(course.id);
      } else {
        await educationApi.publishCourse(course.id);
      }
      await loadCourses();
      toast.success(isCurrentlyPublished ? 'تم إلغاء نشر المادة' : 'تم نشر المادة بنجاح');
    } catch (err: unknown) {
      toast.fromError(err, `تعذر ${actionName} المادة`);
    }
  };

  const filteredCourses = useMemo(() => {
    return courses.filter((course) => {
      const matchesSearch =
        course.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (course.code && course.code.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (course.description && course.description.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'published' && course.status === 'published') ||
        (statusFilter === 'draft' && (course.status === 'draft' || !course.status)) ||
        (statusFilter === 'archived' && course.status === 'archived');

      return matchesSearch && matchesStatus;
    });
  }, [courses, searchQuery, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight flex items-center gap-2">
            <BookOpenIcon size={24} className="text-primary" />
            المواد
          </h1>
          <p className="text-sm text-secondary mt-1">
            {kind.t('سوّ موادك، رتّب دروسها ووحداتها، وتابع وين وصل طلابك.')}
          </p>
        </div>
        <Can permission="courses.create"><button
          onClick={() => setIsCreating(true)}
          className="inline-flex items-center gap-2 bg-primary hover:opacity-90 text-primary-foreground font-semibold px-4 py-2.5 rounded-lg text-xs transition-opacity shadow-md shadow-primary/20 shrink-0"
        >
          <PlusIcon size={16} />
          مادة جديدة
        </button></Can>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card border border-border p-3 rounded-xl shadow-sm">
        <div className="relative w-full sm:w-80">
          <SearchIcon size={16} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
          <input
            type="text"
            placeholder="دوّر بالاسم أو الكود..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-background border border-border rounded-lg ps-9 pe-3 py-2 text-xs text-foreground placeholder:text-secondary/60 focus:outline-none focus:ring-1 focus:ring-primary transition-all"
          />
        </div>

        <div tabIndex={0} className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          {(
            [
              { key: 'all', label: 'الكل' },
              { key: 'published', label: 'منشور' },
              { key: 'draft', label: 'مسودة' },
              { key: 'archived', label: 'مؤرشف' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-[12px] text-xs font-medium transition-all ${
                statusFilter === tab.key
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-secondary hover:text-foreground hover:bg-background'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="p-4 rounded-lg bg-danger/10 border border-danger/20 text-danger text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div className="py-20 text-center text-secondary text-sm">
          <div className="inline-block animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full mb-3" />
          <p>نجيب المواد...</p>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && filteredCourses.length === 0 && (
        <div className="p-12 text-center rounded-2xl bg-card border border-border">
          <BookOpenIcon size={40} className="mx-auto text-secondary/40 mb-3" />
          <h3 className="text-base font-bold text-foreground">ما فيه مواد</h3>
          <p className="text-xs text-secondary mt-1">
            {searchQuery || statusFilter !== 'all'
              ? 'ما فيه نتايج تطابق بحثك.'
              : 'ابدأ الحين وسوّ أول مادة لك، وضيف وحداتها ودروسها.'}
          </p>
          {(!searchQuery && statusFilter === 'all') && (
            <Can permission="courses.create"><button
              onClick={() => setIsCreating(true)}
              className="mt-4 inline-flex items-center gap-2 bg-primary text-primary-foreground font-semibold px-4 py-2 rounded-lg text-xs hover:opacity-90"
            >
              <PlusIcon size={14} />
              ضيف مادة
            </button></Can>
          )}
        </div>
      )}

      {/* Courses Cards Grid */}
      {!loading && !error && filteredCourses.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredCourses.map((course) => (
            <CourseCard key={course.id} course={course} canPublish={canPublish} onTogglePublish={handleTogglePublish} />
          ))}
        </div>
      )}

      {/* Course Creation Modal */}
      {isCreating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-lg rounded-2xl bg-card border border-border p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <BookOpenIcon size={18} className="text-primary" />
                مادة جديدة
              </h2>
              <button
                onClick={() => setIsCreating(false)}
                className="text-secondary hover:text-foreground text-sm font-semibold p-1"
               aria-label="إغلاق">
                
 <X size={16} strokeWidth={1.75} aria-hidden />
 </button>
            </div>

            <form onSubmit={handleCreateCourse} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-secondary mb-1">
                  اسم المادة <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="مثلاً: فيزياء الميكانيكا والحركة"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3.5 py-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">كود المادة</label>
                  <input aria-label="كود المادة"
                    type="text"
                    placeholder="مثلاً: PHYS-101"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    className="w-full bg-background border border-border rounded-lg px-3.5 py-2 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">المستوى</label>
                  <Select className="w-full" aria-label="المستوى"
                    value={newLevel}
                    onChange={(e) => setNewLevel(e.target.value as 'beginner' | 'intermediate' | 'advanced')}
                  >
                    <option className="bg-surface text-fg py-1.5" value="beginner">مبتدئ</option>
                    <option className="bg-surface text-fg py-1.5" value="intermediate">متوسط</option>
                    <option className="bg-surface text-fg py-1.5" value="advanced">متقدم</option>
                  </Select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-secondary mb-1">وصف المادة</label>
                <textarea aria-label="وصف المادة"
                  rows={3}
                  placeholder={kind.t('باختصار: وش يتعلّم الطالب في هذي المادة...')}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3.5 py-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <TeacherPicker value={newTeacher} onChange={setNewTeacher} required />

              <div className="p-3 rounded-lg bg-background border border-border flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-foreground block">مادة مجانية (للكل)</span>
                  <span className="text-xs text-secondary">
                    {kind.t('إذا فعّلته، أي طالب مسجّل يقدر يدخل المحتوى بدون باقة.')}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={newIsFree}
                  onChange={(e) => setNewIsFree(e.target.checked)}
                  className="w-4 h-4 rounded-xs text-primary focus:ring-primary accent-primary"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="px-4 py-2 rounded-lg border border-border text-xs text-secondary hover:text-foreground hover:bg-background transition-colors"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-primary hover:opacity-90 text-primary-foreground font-semibold text-xs transition-opacity shadow-sm disabled:opacity-50"
                >
                  {submitting ? 'نسوّيه...' : 'احفظ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
