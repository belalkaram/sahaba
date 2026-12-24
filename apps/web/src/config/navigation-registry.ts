/**
 * R1B — Navigation Registry
 * Single source of truth for the menu of every experience: pages (NAVIGATION_REGISTRY) inside sections (NAV_SECTIONS).
 *
 * Each NavItem declares:
 *   - experience: which experience(s) can see this item
 *   - page: its entry in the access registry (module, permissions, closed or hidden, name, order)
 *   - section: where it sits. The sidebar lists sections; the pages of the open section are its tabs.
 *
 * A section is only a place in the menu: it has no closure, permission or URL of its own. It is what is open inside it:
 * nothing open → no section, one page → a direct link with that page's name, more → the first one, with a tab bar.
 *
 * No rule here may name a role or a tenant type (DAC-8, tested): what differs per type is data, changed by the super
 * admin in /platform/access or by the owner in /admin/roles.
 * The backend is the security boundary; this controls UI visibility only.
 */

import { pageAccess, pageForPath, type AccessContext, type SessionAccess } from '../lib/access.ts';
import { ACCESS_PAGES } from './access-registry.generated.ts';
import type { Experience } from '../types/auth';

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

export interface NavSection {
  id: string;
  label: string;
  /** Key into config/nav-icons.ts (Lucide icon). */
  iconName: string;
  /** Always shown by its own name, also with one page inside. Where a page outside every section belongs. */
  home?: boolean;
  /** When this page was given a name of its own for the account (type or tenant), the section takes it too. */
  namedBy?: string;
  /** Order of preference for the phone's bottom bar (4 places). Without it, only when there is room. */
  phone?: number;
  /** Labelled rows of tabs, for a section with too many pages for one row. */
  tabGroups?: { id: string; label: string }[];
}

/** In display order. */
export const NAV_SECTIONS: NavSection[] = [
  { id: 'home', label: 'الرئيسية', iconName: 'home', home: true, phone: 1 },
  { id: 'teachers', label: 'المدرسون', iconName: 'teachers' },
  { id: 'students', label: 'الطلاب', iconName: 'students', namedBy: 'staff.students', phone: 2 },
  { id: 'content', label: 'المواد والمحتوى', iconName: 'courses', namedBy: 'staff.courses', phone: 3 },
  { id: 'assessments', label: 'الواجبات والاختبارات', iconName: 'assignments' },
  { id: 'offline', label: 'الأوفلاين', iconName: 'offline', phone: 4 },
  { id: 'finance', label: 'المالية', iconName: 'wallet', phone: 5 },
  { id: 'follow-up', label: 'المتابعة والتواصل', iconName: 'analytics' },
  {
    id: 'settings', label: 'الإعدادات', iconName: 'settings', namedBy: 'admin.settings',
    tabGroups: [{ id: 'team', label: 'الفريق' }, { id: 'account', label: 'الإعدادات' }],
  },

  { id: 'my-courses', label: 'موادي', iconName: 'courses', namedBy: 'student.courses', phone: 2 },
  { id: 'my-assessments', label: 'الواجبات والاختبارات', iconName: 'assignments', phone: 3 },
  { id: 'my-attendance', label: 'الحضور والبطاقة', iconName: 'attendance', phone: 4 },
  { id: 'my-payments', label: 'اشتراكاتي ومدفوعاتي', iconName: 'wallet', phone: 5 },

  { id: 'parent-home', label: 'ملخص عيالي', iconName: 'home', home: true, phone: 1 },
  { id: 'children', label: 'درجات عيالي', iconName: 'grades' },
  { id: 'children-reports', label: 'تقارير عيالي', iconName: 'reports' },

  { id: 'platform-home', label: 'نظرة عامة', iconName: 'dashboard', home: true, phone: 1 },
  { id: 'platform-tenants', label: 'المؤسسات', iconName: 'branches', phone: 2 },
  { id: 'platform-access', label: 'الصفحات والصلاحيات', iconName: 'roles', phone: 3 },
  { id: 'platform-finance', label: 'المالية', iconName: 'finance', phone: 4 },
  { id: 'platform-support', label: 'الدعم والسجل', iconName: 'support' },
  { id: 'platform-settings', label: 'الإعدادات', iconName: 'settings' },
];

/** Not a section: these pages open from the user menu (top bar) and quick navigation. */
export const USER_MENU = 'user-menu';

