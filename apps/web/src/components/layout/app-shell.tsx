'use client';

/**
 * R7-1 — Unified AppShell (all experiences: admin, staff, student, parent, platform).
 *
 * - Sidebar on the inline-start edge (right in RTL): brand, tenant, grouped navigation from the
 *   navigation registry, collapsible to an icon rail (persisted), active indicator that slides.
 * - Top bar: quick navigation search (Ctrl/⌘+K), theme switcher, notifications slot, user menu.
 * - Mobile: compact top bar + bottom navigation (registry `primary` items) + "More" sheet.
 * - Page entry animation on route change (GSAP, reduced-motion aware).
 * - No hardcoded identity fallbacks: names come from the auth session only.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Building2, ChevronsLeft, Clock, LogOut, MoreHorizontal, Search, UserRound, X } from 'lucide-react';
import { homePathFor, useAuth } from '../../context/auth-context';
import { PageGuard } from '../guards/page-guard';
import type { SessionAccess } from '../../lib/access';
import { publicApi } from '../../lib/public-api';
import { filterNavItems, NAV_GROUP_LABELS, type NavGroup, type NavItem } from '../../config/navigation-registry';
import { navIcon } from '../../config/nav-icons';
import { BRAND } from '../../config/brand';
import { SupportSessionBanner } from './support-session-banner';
import { AnnouncementHost } from '../announcements/announcement-host';
import { SignUpPopup } from '../../features/notifications/sign-up-popup';
import { MobileSheet } from './mobile-sheet';
import { WelcomeBanner } from './welcome-banner';
import { ThemeSwitcher } from './theme-switcher';
import { CommandPalette } from './command-palette';
import { NotificationBell } from './notification-bell';
import { Avatar, avatarKindFor, type AvatarKind } from '../ui/avatar';
import { BrandMark } from '../brand/brand-mark';
import { cn } from '../../lib/cn';
import { readableBrandColor } from '../../lib/brand-color';
import { onPartialFailure } from '../../lib/partial-failure';
import { gsap, useGSAP, MOTION, prefersReducedMotion } from '../../lib/motion';
import type { Experience } from '../../types/auth';

const experienceLabels: Record<Experience, string> = {
  admin: 'مدير المؤسسة',
  staff: 'الكادر التعليمي',
  student: 'طالب',
  parent: 'ولي أمر',
};

const GROUP_ORDER: NavGroup[] = ['home', 'learning', 'teaching', 'finance', 'management', 'account', 'platform'];
const NO_MODULES: string[] = [];
const COLLAPSE_KEY = 'sahaba_sidebar_collapsed';

function isActivePath(pathname: string, href: string) {
  return pathname === href || (href !== '/' && pathname.startsWith(href + '/'));
}

function groupItems(items: NavItem[]) {
  return GROUP_ORDER.map((group) => ({ group, items: items.filter((i) => i.group === group) })).filter((g) => g.items.length);
}

export interface AppShellProps {
  children: React.ReactNode;
  experienceOverride?: Experience;
  area?: 'tenant' | 'platform';
  /** Platform staff are not tenant users: their identity comes from the platform session. */
  identity?: { name: string; onLogout: () => void; permissions: Record<string, string>; access?: SessionAccess };
}

/* -------------------------------------------------------------------------
 * Saudi Live Clock Component (توقيت مكة المكرمة / السعودية)
 * ----------------------------------------------------------------------- */
