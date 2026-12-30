'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Building2, GraduationCap, MapPin, MonitorPlay, Sparkles, UserRound, Users } from 'lucide-react';
import { publicApi, type DirectoryAcademy, type DirectoryTeacher } from '../../lib/public-api';
import { CardSlider } from './card-slider';
import { SectionHeading } from './story-sections';
import { Badge } from '../../components/ui/badge';
import { buttonClasses } from '../../components/ui/button-styles';
import { IconNext } from '../../components/icons/directional';
import { formatNumber } from '../../lib/format';
import { mediaSrc } from '../../lib/media-src';
import { tenantWording } from '../../lib/tenant-wording';

/** Remote image that falls back to `children` if the file is missing or fails to load. */
export function SafeImage({
  src,
  width,
  height,
  className,
  children,
}: {
  src: string | null;
  width: number;
  height: number;
  className?: string;
  children: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  // A server-rendered image can fail before React attaches onError; catch that on mount.
  const checkLoaded = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, []);
  const url = mediaSrc(src);
  if (!url || failed) return <>{children}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tenant-served image in a fixed box
    <img ref={checkLoaded} src={url} alt="" width={width} height={height} loading="lazy" decoding="async" onError={() => setFailed(true)} className={className} />
  );
}

export function academyKind(academy: Pick<DirectoryAcademy, 'type' | 'organization_kind'>): string {
  return tenantWording(academy).kind;
}

/** Academy card used on the landing slider and in the full directory. */
export function AcademyCard({ academy }: { academy: DirectoryAcademy }) {
  const w = tenantWording(academy);
  const Mark = w.isTeacher ? UserRound : Building2;
  const counts = [
    { key: 'courses', icon: BookOpen, value: academy.courses_count, label: 'مادة' },
    { key: 'teachers', icon: Users, value: w.isTeacher ? null : academy.teachers_count, label: 'معلم' },
  ].filter((item) => Boolean(item.value));

  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xs transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-1 hover:border-primary/40 hover:shadow-md">
      {/* The academy's own colour is decoration only: no text sits on it, so its contrast never matters. */}
      <div className="relative h-28 shrink-0 bg-gradient-brand" style={academy.primary_color ? { background: academy.primary_color } : undefined} aria-hidden>
        <span className="pattern-overlay opacity-60 [background-color:rgba(255,255,255,0.18)]" />
      </div>

      <div className="flex flex-1 flex-col px-5 pb-5">
        <div className="mb-3 flex items-end justify-between gap-3">
          <span className="relative -mt-20 grid h-40 w-40 shrink-0 place-items-center overflow-hidden rounded-xl border-4 border-surface-raised bg-surface-raised text-primary shadow-sm">
            <SafeImage src={academy.logo_url} width={160} height={160} className="h-full w-full object-contain p-2">
              <Mark size={64} strokeWidth={1.75} aria-hidden />
            </SafeImage>
          </span>
          {academy.is_featured && (
            <Badge variant="accent" size="sm" icon={<Sparkles size={11} aria-hidden />}>
              {w.featured}
            </Badge>
          )}
        </div>

        <h3 className="line-clamp-2 break-words text-lg font-bold leading-snug text-fg transition-colors group-hover:text-primary">{academy.name}</h3>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-muted">
          <span>{academyKind(academy)}</span>
          {academy.city && (
            <span className="inline-flex items-center gap-1">
              <MapPin size={14} className="text-primary" aria-hidden />
              {academy.city}
            </span>
          )}
        </p>

        {academy.tagline && <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-fg-muted">{academy.tagline}</p>}

        <div className="mb-5 mt-4 flex flex-wrap items-center gap-2">
          {academy.services.includes('online') && (
            <Badge variant="brand" size="sm" icon={<MonitorPlay size={12} aria-hidden />}>
              أونلاين
            </Badge>
          )}
          {academy.services.includes('offline') && (
            <Badge variant="neutral" size="sm" icon={<Building2 size={12} aria-hidden />}>
              أوفلاين
            </Badge>
          )}
          {counts.map(({ key, icon: Icon, value, label }) => (
            <span key={key} className="inline-flex items-center gap-1 text-xs text-fg-muted">
              <Icon size={13} aria-hidden /> {formatNumber(value ?? 0)} {label}
            </span>
          ))}
        </div>

        <Link href={academy.academy_url} aria-label={`شوف الصفحة: ${academy.name}`} className={buttonClasses('subtle', 'md', 'mt-auto w-full')}>
          شوف الصفحة
          <IconNext size={16} />
        </Link>
      </div>
    </article>
  );
}

