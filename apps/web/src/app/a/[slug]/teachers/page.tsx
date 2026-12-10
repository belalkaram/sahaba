import React from 'react';
import { SectionTitle, TeacherList } from '../../../../features/public-academy/list-sections';
import { getAcademyProfile, getPublicTeachers } from '../../../../features/public-academy/server/queries';
import { tenantWording } from '../../../../lib/tenant-wording';

/** The academy's public teachers, loaded on the server (PERF-11). */
export default async function AcademyTeachersPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // The profile request is the layout's own (same URL and options), so it is deduplicated.
  const [profile, teachers] = await Promise.all([getAcademyProfile(slug), getPublicTeachers(slug)]);
  const isTeacher = profile.status === 'ready' && tenantWording(profile.data).isTeacher;

  return (
    <div className="mx-auto max-w-[var(--content-max)] px-4 py-12 sm:px-6">
      {isTeacher ? (
        <SectionTitle title="عن المعلم" subtitle="تعرّف على معلمك ومقرراته." />
      ) : (
        <SectionTitle title="المعلمين" subtitle="تعرّف على فريق التدريس ومقرراتهم." />
      )}
      <TeacherList state={teachers} slug={slug} />
    </div>
  );
}
