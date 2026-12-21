'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, GraduationCap, Info, LayoutGrid, Menu, MessageCircle, Tag, X } from 'lucide-react';
import { BrandLockup } from '../brand/brand-mark';
import { ThemeSwitcher } from './theme-switcher';
import { buttonClasses } from '../ui/button';
import { BRAND } from '../../config/brand';
import { cn } from '../../lib/cn';
import { IconChevronNext } from '../icons/directional';

const NAV = [
  { href: '/academies', label: 'الأكاديميات', icon: Building2 },
  { href: '/teachers', label: 'المعلمون', icon: GraduationCap },
  { href: '/#features', label: 'المزايا', icon: LayoutGrid },
  { href: '/pricing', label: 'الأسعار', icon: Tag },
  { href: '/about', label: 'عن سحابة', icon: Info },
  { href: '/contact', label: 'كلّمنا', icon: MessageCircle },
];

/** Shared header for public pages (landing, pricing, about, contact, legal, register). */
export function PublicHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const headerRef = useRef<HTMLElement>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const openRef = useRef(false);
  openRef.current = open;

  // Scroll work writes to the DOM directly: a header that re-rendered on every scroll event was
  // the main cost of this page.
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    let lastY = window.scrollY;
    let travel = 0; // distance scrolled in the current direction (hysteresis: no flicker on tiny moves)
    let hidden = false;
    let frame = 0;

    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${max > 0 ? Math.min(y / max, 1) : 0})`;
      }
      // Give the page back its full height while reading down; bring the header back on the way up.
      const delta = y - lastY;
      travel = Math.sign(delta) === Math.sign(travel) ? travel + delta : delta;
      let next = hidden;
      if (openRef.current || y < 120) next = false;
      else if (travel > 24) next = true;
      else if (travel < -16) next = false;
      if (next !== hidden) {
        hidden = next;
        header.style.transform = hidden ? 'translateY(calc(-100% - 16px))' : 'translateY(0)';
      }
      lastY = y;
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // Opening the menu must never leave the header off-screen; Escape or a tap outside closes it.
  useEffect(() => {
    if (!open) return;
    if (headerRef.current) headerRef.current.style.transform = 'translateY(0)';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onDown = (e: PointerEvent) => !headerRef.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  return (
    <header
      ref={headerRef}
      className={cn(
        'sticky top-3 z-40 mx-3 sm:mx-6',
        'transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none',
      )}
    >
      {/* Floating glass pill (Emerald Glass): same glass, border and shadow as the app sidebar. */}
      <div
        className={cn(
          'chrome-surface relative mx-auto max-w-[var(--content-max)] overflow-hidden border border-[var(--glass-border)] shadow-[var(--glass-shadow)] transition-[border-radius] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]',
          open ? 'rounded-[28px]' : 'rounded-[32px]',
        )}
      >
      <span ref={progressRef} aria-hidden className="absolute inset-x-6 bottom-0 h-0.5 origin-right scale-x-0 rounded-full bg-primary" />
      {/* 3 equal tracks: brand | centered links | actions — links stay optically centered at any width */}
      <div className="grid h-[64px] grid-cols-[1fr_auto] items-center gap-4 ps-5 pe-3 sm:ps-6 lg:h-[72px] xl:grid-cols-[1fr_auto_1fr]">
        {/* Mobile: menu button on the right (inline start in RTL), before the brand. */}
        <div className="flex items-center gap-1 justify-self-start">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="grid h-10 w-10 place-items-center rounded-full text-fg-muted hover:bg-surface-muted xl:hidden"
              aria-label={open ? 'إغلاق القائمة' : 'فتح القائمة'}
              aria-expanded={open}
              aria-controls="public-mobile-menu"
            >
              <span className="relative grid h-5 w-5 place-items-center">
                <Menu size={20} aria-hidden className={cn('absolute transition-[opacity,transform] duration-300', open ? 'rotate-90 scale-50 opacity-0' : 'opacity-100')} />
                <X size={20} aria-hidden className={cn('absolute transition-[opacity,transform] duration-300', open ? 'opacity-100' : '-rotate-90 scale-50 opacity-0')} />
              </span>
            </button>
          <Link href="/">
            <BrandLockup size={46} />
          </Link>
        </div>

        <nav className="hidden items-center justify-center gap-0.5 xl:flex" aria-label="روابط الموقع">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="relative whitespace-nowrap rounded-full px-3.5 py-2 text-[0.9375rem] font-medium text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center justify-self-end gap-2">
          <ThemeSwitcher />
          <span className="hidden items-center gap-2 sm:flex">
            <Link href="/login" className={buttonClasses('ghost', 'md', 'rounded-full!')}>
              تسجيل الدخول
            </Link>
            <Link href="/register-school" className={buttonClasses('primary', 'md', 'rounded-full!')}>
              سجّل أكاديميتك
            </Link>
          </span>
        </div>
      </div>
      {/* Mobile menu: always mounted, height animates via grid rows (0fr -> 1fr), links fade in one after another. */}
      <div
        id="public-mobile-menu"
        inert={!open}
        className={cn(
          'grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none xl:hidden',
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
        )}
      >
        <div className="overflow-hidden">
          {/* Scrolls on its own when the screen is shorter than the menu (e.g. a phone on its side). */}
          <div className="max-h-[calc(100dvh-6.5rem)] overflow-y-auto overscroll-contain border-t border-border-subtle px-3 pb-4 pt-2 sm:px-4">
            <nav className="grid divide-y divide-border-subtle" aria-label="روابط الموقع">
              {NAV.map((item, i) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <div
                    key={item.href}
                    style={{ transitionDelay: open ? `${80 + i * 35}ms` : '0ms' }}
                    className={cn(
                      'py-1 transition-[opacity,transform] duration-300 motion-reduce:transition-none',
                      open ? 'translate-y-0 opacity-100' : '-translate-y-1.5 opacity-0',
                    )}
                  >
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'group flex min-h-12 items-center gap-3 rounded-xl px-2.5 py-1.5 text-base font-semibold transition-colors',
                        active ? 'bg-primary-subtle text-primary-subtle-fg' : 'text-fg hover:bg-surface-muted active:bg-primary-subtle',
                      )}
                    >
                      <span
                        className={cn(
                          'grid h-9 w-9 shrink-0 place-items-center rounded-lg',
                          active ? 'bg-primary text-primary-fg' : 'bg-primary-subtle text-primary',
                        )}
                      >
                        <Icon size={18} strokeWidth={1.75} aria-hidden />
                      </span>
                      <span className="flex-1">{item.label}</span>
                      <IconChevronNext
                        size={18}
                        className={cn('shrink-0 transition-transform group-hover:-translate-x-0.5', active ? 'text-primary' : 'text-fg-subtle')}
                      />
                    </Link>
                  </div>
                );
              })}
            </nav>
            <div
              style={{ transitionDelay: open ? `${80 + NAV.length * 35}ms` : '0ms' }}
              className={cn('mt-3 grid grid-cols-2 gap-2 transition-opacity duration-300', open ? 'opacity-100' : 'opacity-0')}
            >
              <Link href="/login" onClick={() => setOpen(false)} className={buttonClasses('secondary', 'lg')}>
                تسجيل الدخول
              </Link>
              <Link href="/register-school" onClick={() => setOpen(false)} className={buttonClasses('primary', 'lg')}>
                سجّل أكاديميتك
              </Link>
            </div>
          </div>
        </div>
      </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="sadu w-full opacity-70" aria-hidden />
      <div className="mx-auto grid max-w-[var(--content-max)] grid-cols-2 gap-x-6 gap-y-10 px-4 py-12 text-center sm:px-6 md:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div className="col-span-2 space-y-3 md:col-span-1">
          <BrandLockup size={40} />
          <p className="mx-auto max-w-sm text-sm leading-relaxed text-fg-muted">{BRAND.descriptionAr}</p>
        </div>
        <FooterCol title="المنصة" links={[['المزايا', '/#features'], ['كيف تشتغل', '/#how'], ['الأسعار', '/pricing'], ['سجّل أكاديميتك', '/register-school']]} />
        <FooterCol title="استكشف" links={[['الأكاديميات', '/academies'], ['المعلمون', '/teachers'], ['الأسئلة الشائعة', '/#faq']]} />
        <FooterCol title="الشركة" links={[['عن سحابة', '/about'], ['كلّمنا', '/contact']]} />
        <FooterCol title="قانوني" links={[['سياسة الخصوصية', '/privacy'], ['الشروط والأحكام', '/terms']]} />
      </div>
      <div className="border-t border-border-subtle">
        <p className="mx-auto max-w-[var(--content-max)] px-4 py-5 text-center text-xs text-fg-subtle sm:px-6">
          © {new Date().getFullYear()} {BRAND.nameAr} <span className="ltr-isolate">({BRAND.nameEn})</span> — جميع الحقوق محفوظة.
        </p>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="mb-3 text-sm font-bold text-fg">{title}</p>
      <ul className="space-y-2">
        {links.map(([label, href]) => (
          <li key={href}>
            <Link href={href} className="text-sm text-fg-muted transition-colors hover:text-primary">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Shell for public content pages. */
export function PublicPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate flex min-h-screen flex-col">
      <div className="ambient" aria-hidden><i /><i /><i /></div>
      <PublicHeader />
      <main className="page-enter flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}
