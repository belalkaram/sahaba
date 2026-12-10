'use client';

import React from 'react';
import { BookOpen, Users } from 'lucide-react';
import { CardGrid, CourseCard, TeacherCard } from './cards';
import type { PublicResult } from './types';
import type { PublicCourse, PublicTeacher } from '../../lib/public-api';
import { EmptyState } from '../../components/ui/empty-state';
import { PublicErrorState } from './public-error-state';
import { useAcademy } from './academy-context';
import { tenantWording } from '../../lib/tenant-wording';

/** Renders error / empty / ready for a server-loaded public list so each state is explicit. */
function ListState<T>({ state, empty, children }: { state: PublicResult<T[]>; empty: React.ReactNode; children: (items: T[]) => React.ReactNode }) {
  if (state.status === 'error') return <PublicErrorState title="ما قدرنا نحمّل القائمة" />;
  if (state.status === 'not_found') return <>{empty}</>;
  return state.data.length === 0 ? <>{empty}</> : <>{children(state.data)}</>;
}

export function CourseList({ state, slug }: { state: PublicResult<PublicCourse[]>; slug: string }) {
  const w = tenantWording(useAcademy());
  return (
    <ListState
      state={state}
      empty={<EmptyState compact icon={<BookOpen size={20} aria-hidden />} title="ما فيه مقررات معروضة للحين" description={`هنا بتطلع المقررات اللي ${w.g('تختار', 'يختار')} ${w.the} ${w.g('تعرضها', 'يعرضها')} للزوار.`} />}
    >
      {(courses) => (
        <CardGrid>
          {courses.map((c) => (
            <CourseCard key={c.id} course={c} slug={slug} />
          ))}
        </CardGrid>
      )}
    </ListState>
  );
}

export function TeacherList({ state, slug }: { state: PublicResult<PublicTeacher[]>; slug: string }) {
  return (
    <ListState
      state={state}
      empty={<EmptyState compact icon={<Users size={20} aria-hidden />} title="ما فيه معلمين معروضين للحين" description="هنا بيطلعون المعلمين اللي فعّلوا عرض ملفهم العام." />}
    >
      {(teachers) => (
        <CardGrid className="lg:grid-cols-4">
          {teachers.map((t) => (
            <TeacherCard key={t.id} teacher={t} slug={slug} />
          ))}
        </CardGrid>
      )}
    </ListState>
  );
}

export function SectionTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4 sm:mb-6">
      <div className="min-w-0">
        <h2 className="tl-title heading-accent break-words font-display text-2xl text-fg">{title}</h2>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-fg-muted sm:text-base">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