// ---------------------------------------------------------------------------
// NavItem shape
// ---------------------------------------------------------------------------

export interface NavItem {
  id: string;
  href: string;
  label: string;
  /** Key into config/nav-icons.ts (Lucide icon). */
  iconName: string;
  experience: Experience | Experience[];
  /** A NAV_SECTIONS id, or USER_MENU. */
  section: string;
  /** One of the section's `tabGroups`. */
  tabGroup?: string;
  /** Platform-console items only appear in the platform area, never in a tenant's sidebar. */
  area?: 'platform';
  /** Key in config/access-registry.generated.ts: its module, permissions, closure, name and order decide this item. */
  page: string;
  /** Pages with no menu entry and no `parent` in the access registry that belong here. */
  covers?: string[];
}

// ---------------------------------------------------------------------------
// Registry (array order = order of the tabs)
// ---------------------------------------------------------------------------

export const NAVIGATION_REGISTRY: NavItem[] = [
  // Owner, center, independent teacher and creator (admin) + staff: the same sections, whatever is open to them.
  { id: 'admin-dashboard', page: 'admin.dashboard', href: '/admin', label: 'لوحة المؤسسة', iconName: 'dashboard', experience: 'admin', section: 'home' },
  { id: 'staff-dashboard', page: 'staff.dashboard', href: '/teacher/dashboard', label: 'لوحة التحكم', iconName: 'dashboard', experience: 'staff', section: 'home' },
  { id: 'admin-assistant', page: 'staff.assistant', href: '/teacher/dashboard', label: 'مهامي ومتابعة الطلاب', iconName: 'tasks', experience: 'staff', section: 'home' },
  { id: 'admin-teachers', page: 'admin.teachers', href: '/admin/teachers', label: 'المدرسون', iconName: 'teachers', experience: 'admin', section: 'teachers' },
  { id: 'admin-students', page: 'staff.students', href: '/teacher/students', label: 'الطلاب', iconName: 'students', experience: ['admin', 'staff'], section: 'students' },
  { id: 'registrations', page: 'staff.registrations', href: '/teacher/registrations', label: 'طلبات التسجيل', iconName: 'students', experience: ['admin', 'staff'], section: 'students' },
  { id: 'admin-credentials', page: 'staff.credentials', href: '/teacher/credentials', label: 'أكواد الدخول والأجهزة', iconName: 'credentials', experience: ['admin', 'staff'], section: 'students' },
  { id: 'admin-capacity', page: 'admin.capacity', href: '/admin/capacity', label: 'السعة', iconName: 'capacity', experience: 'admin', section: 'students' },
  { id: 'admin-courses', page: 'staff.courses', href: '/teacher/courses', label: 'المواد', iconName: 'courses', experience: ['admin', 'staff'], section: 'content' },
  { id: 'staff-meetings', page: 'staff.meetings', href: '/teacher/meetings', label: 'الحصص المباشرة', iconName: 'meetings', experience: ['admin', 'staff'], section: 'content' },
  { id: 'staff-media', page: 'staff.media', href: '/teacher/media', label: 'مكتبة الوسائط', iconName: 'media', experience: ['admin', 'staff'], section: 'content' },
  { id: 'staff-assignments', page: 'staff.assignments', href: '/teacher/assignments', label: 'الواجبات', iconName: 'assignments', experience: ['admin', 'staff'], section: 'assessments' },
  { id: 'staff-exams', page: 'staff.exams', href: '/teacher/exams', label: 'الاختبارات', iconName: 'exams', experience: ['admin', 'staff'], section: 'assessments' },
  { id: 'staff-grading', page: 'staff.grading', href: '/teacher/grading', label: 'التصحيح والنتائج', iconName: 'grading', experience: ['admin', 'staff'], section: 'assessments' },
  { id: 'staff-offline', page: 'staff.offline', href: '/staff/offline', label: 'حصص اليوم', iconName: 'today', experience: ['admin', 'staff'], section: 'offline' },
  { id: 'admin-attendance', page: 'staff.attendance', href: '/teacher/attendance', label: 'الحضور', iconName: 'attendance', experience: ['admin', 'staff'], section: 'offline' },
  { id: 'staff-sessions', page: 'staff.sessions', href: '/teacher/sessions', label: 'الحصص', iconName: 'sessions', experience: ['admin', 'staff'], section: 'offline' },
  { id: 'staff-schedule', page: 'staff.schedule', href: '/staff/schedule', label: 'الجدول الأسبوعي', iconName: 'schedule', experience: ['admin', 'staff'], section: 'offline' },
  { id: 'staff-classes', page: 'staff.classes', href: '/teacher/classes', label: 'الشعب', iconName: 'classes', experience: ['admin', 'staff'], section: 'offline' },
  { id: 'staff-offline-assessments', page: 'staff.offline.assessments', href: '/staff/offline/assessments', label: 'الواجبات والاختبارات الورقية', iconName: 'paper', experience: ['admin', 'staff'], section: 'offline' },
  { id: 'admin-branches', page: 'admin.branches', href: '/admin/branches', label: 'الفروع والقاعات', iconName: 'branches', experience: 'admin', section: 'offline' },
  { id: 'admin-payments', page: 'staff.payments', href: '/teacher/payments', label: 'مراجعة المدفوعات', iconName: 'receipts', experience: ['admin', 'staff'], section: 'finance' },
  { id: 'admin-packages', page: 'staff.packages', href: '/teacher/packages', label: 'الباقات', iconName: 'packages', experience: ['admin', 'staff'], section: 'finance' },
  { id: 'admin-payment-settings', page: 'admin.payment_settings', href: '/admin/payment-settings', label: 'وسائل الدفع', iconName: 'wallet', experience: 'admin', section: 'finance' },
  { id: 'staff-analytics', page: 'staff.analytics', href: '/teacher/analytics', label: 'التحليلات', iconName: 'analytics', experience: ['admin', 'staff'], section: 'follow-up' },
  { id: 'admin-reports', page: 'admin.reports', href: '/admin/reports', label: 'التقارير', iconName: 'reports', experience: 'admin', section: 'follow-up' },
  { id: 'staff-reports', page: 'staff.reports', href: '/teacher/reports', label: 'التقارير', iconName: 'reports', experience: 'staff', section: 'follow-up' },
  { id: 'announcements', page: 'staff.announcements', href: '/teacher/announcements', label: 'الإعلانات', iconName: 'announcements', experience: ['admin', 'staff'], section: 'follow-up' },
  { id: 'admin-users', page: 'admin.users', href: '/admin/users', label: 'المستخدمون', iconName: 'users', experience: 'admin', section: 'settings', tabGroup: 'team' },
  { id: 'admin-roles', page: 'admin.roles', href: '/admin/roles', label: 'الأدوار والصلاحيات', iconName: 'roles', experience: 'admin', section: 'settings', tabGroup: 'team' },
  { id: 'admin-settings', page: 'admin.settings', href: '/admin/settings', label: 'إعدادات المؤسسة', iconName: 'settings', experience: 'admin', section: 'settings', tabGroup: 'account' },
  { id: 'admin-academic-settings', page: 'admin.academic_settings', href: '/admin/academic-settings', label: 'الإعدادات الأكاديمية', iconName: 'tasks', experience: 'admin', section: 'settings', tabGroup: 'account' },
  { id: 'admin-landing', page: 'admin.landing', href: '/admin/landing', label: 'صفحتي العامة', iconName: 'landing', experience: 'admin', section: 'settings', tabGroup: 'account' },
  { id: 'admin-integrations', page: 'admin.integrations', href: '/admin/integrations', label: 'التكاملات', iconName: 'integrations', experience: 'admin', section: 'settings', tabGroup: 'account' },
  { id: 'admin-waapi', page: 'admin.waapi', href: '/admin/waapi', label: 'ربط واتساب (WAAPI)', iconName: 'integrations', experience: 'admin', section: 'settings', tabGroup: 'account' },
  { id: 'admin-audit', page: 'admin.audit', href: '/admin/audit', label: 'سجل التدقيق', iconName: 'audit', experience: 'admin', section: 'settings', tabGroup: 'account' },
  { id: 'admin-plan', page: 'admin.plan', href: '/admin/plan', label: 'خطة المنصة والفواتير', iconName: 'receipts', experience: 'admin', section: 'settings', tabGroup: 'account' },
  { id: 'staff-profile', page: 'staff.profile', href: '/teacher/profile', label: 'ملفي العام', iconName: 'profile', experience: ['admin', 'staff'], section: 'user-menu' },

  // Student
  { id: 'student-dashboard', page: 'student.dashboard', href: '/student/dashboard', label: 'الرئيسية', iconName: 'home', experience: 'student', section: 'home' },
  { id: 'student-courses', page: 'student.courses', href: '/student/courses', label: 'موادي', iconName: 'courses', experience: 'student', section: 'my-courses' },
  { id: 'student-meetings', page: 'student.meetings', href: '/student/meetings', label: 'الحصص المباشرة', iconName: 'meetings', experience: 'student', section: 'my-courses' },
  { id: 'student-assignments', page: 'student.assignments', href: '/student/assignments', label: 'واجباتي', iconName: 'assignments', experience: 'student', section: 'my-assessments', covers: ['student.model_answers'] },
  { id: 'student-exams', page: 'student.exams', href: '/student/exams', label: 'اختباراتي', iconName: 'exams', experience: 'student', section: 'my-assessments' },
  { id: 'student-grades', page: 'student.grades', href: '/student/grades', label: 'درجاتي وشهاداتي', iconName: 'grades', experience: 'student', section: 'my-assessments' },
  { id: 'student-attendance', page: 'student.attendance', href: '/student/attendance', label: 'سجل الحضور', iconName: 'attendance', experience: 'student', section: 'my-attendance' },
  { id: 'student-card', page: 'student.card', href: '/student/card', label: 'بطاقتي الرقمية', iconName: 'card', experience: 'student', section: 'my-attendance' },
  { id: 'student-plans', page: 'student.plans', href: '/student/plans', label: 'باقات الاشتراك', iconName: 'packages', experience: 'student', section: 'my-payments' },
  { id: 'student-subscriptions', page: 'student.subscriptions', href: '/student/subscriptions', label: 'اشتراكاتي', iconName: 'subscriptions', experience: 'student', section: 'my-payments' },
  { id: 'student-payments', page: 'student.payments', href: '/student/payments', label: 'مدفوعاتي', iconName: 'wallet', experience: 'student', section: 'my-payments' },
  { id: 'student-instalments', page: 'student.instalments', href: '/student/instalments', label: 'أقساطي', iconName: 'receipts', experience: 'student', section: 'my-payments' },
  { id: 'student-profile', page: 'student.profile', href: '/student/profile', label: 'ملفي وجهازي', iconName: 'profile', experience: 'student', section: 'user-menu' },

  // Parent
  { id: 'parent-dashboard', page: 'parent.dashboard', href: '/parent/dashboard', label: 'ملخص عيالي', iconName: 'home', experience: 'parent', section: 'parent-home' },
  { id: 'parent-children', page: 'parent.children', href: '/parent/children', label: 'درجات عيالي', iconName: 'grades', experience: 'parent', section: 'children' },
  { id: 'parent-reports', page: 'parent.reports', href: '/parent/reports', label: 'تقارير عيالي', iconName: 'reports', experience: 'parent', section: 'children-reports' },

  // Platform console (only inside /platform)
  { id: 'platform-dashboard', page: 'platform.dashboard', href: '/platform/dashboard', label: 'نظرة عامة', iconName: 'dashboard', experience: 'admin', section: 'platform-home', area: 'platform' },
  { id: 'platform-tenants', page: 'platform.tenants', href: '/platform/tenants', label: 'المؤسسات التعليمية', iconName: 'branches', experience: 'admin', section: 'platform-tenants', area: 'platform' },
  { id: 'platform-applications', page: 'platform.applications', href: '/platform/applications', label: 'طلبات تسجيل المؤسسات', iconName: 'students', experience: 'admin', section: 'platform-tenants', area: 'platform' },
  { id: 'platform-capacity', page: 'platform.capacity', href: '/platform/capacity', label: 'السعة وطلبات الزيادة', iconName: 'capacity', experience: 'admin', section: 'platform-tenants', area: 'platform' },
  { id: 'platform-access', page: 'platform.access', href: '/platform/access', label: 'الصفحات والصلاحيات', iconName: 'roles', experience: 'admin', section: 'platform-access', area: 'platform' },
  { id: 'platform-plans', page: 'platform.plans', href: '/platform/plans', label: 'خطط وفواتير المنصة', iconName: 'receipts', experience: 'admin', section: 'platform-finance', area: 'platform' },
  { id: 'platform-payments', page: 'platform.payments', href: '/platform/payments', label: 'مراجعة المدفوعات', iconName: 'finance', experience: 'admin', section: 'platform-finance', area: 'platform' },
  { id: 'platform-support-sessions', page: 'platform.support_sessions', href: '/platform/support-sessions', label: 'جلسات الدعم الفني', iconName: 'support', experience: 'admin', section: 'platform-support', area: 'platform' },
  { id: 'platform-audit', page: 'platform.audit', href: '/platform/audit', label: 'سجل التدقيق العام', iconName: 'audit', experience: 'admin', section: 'platform-support', area: 'platform' },
  { id: 'platform-settings', page: 'platform.settings', href: '/platform/settings', label: 'إعدادات المنصة والرسائل', iconName: 'settings', experience: 'admin', section: 'platform-settings', area: 'platform' },
  { id: 'platform-storage', page: 'platform.storage', href: '/platform/storage', label: 'تخزين الفيديوهات (Google Drive)', iconName: 'media', experience: 'admin', section: 'platform-settings', area: 'platform' },
  { id: 'platform-waapi', page: 'platform.waapi', href: '/platform/waapi', label: 'رسائل واتساب (WAAPI)', iconName: 'integrations', experience: 'admin', section: 'platform-settings', area: 'platform' },
];

