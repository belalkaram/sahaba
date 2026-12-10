import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ListChecks, PlayCircle } from 'lucide-react';
import { PublicImage } from '../../../../../features/public-academy/cards';
import { PublicErrorState } from '../../../../../features/public-academy/public-error-state';
import { getPublicCourse } from '../../../../../features/public-academy/server/queries';
import { Badge } from '../../../../../components/ui/badge';
import { IconBack } from '../../../../../components/icons';
import { buttonClasses } from '../../../../../components/ui/button-styles';

const LEVELS: Record<string, string> = { beginner: 'مبتدئ', intermediate: 'متوسط', advanced: 'متقدم' };

type Params = { params: Promise<{ slug: string; id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, id } = await params;
  const course = await getPublicCourse(slug, id);
  if (course.status !== 'ready') return {};
  return { title: course.data.title, description: course.data.summary || undefined };
}

/** One published course, rendered on the server (PERF-11). Unknown or hidden → 404 (not-found.tsx). */
export default async function AcademyCoursePage({ params }: Params) {
  const { slug, id } = await params;
  const state = await getPublicCourse(slug, id);

  if (state.status === 'not_found') notFound();
  if (state.status === 'error') return <div className="py-16"><PublicErrorState title="ما قدرنا نحمّل المقرر" /></div>;

  const c = state.data;
  return (
    <div className="mx-auto max-w-[var(--content-max)] px-4 py-10 sm:px-6">
      <Link href={`/a/${slug}/courses`} className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
        <IconBack size={14} /> كل المقررات
      </Link>
      <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-6">
          <div className="aspect-[16/9] overflow-hidden rounded-xl border border-border bg-surface-muted">
            <PublicImage src={c.image_url} alt={c.title} fallback={c.title} />
          </div>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {c.level && <Badge variant="info">{LEVELS[c.level] ?? c.level}</Badge>}
              <Badge variant={c.is_free ? 'success' : 'neutral'}>{c.is_free ? 'مجاني' : 'ضمن باقة'}</Badge>
            </div>
            <h1 className="break-words font-display text-3xl text-fg">{c.title}</h1>
            {c.description && <p className="whitespace-pre-line break-words text-fg-muted">{c.description}</p>}
          </div>
        </div>

        <aside className="min-w-0 space-y-5">
          <div className="space-y-4 rounded-xl border border-border bg-surface p-5">
            <div className="flex items-center gap-3 text-fg-muted">
              <PlayCircle size={18} aria-hidden />
              <span>{c.lesson_count ?? 0} درس</span>
            </div>
            {c.teacher && (
              <Link href={`/a/${slug}/teachers/${c.teacher.id}`} className="block text-sm">
                <span className="text-fg-subtle">المعلم: </span>
                <span className="font-semibold text-primary hover:underline">{c.teacher.name}</span>
              </Link>
            )}
            <Link href={`/login?tenant=${encodeURIComponent(slug)}`} className={buttonClasses('primary', 'lg', 'w-full')}>
              سجّل دخولك وانضم
            </Link>
          </div>

          {c.modules && c.modules.length > 0 && (
            <div className="rounded-xl border border-border bg-surface p-5">
              <h2 className="mb-3 flex items-center gap-2 font-bold text-fg">
                <ListChecks size={18} aria-hidden /> محتوى المقرر
              </h2>
              <ol className="space-y-2">
                {c.modules.map((m, i) => (
                  <li key={i} className="break-words rounded-md bg-surface-muted px-3 py-2 text-sm text-fg">
                    {m.title}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
