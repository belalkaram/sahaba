'use client';

import React from 'react';
import { StatCard } from '../../../components/ui/stat-card';
import { UsersIcon, BookOpenIcon, CalendarIcon, CreditCardIcon } from '../../../components/icons';
import { formatCurrency } from '../../../lib/format';
import type { DashboardSections } from '../api/dashboard-api';
import { kpiValue, UNAVAILABLE_HINT, UNAVAILABLE_VALUE } from '../lib/summary-view';

export const AdminKpiGrid: React.FC<{ sections: DashboardSections }> = ({ sections }) => {
  const { students, courses, payments, sessions } = sections;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <StatCard
        title="الطلاب المسجلون"
        value={kpiValue(students, (s) => s.active)}
        subtitle={students ? `إجمالي ${students.total} طالب` : UNAVAILABLE_HINT}
        icon={<UsersIcon size={18} />}
        variant="default"
      />
      <StatCard
        title="المقررات المنشورة"
        value={kpiValue(courses, (c) => c.published)}
        subtitle={courses ? `من إجمالي ${courses.total} مقرر دراسي` : UNAVAILABLE_HINT}
        icon={<BookOpenIcon size={18} />}
        variant="emerald"
      />
      <StatCard
        title="الإيرادات"
        value={payments ? formatCurrency(payments.approved_amount) : UNAVAILABLE_VALUE}
        subtitle={payments ? `${payments.approved_count} عمليات دفع مكتملة` : UNAVAILABLE_HINT}
        icon={<CreditCardIcon size={18} />}
        variant="purple"
      />
      <StatCard
        title="الجلسات المجدولة"
        value={kpiValue(sessions, (s) => s.total)}
        subtitle={sessions ? 'حصص ومحاضرات' : UNAVAILABLE_HINT}
        icon={<CalendarIcon size={18} />}
        variant="lime"
      />
    </div>
  );
};
