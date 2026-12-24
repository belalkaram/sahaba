'use client';

import React from 'react';
import Link from 'next/link';
import { BookOpen, ClipboardList, FileQuestion, Layers, PlaySquare, Users } from 'lucide-react';
import { Badge, type BadgeVariant } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { buttonClasses } from '../../components/ui/button-styles';
import { Card } from '../../components/ui/card';
import { ProtectedImage } from '../../components/ui/protected-image';
import { useTenantKind } from '../../hooks/useTenantKind';
import { formatDateShort, formatNumber } from '../../lib/format';
import type { Course } from '../../types';

const STATUS: Record<string, { label: string; variant: BadgeVariant }> = {
  published: { label: 'منشور', variant: 'success' },
  draft: { label: 'مسودة', variant: 'neutral' },
  archived: { label: 'مؤرشف', variant: 'warning' },
};
const LEVELS: Record<string, string> = { beginner: 'مبتدئ', intermediate: 'متوسط', advanced: 'متقدم' };

/** One course with its real counters (from GET /courses), cover and teacher. */
export function CourseCard({ course, canPublish, onTogglePublish }: { course: Course; canPublish: boolean; onTogglePublish: (course: Course) => void }) {
  const kind = useTenantKind();
  const published = course.status === 'published';
  const status = STATUS[course.status] ?? STATUS.draft;
  const lessons = course.lessons_count ?? 0;
  const drafts = lessons - (course.published_lessons_count ?? 0);
  const teacher = (course.teacher as { user?: { name?: string } } | undefined)?.user?.name;

  const stats: [React.ElementType, string, number][] = [
    [Users, kind.learners, course.enrollments_count ?? 0],
    [Layers, 'الوحدات', course.modules_count ?? 0],
    [PlaySquare, 'الدروس', lessons],
    [FileQuestion, 'الاختبارات', course.exams_count ?? 0],
    [ClipboardList, 'الواجبات', course.assignments_count ?? 0],
  ];

  return (
    <Card padding="none" className="flex h-full flex-col overflow-hidden">
      <div className="relative h-36 shrink-0 overflow-hidden bg-surface-muted">
        {course.has_cover ? (
          <ProtectedImage url={`/courses/${course.id}/cover`} alt="" className="h-36 w-full object-cover" />
        ) : (
          <div className="grid h-full place-items-center text-fg-subtle">
            <BookOpen size={36} strokeWidth={1.5} aria-hidden />
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge size="sm" variant={status.variant}>{status.label}</Badge>
            <Badge size="sm" variant={course.is_free ? 'info' : 'neutral'}>{course.is_free ? 'مجاني' : 'ضمن باقة'}</Badge>
            {course.level && <Badge size="sm">{LEVELS[course.level] ?? course.level}</Badge>}
          </div>
          <h3 className="break-words text-base font-bold text-fg">{course.title}</h3>
          <p className="text-xs text-fg-muted">
            {teacher && `${teacher}`}
            {teacher && course.code && ' · '}
            {course.code && <span className="ltr-isolate">{course.code}</span>}
            {published && course.published_at && ` · انتشر ${formatDateShort(course.published_at)}`}
          </p>
          {course.description && <p className="line-clamp-2 text-sm leading-relaxed text-fg-muted">{course.description}</p>}
        </div>

        <dl className="grid grid-cols-3 gap-2 text-center">
          {stats.map(([Icon, label, value]) => (
            <div key={label} className="rounded-md bg-surface-muted px-2 py-2">
              <dt className="flex items-center justify-center gap-1 text-xs text-fg-muted">
                <Icon size={13} aria-hidden /> {label}
              </dt>
              <dd className="mt-0.5 text-base font-bold text-fg tabular">{formatNumber(value)}</dd>
            </div>
          ))}
        </dl>
        {drafts > 0 && <p className="text-xs text-warning">{kind.t(`${formatNumber(drafts)} من الدروس مسودة، ما يشوفها الطلاب.`)}</p>}

        <div className="mt-auto flex items-center gap-2 border-t border-border pt-4">
          <Link href={`/teacher/courses/${course.id}`} className={buttonClasses('primary', 'sm', 'flex-1')}>
            {canPublish ? 'رتّب المحتوى' : 'شوف المحتوى'}
          </Link>
          {canPublish && (
            <Button size="sm" variant="secondary" onClick={() => onTogglePublish(course)} title={published ? 'وقّف النشر ورجّعه مسودة' : kind.t('انشر المادة للطلاب')}>
              {published ? 'وقّف النشر' : 'انشر'}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
