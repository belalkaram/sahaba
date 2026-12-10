/**
 * PERF-11: typed server reads for the public academy pages (`app/a/[slug]/**`).
 *
 * The tenant is the URL slug only — never a session. Identical calls within one render are
 * deduplicated by Next's fetch memoization, so the layout, `generateMetadata` and a page can each
 * ask for the profile without extra API requests.
 */
import type { AcademyProfile, PublicCourse, PublicTeacher } from '../../../lib/public-api';
import type { PublicResult } from '../types';
import { fetchPublicAcademy } from './public-fetch';

type Envelope<K extends string, T> = { [key in K]?: T };

const field =
  <K extends string, T>(key: K) =>
  (data: unknown): T | undefined =>
    (data as Envelope<K, T> | null)?.[key];

/** What the academy publishes about itself (published landing only — never the draft). */
export function getAcademyProfile(slug: string): Promise<PublicResult<AcademyProfile>> {
  return fetchPublicAcademy(slug, '/profile', (data) => data as AcademyProfile);
}

export function getPublicCourses(slug: string): Promise<PublicResult<PublicCourse[]>> {
  return fetchPublicAcademy(slug, '/courses', field<'courses', PublicCourse[]>('courses'));
}

export function getPublicCourse(slug: string, id: string): Promise<PublicResult<PublicCourse>> {
  return fetchPublicAcademy(slug, `/courses/${encodeURIComponent(id)}`, field<'course', PublicCourse>('course'));
}

export function getPublicTeachers(slug: string): Promise<PublicResult<PublicTeacher[]>> {
  return fetchPublicAcademy(slug, '/teachers', field<'teachers', PublicTeacher[]>('teachers'));
}

export function getPublicTeacher(slug: string, id: string): Promise<PublicResult<PublicTeacher>> {
  return fetchPublicAcademy(slug, `/teachers/${encodeURIComponent(id)}`, field<'teacher', PublicTeacher>('teacher'));
}
