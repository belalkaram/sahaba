'use client';

import React, { useRef, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  ChartColumn,
  Circle,
  ClipboardCheck,
  FileText,
  HeartHandshake,
  PlayCircle,
  QrCode,
  ReceiptText,
  ScanLine,
  Users,
  Video,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { ROLE_FEATURES, type RoleKey } from './content';
import { SectionHeading } from './story-sections';
import { Tabs } from '../../components/ui/tabs';
import { useLazyMotion } from '../../lib/motion/lazy';

/** Icons referenced by name in content.ts (explicit map keeps the bundle small). */
const FEATURE_ICONS: Record<string, LucideIcon> = {
  Award,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  ChartColumn,
  ClipboardCheck,
  FileText,
  HeartHandshake,
  PlayCircle,
  QrCode,
  ReceiptText,
  ScanLine,
  Users,
  Video,
  Wallet,
};

/**
 * One experience per role: its features, and the screens that role actually gets. A client island
 * (the selected role is state); GSAP for the pane entrance is loaded on demand (PERF-05).
 */
export function RoleFeatures() {
  const [role, setRole] = useState<RoleKey>('student');
  const data = ROLE_FEATURES[role];
  const paneRef = useRef<HTMLDivElement>(null);

  useLazyMotion(
    ({ gsap, prefersReducedMotion }) => {
      if (prefersReducedMotion()) return;
      gsap.from(paneRef.current?.querySelectorAll('[data-role-item]') ?? [], {
        autoAlpha: 0,
        y: 14,
        duration: 0.45,
        stagger: 0.05,
        ease: 'power3.out',
        clearProps: 'transform,opacity,visibility',
      });
    },
    { dependencies: [role], scope: paneRef },
  );

  return (
    <section id="features" className="scroll-mt-24 py-20 lg:py-28" data-reveal-group>
      <div className="mx-auto max-w-[var(--content-max)] px-4 sm:px-6">
        <SectionHeading
          eyebrow="كل واحد وتجربته"
          title="منصة وحدة، وأربع تجارب مفصّلة على المقاس"
          description="كل مستخدم يشوف اللي يحتاجه وبس — لا زحمة ولا تعقيد."
        />
        <div className="mb-10 flex justify-center" data-reveal>
          <Tabs
            tabs={(Object.keys(ROLE_FEATURES) as RoleKey[]).map((k) => ({ id: k, label: ROLE_FEATURES[k].label }))}
            activeTab={role}
            onChange={(id) => setRole(id as RoleKey)}
          />
        </div>

        <div ref={paneRef} className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
          <div>
            <h3 className="mb-6 text-xl font-bold text-fg" data-role-item>
              {data.title}
            </h3>
            <div className="grid grid-cols-2 gap-2.5 sm:gap-5">
              {data.items.map((item) => {
                const Icon = FEATURE_ICONS[item.icon] ?? Circle;
                return (
                  <article
                    key={item.title}
                    data-role-item
                    className="group glass min-w-0 rounded-xl p-3 transition-transform duration-200 hover:-translate-y-1 sm:p-6"
                  >
                    {/* Mobile: icon and title side by side, description below. Larger screens: stacked. */}
                    <div className="mb-2 flex items-center gap-2 sm:mb-0 sm:block">
                      <span className="arch grid h-9 w-8 shrink-0 place-items-center bg-primary-subtle text-primary transition-colors group-hover:bg-primary group-hover:text-primary-fg sm:mb-5 sm:h-14 sm:w-12">
                        <Icon size={22} strokeWidth={1.75} className="h-4 w-4 sm:h-[22px] sm:w-[22px]" aria-hidden />
                      </span>
                      <h4 className="min-w-0 text-sm font-bold text-fg max-sm:leading-snug sm:mb-2 sm:text-base">{item.title}</h4>
                    </div>
                    <p className="text-xs leading-relaxed text-fg-muted sm:text-sm">{item.text}</p>
                  </article>
                );
              })}
            </div>
          </div>

          {/* The actual menu this role sees after signing in. */}
          <aside data-role-item className="rounded-xl border border-border bg-surface-muted/50 p-3 sm:p-5">
            <p className="mb-4 text-sm font-bold text-fg">{data.screensTitle}</p>
            {/* Phones: three boxes per row, a short last row stays centred. */}
            <ul className="flex flex-wrap justify-center gap-2 sm:block sm:space-y-1.5">
              {data.screens.map((screen) => (
                <li key={screen} className="flex w-[calc((100%-1rem)/3)] items-center justify-center gap-2 rounded-md bg-surface px-1.5 py-2.5 text-center text-xs text-fg-muted shadow-xs sm:w-auto sm:justify-start sm:px-3 sm:py-2 sm:text-start sm:text-sm">
                  <span className="hidden h-1.5 w-1.5 shrink-0 rounded-full bg-primary/60 sm:block" aria-hidden />
                  {screen}
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    </section>
  );
}
