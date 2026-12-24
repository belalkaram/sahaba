'use client';

/**
 * Shared pieces for the template heroes (ADR-007): the data every hero shows and small parts
 * (meta chips, join links, stats) so each template only decides layout and look.
 */
import React from 'react';
import Link from 'next/link';
import { Building2, MapPin, MonitorPlay, UserRound } from 'lucide-react';
import type { AcademyProfile } from '../../../lib/public-api';
import { academyKind } from '../../landing/showcase';
import { formatNumber } from '../../../lib/format';
import { cn } from '../../../lib/cn';
import { tenantWording } from '../../../lib/tenant-wording';
import { resolveHeroLabels } from '../hero-labels';

export interface HeroStats {
  courses: number | null;
  teachers: number | null;
  free: number | null;
}

export interface HeroProps {
  academy: AcademyProfile;
  stats: HeroStats;
  /** Owner's "stats" section toggle. */
  showStats: boolean;
}

export function heroLinks(academy: AcademyProfile) {
  const w = tenantWording(academy);
  return {
    courses: `/a/${academy.slug}/courses`,
    join: academy.accepts_registrations
      ? { href: `/register?academy=${encodeURIComponent(academy.slug)}`, label: w.isCreator ? 'انضم الآن' : w.isTeacher ? 'سجّل مع المعلم' : `سجّل في ${w.the}` }
      : { href: `/login?tenant=${encodeURIComponent(academy.slug)}`, label: 'عندي حساب — تسجيل الدخول' },
  };
}

/** Kind · city · online/offline, as chips or plain inline text. Labels come from the platform (hero-labels). */
export function HeroMeta({ academy, className, chipClassName }: { academy: AcademyProfile; className?: string; chipClassName?: string }) {
  const labels = resolveHeroLabels(academy.labels, academyKind(academy), academy.city);
  return (
    <p className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 text-sm', className)}>
      <span className={cn('inline-flex items-center gap-1.5', chipClassName)}>
        {tenantWording(academy).isTeacher ? <UserRound size={13} aria-hidden /> : <Building2 size={13} aria-hidden />}
        {labels.kind}
      </span>
      {labels.city && (
        <span className="inline-flex items-center gap-1.5">
          <MapPin size={13} aria-hidden />
          {labels.city}
        </span>
      )}
      {academy.services.includes('online') && (
        <span className="inline-flex items-center gap-1.5">
          <MonitorPlay size={13} aria-hidden />
          {labels.online}
        </span>
      )}
      {academy.services.includes('offline') && <span>{labels.offline}</span>}
    </p>
  );
}

/**
 * The stat entries to show; free courses only when there are some. A zero is dropped: a visitor
 * reading "0 courses" in the hero learns nothing and the page looks abandoned (null = still loading).
 */
export function statItems(stats: HeroStats, academy?: AcademyProfile): Array<{ label: string; value: number | null }> {
  const items: Array<{ label: string; value: number | null }> = [{ label: 'مادة منشورة', value: stats.courses }];
  // An independent teacher is the only teacher: a teacher count says nothing.
  if (!tenantWording(academy).isTeacher && !tenantWording(academy).isCreator) items.push({ label: 'معلم', value: stats.teachers });
  if (stats.free !== null && stats.free > 0) items.push({ label: 'مادة مجانية', value: stats.free });
  return items.filter((s) => s.value !== 0);
}

export function statValue(v: number | null): string {
  return v === null ? '—' : formatNumber(v);
}

export function HeroLogo({ academy, className }: { academy: AcademyProfile; className?: string }) {
  if (!academy.logo_url) return null;
  // eslint-disable-next-line @next/next/no-img-element -- tenant logo served by the API, fixed box
  return <img src={academy.logo_url} alt="" width={88} height={88} className={cn('object-contain', className)} />;
}

export function JoinNote({ academy, className }: { academy: AcademyProfile; className?: string }) {
  if (!academy.accepts_registrations) return null;
  const w = tenantWording(academy);
  if (w.isCreator) return <p className={cn('text-xs', className)}>حسابك يتفعّل بعد الدفع.</p>;
  return <p className={cn('text-xs', className)}>{w.the} {w.g('تراجع', 'يراجع')} طلبك قبل ما يتفعّل حسابك.</p>;
}

export { Link };
