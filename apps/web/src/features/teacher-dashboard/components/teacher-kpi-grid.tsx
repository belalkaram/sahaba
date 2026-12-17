'use client';

import React from 'react';
import Link from 'next/link';
import { StatCard } from '../../../components/ui/stat-card';
import {
  UsersIcon,
  BookOpenIcon,
  FileTextIcon,
  CheckCircleIcon,
} from '../../../components/icons';
import type { DashboardSections } from '../../dashboard/api/dashboard-api';
import { kpiValue, UNAVAILABLE_HINT } from '../../dashboard/lib/summary-view';

export interface TeacherKpiGridProps {
  /** PERF-07 summary; a missing section shows as unavailable, not zero. */
  sections: DashboardSections;
}

export const TeacherKpiGrid: React.FC<TeacherKpiGridProps> = ({ sections }) => {
  const { students, courses, payments, grading } = sections;
  const pendingPayments = payments?.pending_count ?? 0;
  const pendingGrading = grading?.pending_count ?? 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <StatCard
        title="عدد الطلاب"
        value={kpiValue(students, (s) => s.total)}
        subtitle={students ? 'في مجموعاتك' : UNAVAILABLE_HINT}
        icon={<UsersIcon size={20} />}
        variant="default"
      />
      <StatCard
        title="المقررات النشطة"
        value={kpiValue(courses, (c) => c.total)}
        subtitle={courses ? 'تدرّسها الحين' : UNAVAILABLE_HINT}
        icon={<BookOpenIcon size={20} />}
        variant="lime"
      />
      <StatCard
        title="طلبات دفع تنتظر"
        value={kpiValue(payments, (p) => p.pending_count)}
        subtitle={payments ? 'تحويلات تبي مراجعة' : UNAVAILABLE_HINT}
        icon={<FileTextIcon size={20} />}
        variant="amber"
        action={
          pendingPayments > 0 ? (
            <Link href="/teacher/payments" className="text-xs text-warning hover:underline font-bold">
              مراجعة
            </Link>
          ) : undefined
        }
      />
      <StatCard
        title="واجبات تبي تصحيح"
        value={kpiValue(grading, (g) => g.pending_count)}
        subtitle={grading ? 'تسليمات تنتظرك' : UNAVAILABLE_HINT}
        icon={<CheckCircleIcon size={20} />}
        variant="emerald"
        action={
          pendingGrading > 0 ? (
            <Link href="/teacher/grading" className="text-xs text-primary hover:underline font-bold">
              تصحيح
            </Link>
          ) : undefined
        }
      />
    </div>
  );
};