// ---------------------------------------------------------------------------
// What one person sees
// ---------------------------------------------------------------------------

export interface NavContext extends AccessContext {
  experience: Experience;
  /** 'platform' inside /platform, otherwise 'tenant' */
  area?: 'tenant' | 'platform';
  /** OD-32: how the student studies; an offline one has no online pages. */
  studyMode?: 'online' | 'offline' | 'both';
  /** `tenant.profile.learner_profile`: adult learners sign up by themselves, so there are no requests to review. */
  learnerProfile?: string;
  /** The account has a staff profile, so it has a public profile page to edit. */
  staffProfile?: boolean;
}

/** OD-52: works only with the students given to them and has no courses: the follow-up page is their home. */
export function worksFromFollowUp(permissions: AccessContext['permissions']): boolean {
  return permissions['students.view'] === 'assigned' && !('courses.view' in permissions) && 'grades.view' in permissions;
}

/** Pages that would only repeat what the follow-up page shows. */
const REPEATED_BY_FOLLOW_UP = ['staff-dashboard', 'staff-classes', 'staff-sessions', 'staff-schedule', 'admin-students', 'staff-profile'];
const ONLINE_STUDY = ['student-courses', 'student-meetings', 'student-exams', 'student-assignments'];

const NO_PLACE = 1000;
const placeOf = (item: NavItem, access: SessionAccess | null | undefined) => access?.order[item.page] ?? NO_PLACE;

