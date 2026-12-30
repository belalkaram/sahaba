'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { useAcademy } from '../../../public-academy/academy-context';
import { ThemeSwitcher } from '../../../../components/layout/theme-switcher';
import { BrandMark } from '../../../../components/brand/brand-mark';
import { buttonClasses } from '../../../../components/ui/button-styles';
import { cn } from '../../../../lib/cn';

import { tenantWording } from '../../../../lib/tenant-wording';
/**
 * TL-3 (ADR-007): Oasis template header.
 * Sticky navigation bar with logo, academy name, section links, theme switcher, login CTA.
 * This is the "الواحة" template's chrome; beacon/breeze/atlas/horizon ship their own headers in TL-4.
 */
export function OasisHeader() {
  const academy = useAcademy();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const base = `/a/${academy.slug}`;
  const links = [
    { href: base, label: 'الرئيسية', exact: true },
    { href: `${base}/courses`, label: 'المواد' },
    { href: `${base}/teachers`, label: tenantWording(academy).isCreator ? 'عن المقدّم' : tenantWording(academy).isTeacher ? 'عن المعلم' : 'المعلمين' },
  ];
  const isActive = (l: (typeof links)[number]) =>
    l.exact ? pathname === l.href : pathname.startsWith(l.href);
  const loginHref = `/login?tenant=${encodeURIComponent(academy.slug)}`;

  return (
    <header className="chrome-surface sticky top-0 z-40 border-b border-border shadow-xs">
      <div className="mx-auto grid h-16 sm:h-[68px] max-w-[var(--content-max)] grid-cols-[1fr_auto] items-center gap-2 px-4 sm:gap-4 sm:px-6 md:grid-cols-[1fr_auto_1fr]">
        <Link href={base} className="flex min-w-0 max-w-full items-center gap-2.5 justify-self-start">
          {academy.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- tenant logo served by the API
            <img
              src={academy.logo_url}
              alt=""
              className="h-10 min-w-10 w-auto max-w-20 sm:max-w-28 shrink-0 rounded-md border border-border bg-white object-contain p-1"
            />
          ) : (
            <BrandMark size={36} decorative />
          )}
          <span className="truncate font-display text-base text-fg sm:text-lg">{academy.name}</span>
        </Link>

        <nav
          className="hidden items-center justify-center gap-1 md:flex"
          aria-label="التنقل في الصفحة"
        >
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isActive(l) ? 'page' : undefined}
              className={cn(
                'whitespace-nowrap rounded-md px-4 py-2 text-[0.9375rem] font-medium transition-colors',
                isActive(l)
                  ? 'bg-primary-subtle font-semibold text-primary-subtle-fg'
                  : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1 justify-self-end sm:gap-2">
          <ThemeSwitcher />
          <Link
            href={loginHref}
            className={cn(buttonClasses('primary', 'md'), 'max-sm:hidden')}
          >
            تسجيل الدخول
          </Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="grid h-10 w-10 place-items-center rounded-md text-fg-muted hover:bg-surface-muted md:hidden"
            aria-label={open ? 'إغلاق القائمة' : 'فتح القائمة'}
            aria-expanded={open}
          >
            {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
          </button>
        </div>
      </div>

      {open && (
        <nav
          className="grid gap-1 border-t border-border px-4 pb-4 pt-2 md:hidden"
          aria-label="التنقل في الصفحة"
        >
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="rounded-md px-3 py-3 text-base font-medium text-fg hover:bg-surface-muted"
            >
              {l.label}
            </Link>
          ))}
          <Link
            href={loginHref}
            onClick={() => setOpen(false)}
            className={cn(buttonClasses('primary', 'lg'), 'mt-2')}
          >
            تسجيل الدخول
          </Link>
        </nav>
      )}
    </header>
  );
}
