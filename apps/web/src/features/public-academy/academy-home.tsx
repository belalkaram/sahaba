'use client';

import React from 'react';
import Link from 'next/link';
import { useAcademy } from './academy-context';
import { CourseList, SectionTitle, TeacherList } from './list-sections';
import type { PublicResult } from './types';
import type { PublicCourse, PublicTeacher } from '../../lib/public-api';
import { buttonClasses } from '../../components/ui/button-styles';
import { IconNext } from '../../components/icons/directional';
import { TemplateHero } from '../tenant-landing/template-components';
import { AboutSection, ContactSection, FaqSection } from '../tenant-landing/sections/content-sections';
import { tenantWording } from '../../lib/tenant-wording';

/** Keeps the result's state and trims a ready list to the first `n` items. */
function firstOf<T>(state: PublicResult<T[]>, n: number): PublicResult<T[]> {
  return state.status === 'ready' ? { status: 'ready', data: state.data.slice(0, n) } : state;
}

/**
 * An academy's public home: who they are, what they offer, and how to join (Quality Gate §11).
 * Everything here is opt-in content; contact details appear only when the owner opts in.
 * The hero comes from the academy's template; the rest is re-styled by templates.css.
 *
 * PERF-11: courses and teachers arrive server-loaded as props, so the first HTML already holds
 * them. This stays a Client Component only because the landing settings (template, sections,
 * content) come from useAcademy(), which the editor's draft preview swaps in the browser.
 */
export function AcademyHome({ courses, teachers }: { courses: PublicResult<PublicCourse[]>; teachers: PublicResult<PublicTeacher[]> }) {
  const academy = useAcademy();
  const w = tenantWording(academy);

  const courseCount = courses.status === 'ready' ? courses.data.length : null;
  const teacherCount = teachers.status === 'ready' ? teachers.data.length : null;
  const freeCount = courses.status === 'ready' ? courses.data.filter((c) => c.is_free).length : null;

  // Owner's section toggles (TL-6). Without saved settings: stats, courses and teachers show.
  const sections = academy.landing?.sections ?? {};
  const show = {
    stats: sections.stats ?? true,
    courses: sections.courses ?? true,
    teachers: sections.teachers ?? true,
    about: sections.about ?? false,
    contact: sections.contact ?? false,
    faq: sections.faq ?? false,
  };
  const content = academy.landing?.content;
  // A visitor gains nothing from an empty teachers band; it shows once a teacher is public.
  const teachersEmpty = teachers.status === 'ready' && teachers.data.length === 0;
  const coursesEmpty = courses.status === 'ready' && courses.data.length === 0;

  // Each block is a full-width band so a template can alternate backgrounds (templates.css).
  const band = (key: string, node: React.ReactNode) => (
    <div key={key} className="tl-band">
      <div className="tl-content mx-auto max-w-[var(--content-max)] px-4 py-8 sm:px-6 sm:py-14">{node}</div>
    </div>
  );

  return (
    <>
      <TemplateHero
        templateId={academy.landing?.template}
        academy={academy}
        stats={{ courses: courseCount, teachers: teacherCount, free: freeCount }}
        showStats={show.stats}
      />

      {show.about && content?.about && band('about', <AboutSection name={academy.name} about={content.about} />)}

      {show.courses &&
        band(
          'courses',
          <section>
            <SectionTitle
              title={w.isCreator ? 'المحتوى' : 'المقررات'}
              subtitle={w.isCreator ? 'كل المحتوى اللي نشره المقدّم للزوار.' : w.isTeacher ? 'كل المقررات اللي نشرها المعلم للزوار.' : `المقررات اللي ${w.g('نشرتها', 'نشرها')} ${w.the} للزوار.`}
              action={
                coursesEmpty ? undefined : (
                  <Link href={`/a/${academy.slug}/courses`} className="shrink-0 text-sm font-semibold text-primary hover:underline">
                    شوف الكل
                  </Link>
                )
              }
            />
            <CourseList state={firstOf(courses, 6)} slug={academy.slug} />
          </section>,
        )}

      {show.teachers && !w.isTeacher && !w.isCreator && !teachersEmpty &&
        band(
          'teachers',
          <section>
            <SectionTitle
              title="المعلمين"
              subtitle={`معلمين ${w.the} اللي فعّلوا ملفهم العام.`}
              action={
                <Link href={`/a/${academy.slug}/teachers`} className="shrink-0 text-sm font-semibold text-primary hover:underline">
                  شوف الكل
                </Link>
              }
            />
            <TeacherList state={firstOf(teachers, 4)} slug={academy.slug} />
          </section>,
        )}

      {show.faq && (content?.faq?.length ?? 0) > 0 && band('faq', <FaqSection faq={content?.faq} />)}

      {show.contact && content?.contact && band('contact', <ContactSection contact={content.contact} />)}

      {band(
        'cta',
        <section className="tl-panel rounded-2xl border border-border bg-surface p-5 text-center shadow-sm sm:p-10">
          <h2 className="text-balance font-display text-xl leading-snug text-fg sm:text-2xl">{w.isTeacher ? `تبي تدرس مع ${academy.name}؟` : `تبي مقعد في ${academy.name}؟`}</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-fg-muted">
            {academy.accepts_registrations
              ? `أرسل طلب تسجيلك، و${w.the} ${w.g('بتتواصل', 'بيتواصل')} معك عشان تكمّلون الإجراءات.`
              : `${w.this} ما ${w.g('تستقبل', 'يستقبل')} طلبات تسجيل عن طريق المنصة حالياً. تواصل ${w.g('معها', 'معه')} مباشرة.`}
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
            {academy.accepts_registrations && (
              <Link href={`/register?academy=${encodeURIComponent(academy.slug)}`} className={buttonClasses('primary', 'lg', 'tl-btn w-full sm:w-auto')}>
                أرسل طلب التسجيل
                <IconNext size={18} />
              </Link>
            )}
            <Link href="/academies" className={buttonClasses('secondary', 'lg', 'tl-btn w-full whitespace-normal text-center sm:w-auto')}>
              شوف أكاديميات ومعلمين غيرهم
            </Link>
          </div>
        </section>,
      )}
    </>
  );
}
