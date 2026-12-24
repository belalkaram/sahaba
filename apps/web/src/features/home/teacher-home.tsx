'use client';

import { BookOpen, CreditCard, FileText, ListChecks, PlayCircle, QrCode, UserPlus, Users } from 'lucide-react';
import { PageLink } from '../../components/guards/PageLink';
import { buttonClasses } from '../../components/ui/button-styles';
import { PageHeader } from '../../components/ui/page-header';
import { useAuth } from '../../context/auth-context';
import { usePageLabel } from '../../hooks/use-page-access';
import type { DashboardSectionKey } from '../dashboard/api/dashboard-api';
import { HomeKpis } from './home-kpis';
import { PublicPageCard } from './public-page-card';
import { ShortcutsCard, type Shortcut } from './shortcuts-card';
import { SummaryArea } from './summary-area';
import { TodayCard } from './today-card';
import { WaitingCard } from './waiting-card';

const SECTIONS: DashboardSectionKey[] = ['students', 'courses', 'payments', 'upcoming_sessions', 'upcoming_meetings', 'grading', 'registrations'];

const QUICK_ADD: Shortcut[] = [
  { id: 'course', page: 'staff.courses', permission: 'courses.create', href: '/teacher/courses', title: 'ضيف مادة', hint: 'مادة جديدة لطلابك', icon: <BookOpen size={20} aria-hidden /> },
  { id: 'lesson', page: 'staff.courses', permission: 'lessons.create', href: '/teacher/courses', title: 'ضيف درس', hint: 'افتح المادة وضيف درسها', icon: <PlayCircle size={20} aria-hidden /> },
  { id: 'assignment', page: 'staff.assignments', permission: 'assignments.create', href: '/teacher/assignments', title: 'ضيف واجب', hint: 'واجب لمادة من موادك', icon: <ListChecks size={20} aria-hidden /> },
  { id: 'exam', page: 'staff.exams', permission: 'exams.create', href: '/teacher/exams', title: 'ضيف اختبار', hint: 'أسئلة ووقت ودرجات', icon: <FileText size={20} aria-hidden /> },
];

/** One tap away on a phone, where the bottom bar has only four places. */
const DAILY: Shortcut[] = [
  { id: 'attendance', page: 'staff.attendance', href: '/teacher/attendance', title: 'الحضور', hint: 'امسح بطاقات الطلاب', icon: <QrCode size={20} aria-hidden /> },
  { id: 'payments', page: 'staff.payments', href: '/teacher/payments', title: 'مراجعة المدفوعات', hint: 'اقبل الإيصالات', icon: <CreditCard size={20} aria-hidden /> },
  { id: 'students', page: 'staff.students', href: '/teacher/students', title: 'الطلاب', hint: 'ملفاتهم ومستواهم', icon: <Users size={20} aria-hidden /> },
  { id: 'new-student', page: 'admin.users.new', permission: 'students.create', href: '/admin/users/new', title: 'ضيف طالب', hint: 'حساب جديد لطالب', icon: <UserPlus size={20} aria-hidden /> },
];

/** The day of whoever teaches: today's classes, what waits, quick add, and their students in numbers. */
export function TeacherHome({ page }: { page: 'admin.dashboard' | 'staff.dashboard' }) {
  const { user } = useAuth();
  const title = usePageLabel(page);

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title={title}
        description={`يا هلا، ${user?.name || user?.email || ''}. هذا يومك وطلابك.`}
        actions={<PageLink page="admin.settings" href="/admin/settings" className={buttonClasses('secondary', 'sm')}>إعداداتي</PageLink>}
      />
      <PublicPageCard />
      <ShortcutsCard title="شغلك اليومي" items={DAILY} />
      <SummaryArea wanted={SECTIONS}>
        {(sections) => (
          <>
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <TodayCard sections={sections} />
              <WaitingCard sections={sections} />
            </div>
            <section className="space-y-3" aria-labelledby="my-students">
              <h2 id="my-students" className="text-base font-bold text-fg">طلابك وموادك بالأرقام</h2>
              <HomeKpis sections={sections} />
            </section>
          </>
        )}
      </SummaryArea>
      <ShortcutsCard title="إضافة سريعة" items={QUICK_ADD} />
    </div>
  );
}
