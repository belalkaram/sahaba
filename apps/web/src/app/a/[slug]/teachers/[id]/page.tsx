import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CardGrid, CourseCard, PublicImage } from '../../../../../features/public-academy/cards';
import { SectionTitle } from '../../../../../features/public-academy/list-sections';
import { PublicErrorState } from '../../../../../features/public-academy/public-error-state';
import { getPublicTeacher } from '../../../../../features/public-academy/server/queries';
import { IconBack } from '../../../../../components/icons';

type Params = { params: Promise<{ slug: string; id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, id } = await params;
  const teacher = await getPublicTeacher(slug, id);
  if (teacher.status !== 'ready') return {};
  return { title: teacher.data.name, description: teacher.data.headline ?? undefined };
}

/** One teacher's public profile, rendered on the server (PERF-11). Hidden or unknown → 404 (not-found.tsx). */
export default async function AcademyTeacherPage({ params }: Params) {
  const { slug, id } = await params;
  const state = await getPublicTeacher(slug, id);

  if (state.status === 'not_found') notFound();
  if (state.status === 'error') return <div className="py-16"><PublicErrorState title="ما قدرنا نحمّل الملف" /></div>;

  const t = state.data;
  return (
    <div className="mx-auto max-w-[var(--content-max)] px-4 py-10 sm:px-6">
      <Link href={`/a/${slug}/teachers`} className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
        <IconBack size={14} /> كل المعلمين
      </Link>

      <section className="flex flex-col items-center gap-6 rounded-xl border border-border bg-surface p-6 text-center sm:flex-row sm:text-start">
        <div className="h-36 w-36 shrink-0 overflow-hidden rounded-full border-2 border-border bg-surface-muted">
          <PublicImage src={t.image_url} alt={t.name} fallback={t.name} />
        </div>
        <div className="min-w-0 space-y-2">
          <h1 className="break-words font-display text-3xl text-fg">{t.name}</h1>
          {t.headline && <p className="break-words text-lg text-fg-muted">{t.headline}</p>}
          {t.bio && <p className="whitespace-pre-line break-words pt-2 text-fg-muted">{t.bio}</p>}
        </div>
      </section>

      <section className="mt-12">
        <SectionTitle title="مقررات المعلم" />
        {t.courses && t.courses.length > 0 ? (
          <CardGrid>
            {t.courses.map((c) => (
              <CourseCard key={c.id} course={c} slug={slug} />
            ))}
          </CardGrid>
        ) : (
          <p className="rounded-lg border border-dashed border-border p-8 text-center text-fg-muted">ما فيه مقررات معروضة لهذا المعلم حالياً.</p>
        )}
      </section>
    </div>
  );
}
