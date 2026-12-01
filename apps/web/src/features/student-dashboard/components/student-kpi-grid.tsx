'use client';

import React from 'react';
import { StatCard } from '../../../components/ui/stat-card';
import {
  CalendarIcon,
  BookOpenIcon,
  GraduationCapIcon,
  AwardIcon,
} from '../../../components/icons';
import type { StudentAnalyticsSnapshot } from '../../../types';

import { pctValue } from '../../../lib/format';
export interface StudentKpiGridProps {
  snapshot: StudentAnalyticsSnapshot | null;
}

export const StudentKpiGrid: React.FC<StudentKpiGridProps> = ({ snapshot }) => {
  // Phones: two cards per row (two rows) instead of one card per row.
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatCard
        title="حضورك"
        value={pctValue(snapshot?.attendance_rate)}
        subtitle="من سجل الحضور"
        icon={<CalendarIcon size={20} />}
        variant="emerald"
      />
      <StatCard
        title="إنجاز الواجبات"
        value={pctValue(snapshot?.assignment_completion_rate)}
        subtitle="نسبة تسليم الواجبات"
        icon={<BookOpenIcon size={20} />}
        variant="lime"
      />
      <StatCard
        title="متوسط الاختبارات"
        value={pctValue(snapshot?.exam_average)}
        subtitle="أداءك في الاختبارات"
        icon={<GraduationCapIcon size={20} />}
        variant="default"
      />
      <StatCard
        title="معدلك العام"
        value={pctValue(snapshot?.overall_score)}
        subtitle="أداءك العام"
        icon={<AwardIcon size={20} />}
        variant="purple"
      />
    </div>
  );
};