/** The pages open to one person, with the names and order the super admin chose. */
function openItems(ctx: NavContext): NavItem[] {
  const { experience, area = 'tenant', access } = ctx;
  const followUp = area === 'tenant' && experience === 'staff' && worksFromFollowUp(ctx.permissions);

  const items = NAVIGATION_REGISTRY.filter((item) => {
    if ((item.area === 'platform') !== (area === 'platform')) return false;
    if (![item.experience].flat().includes(experience)) return false;
    if (followUp ? REPEATED_BY_FOLLOW_UP.includes(item.id) : item.id === 'admin-assistant') return false;
    if (experience === 'student' && ctx.studyMode === 'offline' && ONLINE_STUDY.includes(item.id)) return false;
    if (item.id === 'registrations' && ctx.learnerProfile === 'adult') return false;
    if (item.id === 'staff-profile' && experience === 'admin' && !ctx.staffProfile) return false;
    return pageAccess(item.page, ctx).open;
  }).map((item) => (access?.labels[item.page] ? { ...item, label: access.labels[item.page] } : item));

  // Stable: pages without a chosen place keep the registry's order, after the ones that have it.
  return items.sort((a, b) => placeOf(a, access) - placeOf(b, access));
}

/** A section as one person sees it: never empty. */
export interface OpenSection {
  id: string;
  /** The section's name, or its only page's. */
  label: string;
  iconName: string;
  /** The first open page. */
  href: string;
  items: NavItem[];
  section: NavSection;
}

