'use client';

import React, { useMemo, useState } from 'react';
import { CourseList } from './list-sections';
import type { PublicResult } from './types';
import type { PublicCourse } from '../../lib/public-api';
import { Input } from '../../components/ui/input';
import { cn } from '../../lib/cn';

const LEVELS = [
  { value: 'all', label: 'الكل' },
  { value: 'beginner', label: 'مبتدئ' },
  { value: 'intermediate', label: 'متوسط' },
  { value: 'advanced', label: 'متقدم' },
];

/**
 * Search box and level filter over the academy's server-loaded course list (PERF-11).
 * The public list is bounded (published courses of one academy), so filtering stays in the browser.
 */
export function CourseBrowser({ courses, slug }: { courses: PublicResult<PublicCourse[]>; slug: string }) {
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('all');

  const filtered = useMemo<PublicResult<PublicCourse[]>>(() => {
    if (courses.status !== 'ready') return courses;
    const q = query.trim().toLowerCase();
    return {
      status: 'ready',
      data: courses.data.filter((c) => (level === 'all' || c.level === level) && (!q || c.title.toLowerCase().includes(q) || c.summary.toLowerCase().includes(q))),
    };
  }, [courses, query, level]);

  return (
    <>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="دوّر باسم المقرر…" aria-label="بحث في المقررات" className="sm:max-w-sm" />
        <div className="flex flex-wrap gap-2" role="group" aria-label="تصفية حسب المستوى">
          {LEVELS.map((l) => (
            <button
              key={l.value}
              type="button"
              onClick={() => setLevel(l.value)}
              aria-pressed={level === l.value}
              className={cn(
                'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                level === l.value ? 'border-primary bg-primary-subtle text-primary-subtle-fg' : 'border-border bg-surface text-fg-muted hover:bg-surface-muted',
              )}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>
      <CourseList state={filtered} slug={slug} />
    </>
  );
}
