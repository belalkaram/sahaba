import React from 'react';
import { AcademyHome } from '../../../features/public-academy/academy-home';
import { getPublicCourses, getPublicTeachers } from '../../../features/public-academy/server/queries';

/** An academy's public home. Courses and teachers are loaded on the server (PERF-11). */
export default async function AcademyHomePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [courses, teachers] = await Promise.all([getPublicCourses(slug), getPublicTeachers(slug)]);
  return <AcademyHome courses={courses} teachers={teachers} />;
}
