/**
 * DAC-7: the permission matrix. Every permission of the catalog has one place: a page, a row inside it (what it acts
 * on) and a column (view, add, edit, delete, or a named action). A permission nobody placed shows under «أخرى», so a
 * new one is never invisible.
 */

import { ACCESS_PAGES } from '../../../config/access-registry.generated.ts';
import { staffScopes, type PermissionItem } from '../../roles/lib/role-permissions.ts';

/** name => scope. An empty scope is a permission still waiting for the choice of its scope. */
export type Grants = Record<string, string>;

export type Verb = 'view' | 'create' | 'update' | 'delete' | 'special';
export const VERB_LABELS: Record<Exclude<Verb, 'special'>, string> = { view: 'عرض', create: 'إضافة', update: 'تعديل', delete: 'حذف' };

const VERBS: Record<string, Verb> = { view: 'view', create: 'create', upload: 'create', record: 'create', update: 'update', delete: 'delete', withdraw: 'delete', revoke: 'delete' };

/** First part of a permission's name -> its row label and page. */
const RESOURCES: Record<string, [label: string, page: string]> = {
  courses: ['المواد', 'staff.courses'],
  lessons: ['الدروس', 'staff.courses'],
  materials: ['مرفقات الدروس', 'staff.courses'],
  exams: ['الاختبارات', 'staff.exams'],
  question_bank: ['بنك الأسئلة', 'staff.exams'],
  assignments: ['الواجبات', 'staff.assignments'],
  grades: ['الدرجات', 'staff.grading'],
  meetings: ['الحصص المباشرة', 'staff.meetings'],
  media: ['الوسائط', 'staff.media'],
  students: ['الطلاب', 'staff.students'],
  enrollments: ['تسجيل الطلاب في المواد', 'staff.students'],
  registrations: ['طلبات التسجيل', 'staff.registrations'],
  teachers: ['المدرسون', 'admin.teachers'],
  classes: ['الشعب', 'staff.classes'],
  sessions: ['الحصص', 'staff.sessions'],
  homework_checks: ['متابعة الواجب في الحصة', 'staff.sessions'],
  offline_assessments: ['اختبارات الحصة', 'staff.sessions'],
  offline_scores: ['درجات الحصة', 'staff.sessions'],
  schedules: ['مواعيد الجدول', 'staff.schedule'],
  attendance: ['الحضور', 'staff.attendance'],
  announcements: ['الإعلانات', 'staff.announcements'],
  packages: ['الباقات', 'staff.packages'],
  payments: ['المدفوعات', 'staff.payments'],
  subscriptions: ['الاشتراكات', 'staff.payments'],
  entitlements: ['فتح المحتوى للطلاب', 'staff.payments'],
  credentials: ['الأكواد والأجهزة', 'staff.credentials'],
  analytics: ['التحليلات', 'staff.analytics'],
  reports: ['التقارير', 'staff.reports'],
  users: ['المستخدمون', 'admin.users'],
  staff: ['الموظفون', 'admin.users'],
  parents: ['أولياء الأمور', 'admin.users'],
  roles: ['الأدوار', 'admin.roles'],
  branches: ['الفروع', 'admin.branches'],
  classrooms: ['القاعات', 'admin.branches'],
  capacity: ['السعة', 'admin.capacity'],
  platform_plan: ['خطة المنصة', 'admin.plan'],
  audit: ['سجل التدقيق', 'admin.audit'],
  'settings.identity': ['بيانات المؤسسة', 'admin.settings'],
  'settings.academic': ['الإعدادات الأكاديمية', 'admin.academic_settings'],
  'settings.payment_methods': ['وسائل الدفع', 'admin.payment_settings'],
  'tenant.branding': ['الصفحة العامة', 'admin.landing'],
  'integrations.google': ['Google', 'admin.integrations'],
  'integrations.whatsapp': ['واتساب', 'admin.waapi'],
};

export const OTHER_PAGE = 'other';

export interface MatrixCell {
  permission: PermissionItem;
  verb: Verb;
}
export interface MatrixRow {
  id: string;
  label: string;
  cells: MatrixCell[];
}
export interface MatrixPage {
  key: string;
  label: string;
  rows: MatrixRow[];
}

export function verbOf(name: string): Verb {
  return VERBS[name.split('.')[1]] ?? 'special';
}

function resourceOf(name: string): string {
  return RESOURCES[name] ? name : name.split('.')[0];
}

