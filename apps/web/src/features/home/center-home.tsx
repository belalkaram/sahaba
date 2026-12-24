'use client';

import { Building2, CreditCard, QrCode, Settings, ShieldCheck, Ticket, UserPlus, Users } from 'lucide-react';
import { PageHeader } from '../../components/ui/page-header';
import { useAuth } from '../../context/auth-context';
import { useOpenPage, usePageLabel } from '../../hooks/use-page-access';
import type { DashboardSectionKey } from '../dashboard/api/dashboard-api';
import { ActivePackagesCard } from '../dashboard/components/active-packages-card';
import { PendingPaymentsAlert } from '../dashboard/components/pending-payments-alert';
import { ActivityCard } from './activity-card';
import { HomeKpis } from './home-kpis';
import { PublicPageCard } from './public-page-card';
import { ShortcutsCard, type Shortcut } from './shortcuts-card';
import { SummaryArea } from './summary-area';
import { TeachersTable } from './teachers-table';
import { WaitingCard } from './waiting-card';

const SECTIONS: DashboardSectionKey[] = ['students', 'courses', 'payments', 'packages', 'sessions', 'grading', 'registrations'];

const SHORTCUTS: Shortcut[] = [
  { id: 'attendance', page: 'staff.attendance', href: '/teacher/attendance', title: 'الحضور', hint: 'حضور حصص اليوم', icon: <QrCode size={20} aria-hidden /> },
  { id: 'payments', page: 'staff.payments', href: '/teacher/payments', title: 'مراجعة المدفوعات', hint: 'الإيصالات اللي تنتظر', icon: <CreditCard size={20} aria-hidden /> },
  { id: 'new-user', page: 'admin.users.new', href: '/admin/users/new', title: 'إضافة مستخدم', hint: 'طالب أو مدرس أو ولي أمر', icon: <UserPlus size={20} aria-hidden /> },
  { id: 'users', page: 'admin.users', href: '/admin/users', title: 'المستخدمون', hint: 'الحسابات وكلمات المرور', icon: <Users size={20} aria-hidden /> },
  { id: 'branches', page: 'admin.branches', href: '/admin/branches', title: 'الفروع والقاعات', hint: 'الأماكن وسعتها', icon: <Building2 size={20} aria-hidden /> },
  { id: 'packages', page: 'staff.packages', href: '/teacher/packages', title: 'الباقات', hint: 'الأسعار ووش تشمل', icon: <Ticket size={20} aria-hidden /> },
  { id: 'roles', page: 'admin.roles', href: '/admin/roles', title: 'الأدوار والصلاحيات', hint: 'مين يقدر يسوي وش', icon: <ShieldCheck size={20} aria-hidden /> },
  { id: 'settings', page: 'admin.settings', href: '/admin/settings', title: 'الإعدادات', hint: 'الشعار والألوان والدخول', icon: <Settings size={20} aria-hidden /> },
];

/** An academy with several teachers: the totals, then each teacher's numbers. */
export function CenterHome() {
  const { tenant } = useAuth();
  const isOpen = useOpenPage();
  const title = usePageLabel('admin.dashboard');

  return (
    <div className="space-y-6 text-start">
      <PageHeader title={title} description={`${tenant?.name ?? ''}: الطلاب والمدرسين والمدفوعات قدامك.`} />
      <PublicPageCard />
      <SummaryArea wanted={SECTIONS}>
        {(sections) => (
          <>
            {isOpen('staff.payments') && <PendingPaymentsAlert payments={sections.payments} />}
            <HomeKpis sections={sections} />
            <WaitingCard sections={sections} />
            {isOpen('staff.packages') && <ActivePackagesCard packages={sections.packages} />}
          </>
        )}
      </SummaryArea>
      {isOpen('admin.teachers') && <TeachersTable />}
      <ShortcutsCard title="اختصارات" items={SHORTCUTS} />
      {isOpen('admin.audit') && <ActivityCard />}
    </div>
  );
}
