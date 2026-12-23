/**
 * TL-2/TL-3 (ADR-007): Server Component layout for public academy pages.
 *
 * - Fetches the academy profile server-side (data cache 60s, tagged `tenant-landing-{slug}`;
 *   features/public-academy/server). The pages fetch their lists/details the same way (PERF-11).
 * - Derives CSS theme tokens from the published palette and injects them into <head>.
 * - Renders the active template's Header (only that template's code is sent to the browser).
 * - Passes the profile to <AcademyProvider> so all client pages can call useAcademy().
 * - Renders <PoweredByFooter> OUTSIDE template scope — cannot be hidden by any template.
 * - The editor's draft preview (?preview=<token>) is resolved client-side in LandingShell,
 *   because layouts do not receive search params; the published page keeps its ISR cache.
 */
import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { LandingShell } from '../../../features/tenant-landing/landing-shell';
// Per-template styling of cards, titles and panels below the hero (scoped by [data-template]).
import '../../../features/tenant-landing/templates/templates.css';
import { PoweredByFooter } from '../../../features/tenant-landing/sections/powered-by-footer';
import { getAcademyProfile } from '../../../features/public-academy/server/queries';
import { buttonClasses } from '../../../components/ui/button-styles';

/**
 * Academy name and tagline as the default title/description of every page under /a/{slug};
 * detail pages title themselves «<course or teacher> · <academy>».
 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const profile = await getAcademyProfile(slug);
  if (profile.status !== 'ready') return {};
  return {
    title: { default: profile.data.name, template: `%s · ${profile.data.name}` },
    description: profile.data.brand_tagline ?? undefined,
  };
}

/** Public, unauthenticated academy pages. The academy is identified by the URL slug only. */
export default async function AcademyLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const result = await getAcademyProfile(slug);

  if (result.status === 'not_found') {
    notFound();
  }

  if (result.status === 'error') {
    return (
      <div className="grid min-h-screen place-items-center bg-surface-sunken px-4 text-center">
        <div className="max-w-sm space-y-4">
          <h1 className="text-2xl font-bold text-fg">ما قدرنا نحمّل الصفحة</h1>
          <p className="text-fg-muted">تأكد من الاتصال وجرّب مرة ثانية.</p>
          <Link href="/" className={buttonClasses('primary', 'md')}>
            ارجع للرئيسية
          </Link>
        </div>
      </div>
    );
  }

  const profile = result.data;
  // Theme tokens, template header and the draft preview (?preview=) are resolved in LandingShell.
  return (
    <LandingShell profile={{ ...profile, slug }} footer={
        <PoweredByFooter
          academyName={profile.name}
          parentLoginHref={profile.parent_portal ? `/parent-login?tenant=${encodeURIComponent(slug)}` : undefined}
        />
      }>
      {children}
    </LandingShell>
  );
}
