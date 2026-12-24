import React from 'react';
import { SectionTitle } from '../../../../features/public-academy/list-sections';
import { CourseBrowser } from '../../../../features/public-academy/course-browser';
import { getPublicCourses } from '../../../../features/public-academy/server/queries';

/** All published courses of the academy, loaded on the server; search/filter run in the browser. */
export default async function AcademyCoursesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const courses = await getPublicCourses(slug);

  return (
    <div className="mx-auto max-w-[var(--content-max)] px-4 py-12 sm:px-6">
      <SectionTitle title="المواد" subtitle="اختار المادة اللي تناسبك، وتعرّف على محتواها ومعلمها." />
      <CourseBrowser courses={courses} slug={slug} />
    </div>
  );
}