/** Teacher card used on the landing slider and in the full directory. */
export function TeacherCard({ teacher }: { teacher: DirectoryTeacher }) {
  return (
    <article className="group relative flex h-full min-w-0 flex-col items-center overflow-hidden rounded-xl border border-border bg-surface p-5 text-center shadow-xs transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-1 hover:border-primary/40 hover:shadow-md">
      <span className="absolute inset-x-0 top-0 h-36 bg-primary-subtle" aria-hidden />
      {teacher.is_featured && (
        <span className="absolute end-4 top-4">
          <Badge variant="accent" size="sm" icon={<Sparkles size={11} aria-hidden />}>
            مميّز
          </Badge>
        </span>
      )}

      <span className="arch relative mb-5 h-60 w-52 max-w-full shrink-0 overflow-hidden border-4 border-surface-raised bg-surface-raised shadow-sm">
        <SafeImage src={teacher.photo_url} width={208} height={240} className="h-full w-full object-cover">
          <span className="grid h-full w-full place-items-center font-display text-7xl text-primary">{teacher.name.slice(0, 1)}</span>
        </SafeImage>
      </span>

      <h3 className="line-clamp-2 max-w-full break-words text-lg font-bold leading-snug text-fg transition-colors group-hover:text-primary">{teacher.name}</h3>
      <p className="mt-1 line-clamp-1 max-w-full text-sm text-fg-muted">{teacher.headline || 'معلم معتمد'}</p>
      {teacher.bio && <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-fg-muted">{teacher.bio}</p>}

      <div className="mb-4 mt-2 flex max-w-full flex-wrap items-center justify-center gap-x-4 text-xs text-fg-muted">
        <Link href={teacher.academy_url} className="inline-flex min-h-10 min-w-0 max-w-full items-center gap-1.5 hover:text-primary">
          <GraduationCap size={14} className="shrink-0 text-primary" aria-hidden />
          <span className="truncate">{teacher.tenant_name}</span>
        </Link>
        {Boolean(teacher.courses_count) && (
          <span className="inline-flex items-center gap-1.5">
            <BookOpen size={14} className="shrink-0 text-primary" aria-hidden /> {formatNumber(teacher.courses_count ?? 0)} مادة
          </span>
        )}
      </div>

      <Link href={teacher.profile_url} aria-label={`شوف صفحته: ${teacher.name}`} className={buttonClasses('subtle', 'md', 'mt-auto w-full')}>
        شوف صفحته
        <IconNext size={16} />
      </Link>
    </article>
  );
}

/** Link to the full directory, centred under the slider it belongs to. */
function DirectoryLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <div className="mt-8 flex justify-center" data-reveal>
      <Link href={href} className={buttonClasses('secondary', 'lg')}>
        {children}
        <IconNext size={16} />
      </Link>
    </div>
  );
}

/**
 * `initial` is what the server fetched: a list, or null when it could not reach the API. Only in
 * the null case does the browser ask again, so a slow API at build time does not hide the section.
 */
function useShowcase<T>(initial: T[] | null, load: () => Promise<T[]>): T[] {
  const [items, setItems] = useState<T[]>(initial ?? []);
  useEffect(() => {
    if (initial !== null) return;
    let cancelled = false;
    load()
      .then((data) => !cancelled && setItems(data))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);
  return items;
}

export function AcademiesSection({ initial }: { initial: DirectoryAcademy[] | null }) {
  const academies = useShowcase(initial, () => publicApi.getDirectoryAcademies({ per_page: 6 }).then((r) => r.academies));
  if (academies.length === 0) return null;

  return (
    <section id="academies" className="scroll-mt-24 py-20 lg:py-28" data-reveal-group>
      <div className="mx-auto max-w-[var(--content-max)] px-4 sm:px-6">
        <SectionHeading
          eyebrow="معنا على سحابة"
          title="أكاديميات ومراكز ومعلمين مستقلين يدرّسون عليها الحين"
          description="ادخل صفحة أي واحد منهم وشوف مواده ومعلمينه وكيف تسجّل عنده."
        />
        <CardSlider label="الأكاديميات والمراكز">
          {academies.map((academy) => (
            <AcademyCard key={academy.slug} academy={academy} />
          ))}
        </CardSlider>
        <DirectoryLink href="/academies">تصفّح الدليل كامل</DirectoryLink>
      </div>
    </section>
  );
}

export function TeachersSection({ initial }: { initial: DirectoryTeacher[] | null }) {
  const teachers = useShowcase(initial, () => publicApi.getDirectoryTeachers({ per_page: 6 }));
  if (teachers.length === 0) return null;

  return (
    <section id="teachers" className="scroll-mt-24 bg-surface py-20 lg:py-28" data-reveal-group>
      <div className="mx-auto max-w-[var(--content-max)] px-4 sm:px-6">
        <SectionHeading
          eyebrow="نخبة المعلمين"
          title="معلمين اختاروا يطلعون للناس"
          description="كل معلم هنا فعّل ملفه العام بنفسه، وصفحته فيها مواده المنشورة."
        />
        <CardSlider label="المعلمين">
          {teachers.map((teacher) => (
            <TeacherCard key={teacher.id} teacher={teacher} />
          ))}
        </CardSlider>
        <DirectoryLink href="/teachers">كل المعلمين</DirectoryLink>
      </div>
    </section>
  );
}
