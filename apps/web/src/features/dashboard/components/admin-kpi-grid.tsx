'use client';

import React from 'react';
import { StatCard } from '../../../components/ui/stat-card';
import { UsersIcon, BookOpenIcon, CalendarIcon, CreditCardIcon, AlertCircleIcon } from '../../../components/icons';
import { formatCurrency } from '../../../lib/format';
import type { DashboardSections } from '../api/dashboard-api';
import { kpiValue, UNAVAILABLE_HINT, UNAVAILABLE_VALUE } from '../lib/summary-view';

/** `creator` (ADR-012): subscribers and content instead of students and courses; pending receipts instead of sessions. */
export const AdminKpiGrid: React.FC<{ sections: DashboardSections; creator?: boolean }> = ({ sections, creator = false }) => {
  const { students, courses, payments, sessions } = sections;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <StatCard
        title={creator ? 'المشتركون' : 'الطلاب المسجلون'}
        value={kpiValue(students, (s) => s.active)}
        subtitle={students ? `إجمالي ${students.total} ${creator ? 'مشترك' : 'طالب'}` : UNAVAILABLE_HINT}
        icon={<UsersIcon size={18} />}
        variant="default"
      />
      <StatCard
        title={creator ? 'المحتوى المنشور' : 'المقررات المنشورة'}
        value={kpiValue(courses, (c) => c.published)}
        subtitle={courses ? `من إجمالي ${courses.total} ${creator ? 'محتوى' : 'مقرر دراسي'}` : UNAVAILABLE_HINT}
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
      {creator ? (
        <StatCard
          title="إيصالات بانتظار المراجعة"
          value={kpiValue(payments, (p) => p.pending_count)}
          subtitle={payments ? `بقيمة ${formatCurrency(payments.pending_amount)}` : UNAVAILABLE_HINT}
          icon={<AlertCircleIcon size={18} />}
          variant="lime"
        />
      ) : (
        <StatCard
          title="الجلسات المجدولة"
          value={kpiValue(sessions, (s) => s.total)}
          subtitle={sessions ? 'حصص ومحاضرات' : UNAVAILABLE_HINT}
          icon={<CalendarIcon size={18} />}
          variant="lime"
        />
      )}
    </div>
  );
};