function SaudiLiveClock({ compact }: { compact?: boolean }) {
  const [mounted, setMounted] = useState(false);
  const [timeStr, setTimeStr] = useState<string>('');
  const [dateStr, setDateStr] = useState<string>('');

  useEffect(() => {
    setMounted(true);
    const update = () => {
      const now = new Date();
      try {
        const timeFmt = new Intl.DateTimeFormat('ar-EG', {
          timeZone: 'Asia/Riyadh',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        });
        const dateFmt = new Intl.DateTimeFormat('ar-EG', {
          timeZone: 'Asia/Riyadh',
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
        setTimeStr(timeFmt.format(now));
        setDateStr(dateFmt.format(now));
      } catch {
        setTimeStr(now.toLocaleTimeString());
        setDateStr(now.toLocaleDateString());
      }
    };

    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  if (!mounted || !timeStr) {
    return (
      <div className={cn('flex items-center gap-2', compact ? 'justify-center py-2' : 'px-2 py-1')}>
        <Clock size={15} className="text-fg-subtle shrink-0 animate-pulse" aria-hidden />
        {!compact && <span className="h-3 w-20 bg-surface-muted animate-pulse rounded-xs" />}
      </div>
    );
  }

  if (compact) {
    return (
      <div
        className="flex flex-col items-center justify-center py-1 text-center"
        title={`توقيت السعودية:\n${dateStr}\n${timeStr}`}
      >
        <Clock size={16} className="text-primary mb-1 shrink-0" strokeWidth={1.75} aria-hidden />
        <span className="text-[10px] font-bold text-fg leading-tight font-mono tabular-nums">{timeStr}</span>
      </div>
    );
  }

  return (
    <div className="rounded-md border border-border-subtle bg-surface-raised/70 p-2 text-start shadow-xs">
      <div className="flex items-center justify-between gap-1 mb-1 text-[11px] font-semibold text-fg-subtle">
        <span className="flex items-center gap-1.5">
          <Clock size={13} className="text-primary shrink-0" strokeWidth={2} aria-hidden />
          <span>توقيت السعودية</span>
        </span>
        <span className="text-[10px] font-bold text-primary-hover px-1.5 py-0.5 rounded-xs bg-primary-subtle/50">مكة</span>
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-bold text-fg tracking-tight">{dateStr}</span>
        <span className="text-xs font-extrabold text-primary font-mono tabular-nums">{timeStr}</span>
      </div>
    </div>
  );
}

const WELCOME_PATHS = ['/student/dashboard', '/teacher/dashboard', '/parent/dashboard', '/admin'];

export const AppShell: React.FC<AppShellProps> = ({ children, experienceOverride, area = 'tenant', identity }) => {
  const { session, experience: authExp, permissions, tenant, logout } = useAuth();
  const studyMode = session?.profiles?.student?.study_mode;
  const [identityOpen, setIdentityOpen] = useState(false);
  useEffect(() => {
    // ADR-003: the switcher only exists while the platform has opened the global identity.
    publicApi.getConfig().then((c) => setIdentityOpen(c.identity_enabled === true)).catch(() => setIdentityOpen(false));
  }, []);
  const pathname = usePathname();
  const router = useRouter();

  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const activeExperience: Experience = experienceOverride || authExp || 'student';
  // OD-37: academy announcements reach students and parents (support sessions do not trigger receipts).
  const receivesAnnouncements = area === 'tenant' && (authExp === 'student' || authExp === 'parent') && activeExperience === authExp && !session?.support_session;
  // The wide "somebody signed up" pop-up, for whoever manages students in this workspace.
  const receivesSignUps = area === 'tenant' && (authExp === 'admin' || authExp === 'staff') && 'students.create' in permissions && !session?.support_session;
  const navItems = useMemo(
    () => filterNavItems({
      experience: activeExperience,
      area,
      modules: tenant?.modules ?? NO_MODULES,
      permissions: identity?.permissions ?? permissions,
      access: identity ? identity.access : session?.access,
      studyMode,
      learnerProfile: tenant?.profile?.learner_profile,
    }),
    [activeExperience, area, tenant?.modules, permissions, identity?.permissions, identity?.access, identity, session?.access, studyMode, tenant?.profile?.learner_profile],
  );
  const groups = useMemo(() => groupItems(navItems), [navItems]);
  const mobilePrimary = useMemo(() => navItems.filter((i) => i.primary).slice(0, 4), [navItems]);

  const user = session?.user;
  const displayName = identity?.name ?? (user?.name || user?.email || '');
  const handleLogout = identity?.onLogout ?? logout;
  // Greeting on the signed-in home pages only; never inside a support session.
  const showWelcome = area === 'tenant' && WELCOME_PATHS.includes(pathname ?? '') && !session?.support_session;
  const roleLabel = area === 'platform' ? 'مشرف المنصة' : experienceLabels[activeExperience];
  const contextName = area === 'platform' ? `منصة ${BRAND.nameAr}` : tenant?.name;

  // Persisted sidebar collapse
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1');
    } catch {
      setCollapsed(false);
    }
  }, []);
  const toggleCollapsed = () => {
    setCollapsed((v) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, v ? '0' : '1');
      } catch {
        // ignore storage failures
      }
      return !v;
    });
  };

  // Tenant brand color (the academy's own color) applies inside its workspace only.
  useEffect(() => {
    const root = document.documentElement;
    const color = area === 'tenant' ? readableBrandColor(tenant?.branding?.primary_color) : null;
    if (color) root.style.setProperty('--brand-primary', color);
    else root.style.removeProperty('--brand-primary');
  }, [tenant?.branding?.primary_color, area]);

  // Ctrl/⌘+K opens quick navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => setMoreOpen(false), [pathname]);
  const closeMore = useCallback(() => setMoreOpen(false), []);

  // Rule §4: tell the user when part of the page failed to load instead of showing it as empty.
  const [partialFailure, setPartialFailure] = useState(false);
  useEffect(() => onPartialFailure(() => setPartialFailure(true)), []);
  useEffect(() => setPartialFailure(false), [pathname]);

  // Page entry: header first, then content blocks in sequence.
  const mainRef = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      const wrapper = mainRef.current?.firstElementChild;
      if (!wrapper) return;
      // Pages usually render one root element; animate its sections rather than the root.
      const root = wrapper.children.length === 1 ? (wrapper.firstElementChild ?? wrapper) : wrapper;
      const blocks = Array.from(root.children).slice(0, MOTION.staggerCap);
      if (!blocks.length) return;
      const reduced = prefersReducedMotion();
      gsap.from(blocks, {
        autoAlpha: 0,
        y: reduced ? 0 : 10,
        duration: reduced ? MOTION.duration.fast : MOTION.duration.slow,
        stagger: reduced ? 0 : 0.06,
        clearProps: 'transform,opacity,visibility',
      });
    },
    { scope: mainRef, dependencies: [pathname] },
  );

  // Sliding active indicator in the sidebar.
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const placeIndicator = useCallback((animate: boolean) => {
    const nav = navRef.current;
    const indicator = indicatorRef.current;
    if (!nav || !indicator) return;
    const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
    if (!active) {
      gsap.set(indicator, { autoAlpha: 0 });
      return;
    }
    const vars = { y: active.offsetTop + 8, height: active.offsetHeight - 16, autoAlpha: 1 };
    if (animate && !prefersReducedMotion()) gsap.to(indicator, { ...vars, duration: MOTION.duration.base, ease: MOTION.ease.out });
    else gsap.set(indicator, vars);
  }, []);
  const indicatorPlaced = useRef(false);
  useEffect(() => {
    placeIndicator(indicatorPlaced.current);
    indicatorPlaced.current = true;
  }, [pathname, collapsed, navItems, placeIndicator]);

  const renderNavLink = (item: NavItem, opts: { compact?: boolean; onClick?: () => void } = {}) => {
    const Icon = navIcon(item.iconName);
    const active = isActivePath(pathname, item.href);
    return (
      <Link
        key={item.id}
        href={item.href}
        onClick={opts.onClick}
        aria-current={active ? 'page' : undefined}
        title={opts.compact ? item.label : undefined}
        className={cn(
          'group relative flex items-center gap-3 rounded-md text-sm font-medium transition-colors duration-150',
          opts.compact ? 'h-11 justify-center' : 'h-10 px-3',
          active ? 'bg-primary-subtle text-primary-subtle-fg font-semibold' : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
        )}
      >
        <Icon size={18} strokeWidth={active ? 2 : 1.75} className="shrink-0" aria-hidden />
        {!opts.compact && <span className="truncate">{item.label}</span>}
      </Link>
    );
  };

  // The shell is its own scroll container: Chrome always draws the page (viewport) scrollbar on
  // the right, next to the RTL sidebar, and its appearance pushed the sidebar. An element scroller
  // follows dir="rtl", so the scrollbar sits on the left; a stable gutter keeps the layout still.
  // Mouse devices only: on touch devices (iOS Safari) glass cards inside an element scroller
  // stopped painting while scrolling, and phones have no fixed scrollbar anyway.
  return (
    <div data-app-scroll className="relative isolate flex min-h-dvh flex-col text-fg [@media(hover:hover)_and_(pointer:fine)]:h-dvh [@media(hover:hover)_and_(pointer:fine)]:overflow-y-auto [@media(hover:hover)_and_(pointer:fine)]:[scrollbar-gutter:stable]">
      <div className="ambient" aria-hidden><i /><i /><i /></div>
      <SupportSessionBanner />

      <div className="flex flex-1">
        {/* Desktop sidebar */}
        <aside
          className={cn(
            'rail-surface sticky top-3 z-30 m-3 me-0 hidden h-[calc(100vh-1.5rem)] shrink-0 flex-col self-start overflow-hidden rounded-xl border border-[var(--glass-border)] shadow-[var(--glass-shadow)] transition-[width] duration-300 ease-out md:flex',
            collapsed ? 'w-[var(--shell-sidebar-collapsed)]' : 'w-[var(--shell-sidebar)]',
          )}
          aria-label="القائمة الجانبية"
        >
          <div className="sadu w-full shrink-0" aria-hidden />

          {/* Brand & Top-Right Collapse Toggle */}
          <div className="shrink-0 border-b border-border">
            {/* Top row: Collapse Toggle on the Right (فوق على اليمين) */}
            <div className={cn('flex items-center px-3 pt-2.5 pb-1', collapsed ? 'justify-center' : 'justify-start')}>
              <button
                type="button"
                onClick={toggleCollapsed}
                className={cn(
                  'flex items-center gap-1.5 rounded-md text-xs font-semibold text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg',
                  collapsed ? 'p-1.5' : 'px-2.5 py-1 bg-surface-raised/70 hover:bg-surface-raised border border-border-subtle shadow-2xs'
                )}
                aria-label={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
                aria-expanded={!collapsed}
                title={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
              >
                <ChevronsLeft
                  size={15}
                  strokeWidth={2}
                  className={cn('icon-dir shrink-0 transition-transform duration-300', !collapsed && 'rotate-180')}
                  aria-hidden
                />
                {!collapsed && <span>طي القائمة</span>}
              </button>
            </div>

            {/* Brand row */}
            <div className={cn('flex h-[56px] shrink-0 items-center', collapsed ? 'justify-center px-2 pb-2' : 'px-4 pb-2')}>
              {/* Expanded, the visible «سحابة SAHABA» names the link (axe label-content-name-mismatch); collapsed, only the mark shows. */}
              <Link href="/" className="flex min-w-0 items-center gap-2.5" aria-label={collapsed ? BRAND.nameAr : undefined}>
                <BrandMark size={collapsed ? 36 : 42} decorative />
                {!collapsed && (
                  <span className="leading-none">
                    <span className="block font-display text-[1.25rem] text-fg">{BRAND.nameAr}</span>
                    <span className="ltr-isolate mt-1 block text-[0.625rem] font-semibold uppercase tracking-[0.22em] text-fg-subtle">
                      {BRAND.nameEn}
                    </span>
                  </span>
                )}
              </Link>
            </div>
          </div>

          {/* Tenant context */}
          {!collapsed && (
            <div className="shrink-0 px-3 pt-3">
              <div className="flex items-center gap-2.5 rounded-md border border-border bg-surface-raised px-3 py-2.5">
                {tenant?.branding?.logo_url && area === 'tenant' ? (
                  <img src={tenant.branding.logo_url} alt="" className="h-8 w-8 shrink-0 rounded-sm border border-border bg-white object-contain p-0.5" />
                ) : (
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-sm bg-primary-subtle text-sm font-bold text-primary-subtle-fg" aria-hidden>
                    {(contextName ?? BRAND.nameAr).slice(0, 1)}
                  </span>
                )}
                <span className="min-w-0 leading-tight">
                  {contextName ? (
                    <span className="block truncate text-sm font-semibold text-fg">{contextName}</span>
                  ) : (
                    <span className="block h-3 w-24 animate-pulse rounded-sm bg-surface-muted" aria-hidden />
                  )}
                  <span className="block truncate text-xs text-fg-muted">{roleLabel}</span>
                </span>
              </div>
            </div>
          )}

          {/* Navigation */}
          <nav ref={navRef} className="relative flex-1 overflow-y-auto px-3 py-4 [scrollbar-width:thin]" aria-label="التنقل الرئيسي">
            <span
              ref={indicatorRef}
              aria-hidden
              className="pointer-events-none absolute start-1 top-0 w-[3px] rounded-full bg-primary opacity-0"
            />
            {groups.map(({ group, items }) => (
              <div key={group} className="mb-4 last:mb-0">
                {!collapsed && items.length > 0 && group !== 'home' && (
                  <p className="mb-1.5 px-3 text-[0.6875rem] font-bold uppercase tracking-wide text-fg-subtle">{NAV_GROUP_LABELS[group]}</p>
                )}
                {collapsed && group !== 'home' && <div className="mx-3 mb-2 border-t border-border-subtle" aria-hidden />}
                <div className="space-y-0.5">{items.map((item) => renderNavLink(item, { compact: collapsed }))}</div>
              </div>
            ))}
          </nav>

          {/* Saudi Date & Time Footer (بدلاً من زر طي القائمة تحت) */}
          <div className="shrink-0 border-t border-border p-3">
            <SaudiLiveClock compact={collapsed} />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top bar */}
          <header className="chrome-surface sticky top-3 z-40 mx-3 mt-3 flex h-[64px] items-center gap-3 rounded-full border border-[var(--glass-border)] px-3 shadow-[var(--glass-shadow)] sm:px-4">
            {/* Mobile: the menu opens only from "المزيد" in the bottom bar. */}
            <Link href="/" className="flex items-center gap-2 md:hidden">
              <BrandMark size={40} decorative />
              <span className="font-display text-lg text-fg">{BRAND.nameAr}</span>
            </Link>

            {/* Quick navigation */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden h-10 w-full max-w-md items-center gap-2.5 rounded-full border border-border bg-surface-raised px-4 text-sm text-fg-subtle transition-colors hover:border-primary/40 md:flex"
            >
              <Search size={16} strokeWidth={1.75} aria-hidden />
              <span className="flex-1 text-start">روح لأي صفحة بسرعة…</span>
              <kbd className="ltr-isolate rounded-xs border border-border bg-surface px-1.5 font-sans text-xs text-fg-subtle">Ctrl K</kbd>
            </button>

            <div className="ms-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="grid h-10 w-10 place-items-center rounded-full text-fg-muted hover:bg-surface-muted hover:text-fg md:hidden"
                aria-label="بحث"
              >
                <Search size={18} strokeWidth={1.75} aria-hidden />
              </button>
              <ThemeSwitcher />
              {area === 'tenant' && <NotificationBell />}
              <UserMenu
                name={displayName}
                avatarSeed={user?.id ?? null}
                avatarKind={area === 'platform' ? 'formal' : avatarKindFor(activeExperience)}
                role={roleLabel}
                profileHref={activeExperience === 'student' && area === 'tenant' ? '/student/profile' : undefined}
                switchHref={area === 'tenant' && identityOpen ? '/workspaces' : undefined}
                onLogout={handleLogout}
              />
            </div>
          </header>

          <main ref={mainRef} className="flex-1 px-4 pb-24 pt-6 sm:px-6 md:pb-10 lg:px-8 lg:pt-8">
            <div className="mx-auto w-full max-w-[var(--content-max)] space-y-6">
              {partialFailure && (
                <div role="alert" className="flex items-center justify-between gap-3 rounded-md border border-warning/30 bg-warning-subtle px-4 py-3 text-sm text-warning-subtle-fg">
                  <span>ما قدرنا نحمّل جزء من بيانات الصفحة، فممكن بعض الأقسام تطلع فاضية.</span>
                  <button type="button" onClick={() => window.location.reload()} className="shrink-0 font-semibold underline">
                    جرّب مرة ثانية
                  </button>
                </div>
              )}
              {showWelcome && user && (
                <WelcomeBanner
                  userId={String(user.id)}
                  name={user.name || ''}
                  audience={activeExperience === 'staff' ? 'teacher' : activeExperience}
                />
              )}
              {receivesAnnouncements && <AnnouncementHost placement="banners" />}
              <PageGuard modules={tenant?.modules ?? NO_MODULES} permissions={identity?.permissions ?? permissions} access={identity ? identity.access : session?.access} homeHref={area === 'platform' ? '/platform/dashboard' : homePathFor(activeExperience)}>
                {children}
              </PageGuard>
            </div>
          </main>
          {receivesAnnouncements && <AnnouncementHost placement="modal" />}
          {receivesSignUps && <SignUpPopup />}
        </div>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        className="chrome-surface fixed inset-x-3 bottom-3 z-40 flex items-stretch overflow-hidden rounded-full border border-[var(--glass-border)] shadow-[var(--glass-shadow)] mb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="التنقل السفلي"
      >
        {mobilePrimary.map((item) => {
          const Icon = navIcon(item.iconName);
          const active = isActivePath(pathname, item.href);
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex min-h-[60px] flex-1 flex-col items-center justify-center gap-1 text-xs font-medium',
                active ? 'text-primary' : 'text-fg-muted',
              )}
            >
              {active && <span className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-primary" aria-hidden />}
              <Icon size={20} strokeWidth={active ? 2 : 1.75} aria-hidden />
              <span className="max-w-[72px] truncate">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="flex min-h-[60px] flex-1 flex-col items-center justify-center gap-1 text-xs font-medium text-fg-muted"
        >
          <MoreHorizontal size={20} strokeWidth={1.75} aria-hidden />
          <span>المزيد</span>
        </button>
      </nav>

      {/* Mobile "more" sheet: always mounted so it opens without lag (components/layout/mobile-sheet.tsx). */}
      <MobileSheet
        open={moreOpen}
        onClose={closeMore}
        title={contextName ?? BRAND.nameAr}
        footer={
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              handleLogout();
            }}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-danger/30 text-sm font-semibold text-danger hover:bg-danger-subtle"
          >
            <LogOut size={16} aria-hidden />
            تسجيل الخروج
          </button>
        }
      >
        {groups.map(({ group, items }) => (
          <div key={group} className="mb-4">
            <p className="mb-1.5 px-3 text-xs font-semibold text-fg-subtle">{NAV_GROUP_LABELS[group] ?? group}</p>
            <div className="space-y-0.5">{items.map((item) => renderNavLink(item, { onClick: closeMore }))}</div>
          </div>
        ))}
      </MobileSheet>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        items={navItems}
        onSelect={(href) => {
          setPaletteOpen(false);
          router.push(href);
        }}
      />
    </div>
  );
};

/* ------------------------------------------------------------------------- */

function UserMenu({
  name,
  role,
  profileHref,
  switchHref,
  onLogout,
  avatarSeed,
  avatarKind,
}: {
  name: string;
  role: string;
  avatarSeed: string | null;
  avatarKind: AvatarKind;
  profileHref?: string;
  /** ADR-003: link to the workspace switcher, present only while the feature is open. */
  switchHref?: string;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative ms-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2.5 rounded-md p-1 ps-1 transition-colors hover:bg-surface-muted sm:pe-3"
      >
        <Avatar name={name} seed={avatarSeed} kind={avatarKind} size="sm" />
        <span className="hidden text-start leading-tight sm:block">
          <span className="block max-w-[160px] truncate text-sm font-semibold text-fg">{name}</span>
          <span className="block text-xs text-fg-muted">{role}</span>
        </span>
      </button>
      {open && (
        <div role="menu" className="absolute end-0 top-full z-50 mt-2 w-60 glass-menu rounded-md p-1">
          <div className="border-b border-border-subtle px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-fg">{name}</p>
            <p className="text-xs text-fg-muted">{role}</p>
          </div>
          {profileHref && (
            <Link
              href={profileHref}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="mt-1 flex items-center gap-2.5 rounded-sm px-3 py-2 text-sm text-fg hover:bg-surface-muted"
            >
              <UserRound size={16} strokeWidth={1.75} aria-hidden />
              ملفي وجهازي
            </Link>
          )}
          {switchHref && (
            <Link
              href={switchHref}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="mt-1 flex items-center gap-2.5 rounded-sm px-3 py-2 text-sm text-fg hover:bg-surface-muted"
            >
              <Building2 size={16} strokeWidth={1.75} aria-hidden />
              تبديل المؤسسة
            </Link>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className="mt-1 flex w-full items-center gap-2.5 rounded-sm px-3 py-2 text-sm text-danger hover:bg-danger-subtle"
          >
            <LogOut size={16} strokeWidth={1.75} aria-hidden />
            تسجيل الخروج
          </button>
        </div>
      )}
    </div>
  );
}
