'use client';

import React from 'react';
import Link from 'next/link';
import { useAcademy } from '../../../features/public-academy/academy-context';
import { usePublicData } from '../../../features/public-academy/use-public-data';
import { CourseList, SectionTitle, TeacherList } from '../../../features/public-academy/list-sections';
import { publicAcademyApi } from '../../../lib/public-api';
import { buttonClasses } from '../../../components/ui/button-styles';
import { IconNext } from '../../../components/icons/directional';
import { getTemplateEntry } from '../../../features/tenant-landing/registry';
import { AboutSection, ContactSection, FaqSection } from '../../../features/tenant-landing/sections/content-sections';
import { tenantWording } from '../../../lib/tenant-wording';

/**
 * An academy's public home: who they are, what they offer, and how to join (Quality Gate §11).
 * Everything here is opt-in content; contact details appear only when the owner opts in.
 * The hero comes from the academy's template; the rest is re-styled by templates.css.
 */
export default function AcademyHomePage() {
  const academy = useAcademy();
  const w = tenantWording(academy);
  const courses = usePublicData(() => publicAcademyApi.courses(academy.slug), [academy.slug]);
  const teachers = usePublicData(() => publicAcademyApi.teachers(academy.slug), [academy.slug]);

  const featuredCourses = courses.status === 'ready' ? { status: 'ready' as const, data: courses.data.slice(0, 6) } : courses;
  const featuredTeachers = teachers.status === 'ready' ? { status: 'ready' as const, data: teachers.data.slice(0, 4) } : teachers;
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

  const { Hero } = getTemplateEntry(academy.landing?.template ?? 'oasis');

  // Each block is a full-width band so a template can alternate backgrounds (templates.css).
  const band = (key: string, node: React.ReactNode) => (
    <div key={key} className="tl-band">
      <div className="tl-content mx-auto max-w-[var(--content-max)] px-4 py-8 sm:px-6 sm:py-14">{node}</div>
    </div>
  );

  return (
    <>
      <Hero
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
            <CourseList state={featuredCourses} slug={academy.slug} />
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
            <TeacherList state={featuredTeachers} slug={academy.slug} />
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