/** The sidebar of one person. */
export function navSections(ctx: NavContext): OpenSection[] {
  const { access } = ctx;
  const items = openItems(ctx);
  const place = (s: OpenSection) => Math.min(...s.items.map((i) => placeOf(i, access)));

  return NAV_SECTIONS.flatMap((section): OpenSection[] => {
    const own = items.filter((i) => i.section === section.id);
    if (own.length === 0) return [];
    const named = section.namedBy ? access?.labels[section.namedBy] : undefined;
    const single = own.length === 1 && !section.home;
    return [{ id: section.id, label: single ? own[0].label : (named ?? section.label), iconName: section.iconName, href: own[0].href, items: own, section }];
  }).sort((a, b) => place(a) - place(b));
}

/** Pages opened from the user menu (own profile). */
export function userMenuItems(ctx: NavContext): NavItem[] {
  return openItems(ctx).filter((i) => i.section === USER_MENU);
}

/** Every open page one by one, in menu order: quick navigation and the employee preview. */
export function filterNavItems(ctx: NavContext): NavItem[] {
  return [...navSections(ctx).flatMap((s) => s.items), ...userMenuItems(ctx)];
}

/** The section's name beside a page in a flat list. */
export function sectionLabel(sectionId: string, sections: OpenSection[] = []): string {
  if (sectionId === USER_MENU) return 'حسابي';
  const open = sections.find((s) => s.id === sectionId);
  const section = NAV_SECTIONS.find((s) => s.id === sectionId);
  return (open && open.items.length > 1 ? open.label : section?.label) ?? '';
}

