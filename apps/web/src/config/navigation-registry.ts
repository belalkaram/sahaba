/**
 * R1B — Navigation Registry
 * Single source of truth for all sidebar navigation items across experiences.
 *
 * Each NavItem declares:
 *   - experience: which experience(s) can see this item
 *   - page: its entry in the access registry (module, permissions, closed or hidden, name, order)
 *
 * No rule here may name a role or a tenant type (DAC-8, tested): what differs per type is data, changed by the super
 * admin in /platform/access or by the owner in /admin/roles.
 * The backend is the security boundary; this controls UI visibility only.
 */

import { pageAccess, type AccessContext } from '../lib/access.ts';
import type { Experience } from '../types/auth';

// ---------------------------------------------------------------------------
// NavItem shape
// ---------------------------------------------------------------------------

export type NavGroup = 'home' | 'learning' | 'teaching' | 'finance' | 'management' | 'account' | 'platform';

/** Sidebar group headings, in display order. */
export const NAV_GROUP_LABELS: Record<NavGroup, string> = {
  home: 'الرئيسية',
  learning: 'التعلّم',
  teaching: 'التعليم والمتابعة',
  finance: 'المالية والاشتراكات',
  management: 'إدارة المؤسسة',
  account: 'حسابي',
  platform: 'إدارة المنصة',
};

