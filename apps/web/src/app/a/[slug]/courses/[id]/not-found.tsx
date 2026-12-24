'use client';

import React from 'react';
import Link from 'next/link';
import { useAcademy } from '../../../../../features/public-academy/academy-context';
import { buttonClasses } from '../../../../../components/ui/button-styles';

/** 404 for a course that does not exist or is not shown to visitors (inside the academy layout). */
export default function CourseNotFound() {
  const academy = useAcademy();
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-20 text-center">
      <h1 className="text-2xl font-bold text-fg">المادة مو متاحة</h1>
      <p className="text-fg-muted">يمكن المادة ما انتشرت للحين أو مو معروضة للزوار.</p>
      <Link href={`/a/${academy.slug}/courses`} className={buttonClasses('primary', 'md')}>
        كل المواد
      </Link>
    </div>
  );
}