export function buildMatrix(catalog: PermissionItem[]): MatrixPage[] {
  const pages = new Map<string, Map<string, MatrixRow>>();
  for (const permission of catalog) {
    const id = resourceOf(permission.name);
    const [label, page] = RESOURCES[id] ?? [id, OTHER_PAGE];
    const rows = pages.get(page) ?? new Map<string, MatrixRow>();
    const row = rows.get(id) ?? { id, label, cells: [] };
    row.cells.push({ permission, verb: verbOf(permission.name) });
    rows.set(id, row);
    pages.set(page, rows);
  }
  const order = Object.keys(ACCESS_PAGES);
  return [...pages]
    .sort(([a], [b]) => (a === OTHER_PAGE ? 1 : b === OTHER_PAGE ? -1 : order.indexOf(a) - order.indexOf(b)))
    .map(([key, rows]) => ({ key, label: ACCESS_PAGES[key]?.label ?? 'أخرى', rows: [...rows.values()] }));
}

/** Scopes a row offers: every scope that at least one of its permissions can take, narrowest first. */
export function rowScopes(row: MatrixRow): string[] {
  return ['own', 'assigned', 'branch', 'tenant'].filter((s) => row.cells.some((c) => staffScopes(c.permission).includes(s)));
}

/**
 * The scope one permission gets when its row is set to `scope`. A few cannot be that narrow (creating a course has no
 * "own"): they take the next wider one they allow.
 */
export function fitScope(permission: PermissionItem, scope: string): string {
  const order = ['own', 'assigned', 'branch', 'tenant'];
  const allowed = staffScopes(permission);
  return allowed.find((s) => order.indexOf(s) >= order.indexOf(scope)) ?? allowed[allowed.length - 1];
}

/** The scope a row shows: the one its permissions share, '' while one is waiting, null when nothing is on. */
export function rowScope(row: MatrixRow, grants: Grants): string | null | 'mixed' {
  const on = row.cells.filter((c) => c.permission.name in grants);
  if (on.length === 0) return null;
  if (on.some((c) => grants[c.permission.name] === '')) return '';
  const scope = rowScopes(row).find((s) => on.every((c) => grants[c.permission.name] === fitScope(c.permission, s)));
  return scope ?? 'mixed';
}

/** Switches one permission. Any action also needs seeing the thing, and without seeing it no action stays. */
export function toggle(row: MatrixRow, name: string, grants: Grants): Grants {
  const next = { ...grants };
  const cell = row.cells.find((c) => c.permission.name === name);
  if (!cell) return next;
  if (name in next) {
    delete next[name];
    if (cell.verb === 'view') for (const c of row.cells) delete next[c.permission.name];
    return next;
  }
  const scopes = rowScopes(row);
  const current = rowScope(row, grants);
  const scope = current && current !== 'mixed' ? current : scopes.length === 1 ? scopes[0] : '';
  const give = (c: MatrixCell) => {
    if (c.permission.name in next) return;
    const own = staffScopes(c.permission);
    next[c.permission.name] = scope === '' && own.length === 1 ? own[0] : scope === '' ? '' : fitScope(c.permission, scope);
  };
  give(cell);
  const view = row.cells.find((c) => c.verb === 'view');
  if (view) give(view);
  return next;
}

export function setRowScope(row: MatrixRow, scope: string, grants: Grants): Grants {
  const next = { ...grants };
  for (const c of row.cells) if (c.permission.name in next) next[c.permission.name] = fitScope(c.permission, scope);
  return next;
}

export function pendingCount(grants: Grants): number {
  return Object.values(grants).filter((s) => s === '').length;
}

export type Exceptions = Record<string, { effect: 'allow'; scope: string } | { effect: 'deny' }>;

/** What must be stored for one person so that their roles plus the exceptions give exactly `wanted`. */
export function exceptionsBetween(fromRoles: Grants, wanted: Grants): Exceptions {
  const out: Exceptions = {};
  for (const [name, scope] of Object.entries(wanted)) if (fromRoles[name] !== scope) out[name] = { effect: 'allow', scope };
  for (const name of Object.keys(fromRoles)) if (!(name in wanted)) out[name] = { effect: 'deny' };
  return out;
}

export function applyExceptions(fromRoles: Grants, exceptions: Exceptions | null | undefined): Grants {
  const next = { ...fromRoles };
  for (const [name, rule] of Object.entries(exceptions ?? {})) {
    if (rule.effect === 'allow') next[name] = rule.scope;
    else delete next[name];
  }
  return next;
}
