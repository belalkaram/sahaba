'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * REV-8 / J-12 (SEG-14): legacy duplicate route kept as a clean redirect stub
 * to /student/exams (mirroring /teacher/assessments -> /teacher/exams).
 */
export default function StudentAssessmentsRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/student/exams');
  }, [router]);
  return null;
}
