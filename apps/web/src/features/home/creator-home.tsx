'use client';

import { BookOpen, CreditCard, Settings, Ticket, UserPlus, Users } from 'lucide-react';
import { PageHeader } from '../../components/ui/page-header';
import { useAuth } from '../../context/auth-context';
import { useOpenPage } from '../../hooks/use-page-access';
import type { DashboardSectionKey } from '../dashboard/api/dashboard-api';
import { ActivePackagesCard } from '../dashboard/components/active-packages-card';
import { PendingPaymentsAlert } from '../dashboard/components/pending-payments-alert';
import { ActivityCard } from './activity-card';
import { HomeKpis } from './home-kpis';
import { PublicPageCard } from './public-page-card';
import { ShortcutsCard, type Shortcut } from './shortcuts-card';
import { SummaryArea } from './summary-area';

/** ADR-012: a creator has no sessions. */
const SECTIONS: DashboardSectionKey[] = ['students', 'courses', 'payments', 'packages', 'grading', 'registrations'];

const SHORTCUTS: Shortcut[] = [
  { id: 'new-user', page: 'admin.users.new', href: '/admin/users/new', title: 'مشترك جديد', hint: 'حساب جديد لمشترك', icon: <UserPlus size={20} aria-hidden /> },
  { id: 'users', page: 'admin.users', href: '/admin/users', title: 'المشتركين', hint: 'الحسابات وكلمات المرور', icon: <Users size={20} aria-hidden /> },
  { id: 'content', page: 'staff.courses', href: '/teacher/courses', title: 'المحتوى', hint: 'فيديوهاتك وملفاتك', icon: <BookOpen size={20} aria-hidden /> },
  { id: 'payments', page: 'staff.payments', href: '/teacher/payments', title: 'مراجعة المدفوعات', hint: 'الإيصالات اللي تنتظر', icon: <CreditCard size={20} aria-hidden /> },
  { id: 'packages', page: 'staff.packages', href: '/teacher/packages', title: 'الباقات', hint: 'الأسعار ووش تشمل', icon: <Ticket size={20} aria-hidden /> },
  { id: 'settings', page: 'admin.settings', href: '/admin/settings', title: 'إعدادات حسابي', hint: 'الشعار والألوان', icon: <Settings size={20} aria-hidden /> },
];

/** A content creator: subscribers, sales and receipts. */
export function CreatorHome() {
  const { tenant } = useAuth();
  const isOpen = useOpenPage();

  return (
    <div className="space-y-6 text-start">
      <PageHeader title={`لوحة صانع المحتوى — ${tenant?.name || 'حسابي'}`} description="محتواك ومشتركينك: المشتركين، والمبيعات، والإيصالات، وسجل العمليات." />
      <PublicPageCard />
      <SummaryArea wanted={SECTIONS}>
        {(sections) => (
          <>
            {isOpen('staff.payments') && <PendingPaymentsAlert payments={sections.payments} />}
            <HomeKpis sections={sections} />
            {isOpen('staff.packages') && <ActivePackagesCard packages={sections.packages} creator />}
          </>
        )}
      </SummaryArea>
      <ShortcutsCard title="اختصارات" items={SHORTCUTS} />
      {isOpen('admin.audit') && <ActivityCard />}
    </div>
  );
}
