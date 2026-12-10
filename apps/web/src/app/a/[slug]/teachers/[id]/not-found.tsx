'use client';

import React from 'react';
import Link from 'next/link';
import { useAcademy } from '../../../../../features/public-academy/academy-context';
import { buttonClasses } from '../../../../../components/ui/button-styles';

/** 404 for a teacher who does not exist or has not made the profile public (inside the academy layout). */
export default function TeacherNotFound() {
  const academy = useAcademy();
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-20 text-center">
      <h1 className="text-2xl font-bold text-fg">الملف مو متاح</h1>
      <p className="text-fg-muted">هذا المعلم ما فعّل عرض ملفه للزوار.</p>
      <Link href={`/a/${academy.slug}/teachers`} className={buttonClasses('primary', 'md')}>
        كل المعلمين
      </Link>
    </div>
  );
}