/** The phone's bottom bar: at most 4 sections, in menu order. */
export function phoneSections(sections: OpenSection[], max = 4): OpenSection[] {
  const rank = (s: OpenSection) => s.section.phone ?? 100 + sections.indexOf(s);
  const chosen = [...sections].sort((a, b) => rank(a) - rank(b)).slice(0, max);
  return sections.filter((s) => chosen.includes(s));
}

// ---------------------------------------------------------------------------
// Where the person is
// ---------------------------------------------------------------------------

export interface ActiveNav {
  /** The one section marked in the menu. */
  section: string | null;
  /** The marked tab; null when the open page is not one of the section's open tabs. */
  item: string | null;
  /** False when the page belongs to no open section and home is marked instead. */
  inside: boolean;
}

/** The menu entry of an address: the page itself, then its parents in the access registry, then the nearest address above it. */
function itemForPath(pathname: string, ctx: Pick<NavContext, 'experience' | 'area'>): NavItem | undefined {
  const isOwn = (i: NavItem) => [i.experience].flat().includes(ctx.experience);
  // The same page can be listed once per experience: the person's own first.
  const items = NAVIGATION_REGISTRY.filter((i) => (i.area === 'platform') === (ctx.area === 'platform')).sort((a, b) => Number(isOwn(b)) - Number(isOwn(a)));

  for (let key = pageForPath(pathname); key; key = ACCESS_PAGES[key]?.parent ?? null) {
    const page = key;
    const found = items.find((i) => i.page === page || i.covers?.includes(page));
    if (found) return found;
  }
  // Old addresses that only redirect have no parent. Home pages are left out: `/admin` is above every admin page.
  const homes = NAV_SECTIONS.filter((s) => s.home).map((s) => s.id);
  return items.filter((i) => !homes.includes(i.section) && pathname.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
}

/** Exactly one section is active while the person has any, also on a page outside the menu (then it is home). */
export function activeNav(pathname: string, sections: OpenSection[], ctx: Pick<NavContext, 'experience' | 'area'>): ActiveNav {
  const item = itemForPath(pathname, ctx);
  const section = sections.find((s) => s.id === item?.section);
  if (!item || !section) {
    return { section: (sections.find((s) => s.section.home) ?? sections[0])?.id ?? null, item: null, inside: false };
  }
  // Two entries can share an address (the staff home and the follow-up page).
  const tab = section.items.find((i) => i.id === item.id) ?? section.items.find((i) => i.href === item.href);
  return { section: section.id, item: tab?.id ?? null, inside: true };
}

/** The section whose tab bar shows on this page; null when there is nothing to switch to. */
export function tabbedSection(sections: OpenSection[], active: ActiveNav): OpenSection | null {
  const section = active.inside ? sections.find((s) => s.id === active.section) : undefined;
  if (!section || section.section.home) return null;
  // On a page that is closed to them, the pages beside it still show.
  return section.items.length > 1 || active.item === null ? section : null;
}

/** Waiting work per page key; a section shows the sum of its open tabs. */
export type NavCounts = Record<string, number>;

export function sectionCount(section: OpenSection, counts: NavCounts): number {
  return section.items.reduce((sum, i) => sum + (counts[i.page] ?? 0), 0);
}
