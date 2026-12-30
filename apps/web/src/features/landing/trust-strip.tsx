'use client';

import React from 'react';
import Link from 'next/link';
import { Building2, GraduationCap, Library, MapPin, UserRound, type LucideIcon } from 'lucide-react';
import type { DirectoryAcademy, PublicStats } from '../../lib/public-api';
import { SafeImage } from './showcase';
import { useCountUp } from '../../lib/motion/count-up';
import { formatNumber } from '../../lib/format';
import { tenantWording } from '../../lib/tenant-wording';

/** Below this many academies the platform's numbers are not shown: small counts read as an empty platform. */
const MIN_ACADEMIES_FOR_STATS = 10;

function StatValue({ value }: { value: number }) {
  const ref = useCountUp(value, (n) => formatNumber(Math.round(n)));
  return (
    <span ref={ref} className="tabular">
      {formatNumber(value)}
    </span>
  );
}

interface Stat {
  key: string;
  label: string;
  value: number;
  icon: LucideIcon;
}

function visibleStats(stats: PublicStats | null): Stat[] {
  if (!stats || stats.academies_count < MIN_ACADEMIES_FOR_STATS) return [];
  return [
    { key: 'academies', label: 'مركز وأكاديمية', value: stats.academies_count, icon: Building2 },
    { key: 'teachers', label: 'معلم ومعلمة', value: stats.teachers_count, icon: GraduationCap },
    { key: 'courses', label: 'مادة منشورة', value: stats.courses_count ?? 0, icon: Library },
    { key: 'cities', label: 'مدينة', value: stats.cities_count, icon: MapPin },
  ].filter((s) => s.value > 0);
}

/**
 * Trust strip: the academies that opted into the directory and, once there are enough of them, the
 * platform's real numbers. Nothing here is illustrative; with nothing real to show it is absent.
 */
export function TrustStrip({ stats, academies }: { stats: PublicStats | null; academies: DirectoryAcademy[] }) {
  const numbers = visibleStats(stats);
  if (numbers.length === 0 && academies.length === 0) return null;

  return (
    <section className="border-y border-border bg-surface py-10" data-reveal-group>
      <div className="mx-auto flex max-w-[var(--content-max)] flex-col items-center gap-8 px-4 sm:px-6">
        {numbers.length > 0 && (
          <dl className="flex w-full max-w-4xl flex-wrap justify-center gap-3" data-reveal>
            {numbers.map(({ key, label, value, icon: Icon }) => (
              <div
                key={key}
                className="flex w-[calc((100%-0.75rem)/2)] flex-col items-center rounded-xl border border-border bg-surface-muted/50 px-3 py-4 text-center sm:w-auto sm:flex-1"
              >
                <span className="mb-2 grid h-9 w-9 place-items-center rounded-md bg-primary-subtle text-primary">
                  <Icon size={18} strokeWidth={1.75} aria-hidden />
                </span>
                <dt className="order-last text-xs text-fg-muted">{label}</dt>
                <dd className="font-display text-2xl text-fg sm:text-3xl">
                  <StatValue value={value} />
                </dd>
              </div>
            ))}
          </dl>
        )}

        {academies.length > 0 && (
          <div className="flex w-full flex-col items-center gap-4" data-reveal>
            <p className="text-center text-sm font-semibold text-fg-muted">أكاديميات ومراكز شغّالة على سحابة</p>
            <ul className="flex w-full flex-wrap justify-center gap-3 sm:gap-5">
              {academies.map((a) => (
                <li key={a.slug} className="w-[calc((100%-0.75rem)/2)] min-w-0 sm:w-56">
                  <Link
                    href={a.academy_url}
                    className="flex h-full flex-col items-center gap-3 rounded-xl border border-border bg-surface-muted/50 p-3 text-center transition-colors sm:p-4 hover:border-primary/40 hover:bg-primary-subtle"
                  >
                    <span className="grid aspect-square w-full shrink-0 place-items-center overflow-hidden rounded-lg bg-primary-subtle text-primary">
                      <SafeImage src={a.logo_url} width={192} height={192} className="h-full w-full bg-surface object-contain p-2">
                        {tenantWording(a).isTeacher ? <UserRound size={64} strokeWidth={1.5} aria-hidden /> : <Building2 size={64} strokeWidth={1.5} aria-hidden />}
                      </SafeImage>
                    </span>
                    <span className="line-clamp-2 max-w-full break-words text-sm font-bold text-fg sm:text-base">{a.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
