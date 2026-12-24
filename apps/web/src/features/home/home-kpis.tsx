'use client';

import { BookOpen, CalendarDays, CreditCard, Receipt, Users } from 'lucide-react';
import { KpiCard } from '../../components/ui/kpi-card';
import { useTenantKind } from '../../hooks/useTenantKind';
import { formatCurrency, formatNumber } from '../../lib/format';
import type { DashboardSections } from '../dashboard/api/dashboard-api';

/** Totals of the summary. A section the account may not see has no card: a dash there would only raise questions. */
export function HomeKpis({ sections }: { sections: DashboardSections }) {
  const creator = useTenantKind().isCreator;
  const { students, courses, payments, sessions } = sections;

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {students && (
        <KpiCard label={creator ? 'المشتركين النشطين' : 'الطلاب النشطين'} value={students.active} hint={`من ${formatNumber(students.total)}`} icon={<Users size={18} aria-hidden />} />
      )}
      {courses && (
        <KpiCard label={creator ? 'المحتوى المنشور' : 'المواد المنشورة'} value={courses.published} hint={`من ${formatNumber(courses.total)}`} tone="success" icon={<BookOpen size={18} aria-hidden />} />
      )}
      {sessions && <KpiCard label="كل الحصص" value={sessions.total} tone="info" icon={<CalendarDays size={18} aria-hidden />} />}
      {payments && creator && (
        <KpiCard label="إيصالات تنتظر المراجعة" value={payments.pending_count} hint={`بقيمة ${formatCurrency(payments.pending_amount)}`} tone="info" icon={<Receipt size={18} aria-hidden />} />
      )}
      {payments && (
        <KpiCard label="الإيرادات" value={formatCurrency(payments.approved_amount)} hint={`${formatNumber(payments.approved_count)} دفعة مقبولة`} tone="accent" icon={<CreditCard size={18} aria-hidden />} />
      )}
    </div>
  );
}