export interface NavItem {
  id: string;
  href: string;
  label: string;
  /** Key into config/nav-icons.ts (Lucide icon). */
  iconName: string;
  experience: Experience | Experience[];
  group: NavGroup;
  /** Platform-console items only appear in the platform area, never in a tenant's sidebar. */
  area?: 'platform';
  /** Shown in the mobile bottom bar (max 4 per experience). */
  primary?: boolean;
  /** Key in config/access-registry.generated.ts: its module, permissions, closure, name and order decide this item. */
  page: string;
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

export const NAVIGATION_REGISTRY: NavItem[] = [
  // Tenant admin (OD-19: own dashboard) & staff
  { id: 'admin-dashboard', page: 'admin.dashboard', href: '/admin', label: 'لوحة المؤسسة', iconName: 'dashboard', experience: 'admin', group: 'home', primary: true },
  { id: 'staff-dashboard', page: 'staff.dashboard', href: '/teacher/dashboard', label: 'لوحة التحكم', iconName: 'dashboard', experience: 'staff', group: 'home', primary: true },
  { id: 'admin-courses', page: 'staff.courses', href: '/teacher/courses', label: 'المقررات والدروس', iconName: 'courses', experience: ['admin', 'staff'], group: 'teaching', primary: true },
  { id: 'admin-students', page: 'staff.students', href: '/teacher/students', label: 'الطلاب', iconName: 'students', experience: ['admin', 'staff'], group: 'teaching', primary: true },
  { id: 'admin-attendance', page: 'staff.attendance', href: '/teacher/attendance', label: 'الحصص والحضور', iconName: 'attendance', experience: ['admin', 'staff'], group: 'teaching', primary: true },
  { id: 'staff-classes', page: 'staff.classes', href: '/teacher/classes', label: 'الشُّعب الدراسية', iconName: 'classes', experience: ['admin', 'staff'], group: 'teaching' },
  { id: 'staff-sessions', page: 'staff.sessions', href: '/teacher/sessions', label: 'الحصص', iconName: 'sessions', experience: ['admin', 'staff'], group: 'teaching' },
  { id: 'staff-schedule', page: 'staff.schedule', href: '/staff/schedule', label: 'الجدول الأسبوعي', iconName: 'sessions', experience: ['admin', 'staff'], group: 'teaching' },
  { id: 'staff-exams', page: 'staff.exams', href: '/teacher/exams', label: 'الاختبارات', iconName: 'exams', experience: ['admin', 'staff'], group: 'teaching' },
  { id: 'staff-assignments', page: 'staff.assignments', href: '/teacher/assignments', label: 'الواجبات', iconName: 'assignments', experience: ['admin', 'staff'], group: 'teaching' },
  { id: 'staff-grading', page: 'staff.grading', href: '/teacher/grading', label: 'النتايج والتصحيح', iconName: 'grading', experience: ['admin', 'staff'], group: 'teaching' },
  { id: 'staff-meetings', page: 'staff.meetings', href: '/teacher/meetings', label: 'الحصص المباشرة', iconName: 'meetings', experience: ['admin', 'staff'], group: 'teaching' },
  { id: 'staff-media', page: 'staff.media', href: '/teacher/media', label: 'مكتبة الوسائط', iconName: 'media', experience: ['admin', 'staff'], group: 'teaching' },
  { id: 'staff-analytics', page: 'staff.analytics', href: '/teacher/analytics', label: 'التحليلات', iconName: 'analytics', experience: ['admin', 'staff'], group: 'teaching' },
  { id: 'staff-reports', page: 'staff.reports', href: '/teacher/reports', label: 'التقارير', iconName: 'reports', experience: 'staff', group: 'teaching' },
  { id: 'admin-assistant', page: 'staff.assistant', href: '/teacher/dashboard', label: 'مهامي ومتابعة الطلاب', iconName: 'tasks', experience: 'staff', group: 'home', primary: true },
  { id: 'admin-payments', page: 'staff.payments', href: '/teacher/payments', label: 'مراجعة المدفوعات', iconName: 'receipts', experience: ['admin', 'staff'], group: 'finance' },
  { id: 'admin-packages', page: 'staff.packages', href: '/teacher/packages', label: 'الباقات والأسعار', iconName: 'packages', experience: ['admin', 'staff'], group: 'finance' },
  { id: 'admin-capacity', page: 'admin.capacity', href: '/admin/capacity', label: 'السعة: الطلاب والأكواد', iconName: 'capacity', experience: 'admin', group: 'management' },
  { id: 'admin-plan', page: 'admin.plan', href: '/admin/plan', label: 'خطة المنصة والفواتير', iconName: 'receipts', experience: 'admin', group: 'management' },
  { id: 'admin-credentials', page: 'staff.credentials', href: '/teacher/credentials', label: 'أكواد الدخول والأجهزة', iconName: 'credentials', experience: ['admin', 'staff'], group: 'management' },
  { id: 'admin-users', page: 'admin.users', href: '/admin/users', label: 'المستخدمون', iconName: 'users', experience: 'admin', group: 'management' },
  { id: 'admin-roles', page: 'admin.roles', href: '/admin/roles', label: 'الأدوار والصلاحيات', iconName: 'roles', experience: 'admin', group: 'management' },
  { id: 'admin-branches', page: 'admin.branches', href: '/admin/branches', label: 'الفروع والقاعات', iconName: 'branches', experience: 'admin', group: 'management' },
  { id: 'admin-reports', page: 'admin.reports', href: '/admin/reports', label: 'التقارير', iconName: 'reports', experience: 'admin', group: 'management' },
  { id: 'admin-academic-settings', page: 'admin.academic_settings', href: '/admin/academic-settings', label: 'الإعدادات الأكاديمية', iconName: 'tasks', experience: 'admin', group: 'management' },
  { id: 'admin-payment-settings', page: 'admin.payment_settings', href: '/admin/payment-settings', label: 'وسائل الدفع', iconName: 'wallet', experience: 'admin', group: 'management' },
  { id: 'admin-audit', page: 'admin.audit', href: '/admin/audit', label: 'سجل التدقيق', iconName: 'audit', experience: 'admin', group: 'management' },
  { id: 'admin-integrations', page: 'admin.integrations', href: '/admin/integrations', label: 'التكاملات', iconName: 'integrations', experience: 'admin', group: 'management' },
  { id: 'admin-waapi', page: 'admin.waapi', href: '/admin/waapi', label: 'ربط واتساب (WAAPI)', iconName: 'integrations', experience: 'admin', group: 'management' },
  { id: 'admin-landing', page: 'admin.landing', href: '/admin/landing', label: 'صفحتي العامة', iconName: 'landing', experience: 'admin', group: 'management' },
  { id: 'admin-settings', page: 'admin.settings', href: '/admin/settings', label: 'إعدادات المؤسسة', iconName: 'settings', experience: 'admin', group: 'management' },

  // Student
  { id: 'student-dashboard', page: 'student.dashboard', href: '/student/dashboard', label: 'الرئيسية', iconName: 'home', experience: 'student', group: 'home', primary: true },
  { id: 'student-courses', page: 'student.courses', href: '/student/courses', label: 'موادي', iconName: 'courses', experience: 'student', group: 'learning', primary: true },
  { id: 'student-assignments', page: 'student.assignments', href: '/student/assignments', label: 'واجباتي', iconName: 'assignments', experience: 'student', group: 'learning' },
  { id: 'student-exams', page: 'student.exams', href: '/student/exams', label: 'اختباراتي', iconName: 'exams', experience: 'student', group: 'learning', primary: true },
  { id: 'student-meetings', page: 'student.meetings', href: '/student/meetings', label: 'الحصص المباشرة', iconName: 'meetings', experience: 'student', group: 'learning' },
  { id: 'student-attendance', page: 'student.attendance', href: '/student/attendance', label: 'حضوري', iconName: 'attendance', experience: 'student', group: 'learning' },
  { id: 'student-grades', page: 'student.grades', href: '/student/grades', label: 'درجاتي وشهاداتي', iconName: 'grades', experience: 'student', group: 'learning' },
  { id: 'student-plans', page: 'student.plans', href: '/student/plans', label: 'باقات الاشتراك', iconName: 'packages', experience: 'student', group: 'finance' },
  { id: 'student-subscriptions', page: 'student.subscriptions', href: '/student/subscriptions', label: 'اشتراكاتي', iconName: 'subscriptions', experience: 'student', group: 'finance' },
  { id: 'student-payments', page: 'student.payments', href: '/student/payments', label: 'مدفوعاتي', iconName: 'wallet', experience: 'student', group: 'finance' },
  { id: 'student-instalments', page: 'student.instalments', href: '/student/instalments', label: 'أقساطي', iconName: 'receipts', experience: 'student', group: 'finance' },
  { id: 'announcements', page: 'staff.announcements', href: '/teacher/announcements', label: 'الإعلانات', iconName: 'announcements', experience: ['admin', 'staff'], group: 'teaching' },
  { id: 'registrations', page: 'staff.registrations', href: '/teacher/registrations', label: 'طلبات التسجيل', iconName: 'students', experience: ['admin', 'staff'], group: 'teaching' },
  { id: 'staff-profile', page: 'staff.profile', href: '/teacher/profile', label: 'ملفي العام', iconName: 'profile', experience: 'staff', group: 'account' },
  { id: 'student-card', page: 'student.card', href: '/student/card', label: 'بطاقتي الرقمية', iconName: 'card', experience: 'student', group: 'account', primary: true },
  { id: 'student-profile', page: 'student.profile', href: '/student/profile', label: 'ملفي وجهازي', iconName: 'profile', experience: 'student', group: 'account' },

  // Parent
  { id: 'parent-dashboard', page: 'parent.dashboard', href: '/parent/dashboard', label: 'ملخص عيالي', iconName: 'home', experience: 'parent', group: 'home', primary: true },
  { id: 'parent-children', page: 'parent.children', href: '/parent/children', label: 'درجات عيالي', iconName: 'grades', experience: 'parent', group: 'learning', primary: true },
  { id: 'parent-reports', page: 'parent.reports', href: '/parent/reports', label: 'تقارير عيالي', iconName: 'reports', experience: 'parent', group: 'learning' },

  // Platform console (only inside /platform)
  { id: 'platform-dashboard', page: 'platform.dashboard', href: '/platform/dashboard', label: 'نظرة عامة', iconName: 'dashboard', experience: 'admin', group: 'platform', area: 'platform', primary: true },
  { id: 'platform-tenants', page: 'platform.tenants', href: '/platform/tenants', label: 'المؤسسات التعليمية', iconName: 'branches', experience: 'admin', group: 'platform', area: 'platform', primary: true },
  { id: 'platform-access', page: 'platform.access', href: '/platform/access', label: 'الصفحات والصلاحيات', iconName: 'roles', experience: 'admin', group: 'platform', area: 'platform', primary: true },
  { id: 'platform-applications', page: 'platform.applications', href: '/platform/applications', label: 'طلبات تسجيل المؤسسات', iconName: 'students', experience: 'admin', group: 'platform', area: 'platform' },
  { id: 'platform-payments', page: 'platform.payments', href: '/platform/payments', label: 'مراجعة المدفوعات', iconName: 'finance', experience: 'admin', group: 'platform', area: 'platform', primary: true },
  { id: 'platform-capacity', page: 'platform.capacity', href: '/platform/capacity', label: 'السعة وطلبات الزيادة', iconName: 'capacity', experience: 'admin', group: 'platform', area: 'platform' },
  { id: 'platform-plans', page: 'platform.plans', href: '/platform/plans', label: 'خطط وفواتير المنصة', iconName: 'receipts', experience: 'admin', group: 'platform', area: 'platform' },
  { id: 'platform-support-sessions', page: 'platform.support_sessions', href: '/platform/support-sessions', label: 'جلسات الدعم الفني', iconName: 'support', experience: 'admin', group: 'platform', area: 'platform', primary: true },
  { id: 'platform-storage', page: 'platform.storage', href: '/platform/storage', label: 'تخزين الفيديوهات (Google Drive)', iconName: 'media', experience: 'admin', group: 'platform', area: 'platform', primary: true },
  { id: 'platform-waapi', page: 'platform.waapi', href: '/platform/waapi', label: 'رسائل واتساب (WAAPI)', iconName: 'integrations', experience: 'admin', group: 'platform', area: 'platform', primary: true },
  { id: 'platform-audit', page: 'platform.audit', href: '/platform/audit', label: 'سجل التدقيق العام', iconName: 'audit', experience: 'admin', group: 'platform', area: 'platform' },
  { id: 'platform-settings', page: 'platform.settings', href: '/platform/settings', label: 'إعدادات المنصة والرسائل', iconName: 'settings', experience: 'admin', group: 'platform', area: 'platform', primary: true },
];

// ---------------------------------------------------------------------------
// Filter helpers
// ---------------------------------------------------------------------------

export interface NavContext extends AccessContext {
  experience: Experience;
  /** 'platform' inside /platform, otherwise 'tenant' */
  area?: 'tenant' | 'platform';
  /** OD-32: how the student studies; an offline one has no online pages. */
  studyMode?: 'online' | 'offline' | 'both';
  /** `tenant.profile.learner_profile`: adult learners sign up by themselves, so there are no requests to review. */
  learnerProfile?: string;
}

/** OD-52: works only with the students given to them and has no courses: the follow-up page is their home. */
export function worksFromFollowUp(permissions: AccessContext['permissions']): boolean {
  return permissions['students.view'] === 'assigned' && !('courses.view' in permissions) && 'grades.view' in permissions;
}

/** Pages that would only repeat what the follow-up page shows. */
const REPEATED_BY_FOLLOW_UP = ['staff-dashboard', 'staff-classes', 'staff-sessions', 'staff-schedule', 'admin-students', 'staff-profile'];
const ONLINE_STUDY = ['student-courses', 'student-meetings', 'student-exams', 'student-assignments'];

/** The sidebar of one person: what is open to them, with the names and order the super admin chose. */
export function filterNavItems(ctx: NavContext): NavItem[] {
  const { experience, area = 'tenant', access } = ctx;
  const followUp = area === 'tenant' && experience === 'staff' && worksFromFollowUp(ctx.permissions);

  const items = NAVIGATION_REGISTRY.filter((item) => {
    if ((item.area === 'platform') !== (area === 'platform')) return false;
    if (![item.experience].flat().includes(experience)) return false;
    if (followUp ? REPEATED_BY_FOLLOW_UP.includes(item.id) : item.id === 'admin-assistant') return false;
    if (experience === 'student' && ctx.studyMode === 'offline' && ONLINE_STUDY.includes(item.id)) return false;
    if (item.id === 'registrations' && ctx.learnerProfile === 'adult') return false;
    return pageAccess(item.page, ctx).open;
  }).map((item) => (access?.labels[item.page] ? { ...item, label: access.labels[item.page] } : item));

  const order = access?.order ?? {};
  // Stable: pages without a chosen place keep the registry's order, after the ones that have it.
  return Object.keys(order).length === 0 ? items : [...items].sort((a, b) => (order[a.page] ?? 1000) - (order[b.page] ?? 1000));
}
