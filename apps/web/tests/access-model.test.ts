/**
 * R1B — Frontend Access Model & Navigation Registry Test Suite
 * Executed with Node.js 24 native test runner:
 * node --experimental-strip-types --test apps/web/tests/access-model.test.ts
 */

import { test, describe } from 'node:test';
import assert from 'node:assert';
// @ts-ignore - Node 24 native test runner requires .ts extension for ESM resolution
import { filterNavItems, NAVIGATION_REGISTRY } from '../src/config/navigation-registry.ts';
// @ts-ignore
import { ACCESS_PAGES } from '../src/config/access-registry.generated.ts';
// @ts-ignore
import { tenantWording } from '../src/lib/tenant-wording.ts';
// @ts-ignore
import type { PermissionsMap, AuthSession } from '../src/types/auth.ts';

type Extra = Partial<Parameters<typeof filterNavItems>[0]>;
const nav = (experience: 'admin' | 'staff' | 'student' | 'parent', modules: string[], permissions: Record<string, string>, extra: Extra = {}) =>
  filterNavItems({ experience, modules, permissions, ...extra });

describe('NavigationRegistry Filtering', () => {
  test('G-7: the parent portal items follow the parents module', () => {
    assert.ok(!nav('parent', ['online', 'offline'], {}).some((i) => i.id === 'parent-dashboard'));
    assert.ok(nav('parent', ['parents'], {}).some((i) => i.id === 'parent-dashboard'));
  });

  test('G-1/G-9: an offline-only academy (modules from tenant_profiles) hides online items and keeps offline ones', () => {
    const offlineOnly = ['core', 'billing', 'analytics', 'credentials', 'parents', 'offline'];
    const perms: PermissionsMap = { 'exams.view': 'tenant', 'courses.view': 'tenant', 'attendance.view': 'tenant', 'credentials.view': 'tenant' };
    const items = nav('staff', offlineOnly, perms).map((i) => i.id);
    assert.ok(!items.includes('staff-exams'), 'assessment is part of the online service');
    assert.ok(!items.includes('admin-courses'));
    assert.ok(items.includes('admin-attendance'));
    assert.ok(items.includes('admin-credentials'), 'codes belong to every academy (OD-38)');
  });

  test('G-1/G-9: an online academy shows exams once assessment is enabled', () => {
    const online = ['core', 'billing', 'analytics', 'credentials', 'parents', 'online', 'assessment'];
    const items = nav('staff', online, { 'exams.view': 'tenant' }).map((i) => i.id);
    assert.ok(items.includes('staff-exams'));
  });

  test('student experience only returns student navigation items', () => {
    const modules = ['online', 'offline', 'assessment', 'billing'];
    const permissions: PermissionsMap = {
      'courses.view': 'tenant',
      'attendance.view': 'self',
    };

    const items = nav('student', modules, permissions);

    assert.ok(items.length > 0, 'Should return student navigation items');
    for (const item of items) {
      assert.strictEqual(item.experience, 'student', `Item ${item.id} must be for student`);
      assert.ok(item.href.startsWith('/student/'), `Item ${item.id} href must start with /student/`);
    }
    assert.ok(items.some((i) => i.id === 'student-dashboard'), 'Includes student dashboard');
    assert.ok(items.some((i) => i.id === 'student-courses'), 'Includes student courses');
    assert.ok(!items.some((i) => i.id.startsWith('admin-')), 'Never includes admin items');
  });

  test('parent experience only returns parent navigation items', () => {
    const modules = ['online', 'offline', 'parents'];
    const permissions: PermissionsMap = {};

    const items = nav('parent', modules, permissions);

    assert.ok(items.length > 0, 'Should return parent navigation items');
    for (const item of items) {
      assert.strictEqual(item.experience, 'parent', `Item ${item.id} must be for parent`);
      assert.ok(item.href.startsWith('/parent/'), `Item ${item.id} href must start with /parent/`);
    }
    assert.ok(items.some((i) => i.id === 'parent-dashboard'));
    assert.ok(items.some((i) => i.id === 'parent-children'));
    assert.ok(!items.some((i) => i.id.startsWith('student-')));
  });

  test('module gating: hides navigation item when module is disabled in tenant', () => {
    const fullPermissions: PermissionsMap = {
      'courses.view': 'tenant',
      'attendance.view': 'tenant',
    };

    // Case 1: attendance module ENABLED
    const withAttendance = nav('staff', ['online', 'offline'], fullPermissions);
    assert.ok(withAttendance.some((i) => i.id === 'admin-attendance'), 'Shows attendance when module is enabled');

    // Case 2: attendance module DISABLED
    const withoutAttendance = nav('staff', ['online'], fullPermissions);
    assert.ok(!withoutAttendance.some((i) => i.id === 'admin-attendance'), 'Hides attendance when module is disabled');
  });

  test('permission gating: hides staff item when user lacks required permissions', () => {
    const modules = ['online', 'offline', 'billing'];

    // User has courses.view -> courses item appears
    const withPerms = nav('staff', modules, { 'courses.view': 'tenant' });
    assert.ok(withPerms.some((i) => i.id === 'admin-courses'));

    // User lacks both courses.view and courses.create -> courses item hidden
    const withoutPerms = nav('staff', modules, {});
    assert.ok(!withoutPerms.some((i) => i.id === 'admin-courses'));
  });

  test('who works only with the students given to them gets the follow-up page (OD-52), whatever the role is called', () => {
    const modules = ['online', 'offline', 'assessment', 'billing', 'credentials'];
    const perms: Record<string, string> = {
      'students.view': 'assigned', 'payments.view': 'assigned', 'payments.approve': 'assigned', 'classes.view': 'assigned', 'sessions.view': 'assigned',
      'attendance.view': 'assigned', 'attendance.scan': 'assigned', 'grades.view': 'assigned',
    };

    const ids = nav('staff', modules, perms).map((i) => i.id);
    assert.deepEqual([...ids].sort(), ['admin-assistant', 'admin-attendance', 'admin-payments']);

    // A teacher works with their own courses: the full menu, not the follow-up page.
    const teacher = nav('staff', modules, { ...perms, 'students.view': 'own', 'courses.view': 'own' }).map((i) => i.id);
    assert.ok(!teacher.includes('admin-assistant') && teacher.includes('admin-students') && teacher.includes('admin-courses'));
  });

  test('admin experience gets both admin-only and staff items', () => {
    const modules = ['online', 'offline', 'billing'];
    const allPerms: PermissionsMap = {
      'courses.view': 'tenant',
      'roles.view': 'tenant',
      'roles.create': 'tenant',
    };

    const adminItems = nav('admin', modules, allPerms);

    assert.ok(adminItems.some((i) => i.id === 'admin-dashboard'), 'Admin gets dashboard');
    assert.ok(adminItems.some((i) => i.id === 'admin-roles'), 'Admin gets role management');
  });

  test('staff experience does not get admin-only items like roles management', () => {
    const modules = ['online', 'offline'];
    const staffPerms: PermissionsMap = {
      'courses.view': 'tenant',
      'roles.view': 'tenant', // even if granted the permission, experience check excludes it
    };

    const staffItems = nav('staff', modules, staffPerms);
    assert.ok(!staffItems.some((i) => i.id === 'admin-roles'), 'Staff cannot see admin-roles');
  });

  test('names and order come from the session, not from the tenant type (DAC-8)', () => {
    const perms = { 'roles.view': 'tenant', 'branches.view': 'tenant', 'courses.view': 'tenant' };
    const plain = nav('admin', ['online', 'offline'], perms);
    assert.strictEqual(plain.find((i) => i.id === 'admin-branches')?.label, 'الفروع والقاعات');

    const access = { version: 'a', closed: {}, hidden: [], labels: { 'admin.branches': 'أماكن التدريس والقاعات' }, order: { 'admin.roles': 1 } };
    const named = nav('admin', ['online', 'offline'], perms, { access });
    assert.strictEqual(named.find((i) => i.id === 'admin-branches')?.label, 'أماكن التدريس والقاعات');
    assert.strictEqual(named[0].id, 'admin-roles');
    assert.strictEqual(named.length, plain.length);
  });

  test('a closed or hidden page leaves the menu; a core page stays', () => {
    const perms = { 'courses.view': 'tenant', 'roles.view': 'tenant', 'branches.view': 'tenant' };
    const access = { version: 'a', closed: { 'staff.courses': { reason: 'tenant' }, 'admin.dashboard': { reason: 'tenant' } }, hidden: ['admin.branches', 'admin.roles'], labels: {}, order: {} };
    const ids = nav('admin', ['online', 'offline'], perms, { access }).map((i) => i.id);
    assert.ok(!ids.includes('admin-courses') && !ids.includes('admin-branches'));
    assert.ok(ids.includes('admin-dashboard') && ids.includes('admin-roles'), 'a core page can be neither closed nor hidden');
  });

  test('OD-31: a service is its modules — online-only hides attendance, offline-only hides courses', () => {
    // Services are derived from the `online` / `offline` modules on the backend (Tenant::services), so the
    // module list alone decides; there is no separate services filter any more (G-9).
    const allPerms: PermissionsMap = { 'courses.view': 'tenant', 'attendance.view': 'tenant' };

    const onlineOnly = nav('staff', ['online', 'assessment'], allPerms);
    assert.ok(onlineOnly.some((i) => i.id === 'admin-courses'), 'Online tenant has courses');
    assert.ok(!onlineOnly.some((i) => i.id === 'admin-attendance'), 'Online tenant hides offline attendance');

    const offlineOnly = nav('staff', ['offline'], allPerms);
    assert.ok(!offlineOnly.some((i) => i.id === 'admin-courses'), 'Offline tenant hides online courses');
    assert.ok(offlineOnly.some((i) => i.id === 'admin-attendance'), 'Offline tenant has attendance');

    const both = nav('staff', ['online', 'offline'], allPerms);
    assert.ok(both.some((i) => i.id === 'admin-courses') && both.some((i) => i.id === 'admin-attendance'));
  });

  test('P6 / OD-4 / OD-29: attendance.scan permission grants access to attendance scanner navigation', () => {
    const modules = ['online', 'offline'];
    const assistantPerms: PermissionsMap = {
      'attendance.scan': 'assigned',
    };

    const items = nav('staff', modules, assistantPerms);
    assert.ok(items.some((i) => i.id === 'admin-attendance'), 'Assistant with attendance.scan sees attendance item');

    const withoutPerms = nav('staff', modules, {});
    assert.ok(!withoutPerms.some((i) => i.id === 'admin-attendance'), 'Staff without attendance permission cannot see attendance');
  });

  test('P8 / OD-32: offline student mode restricts online courses, meetings, exams and assignments', () => {
    const modules = ['online', 'offline', 'assessment', 'billing'];
    const studentPerms: PermissionsMap = {
      'courses.view': 'self',
      'attendance.view': 'self',
      'exams.view': 'self',
      'assignments.view': 'self',
      'grades.view': 'self',
    };

    // Both / normal student
    const bothStudent = nav('student', modules, studentPerms, { studyMode: 'both' });
    assert.ok(bothStudent.some((i) => i.id === 'student-courses'), 'Both student sees online courses');
    assert.ok(bothStudent.some((i) => i.id === 'student-attendance'), 'Both student sees attendance');
    assert.ok(bothStudent.some((i) => i.id === 'student-card'), 'Both student sees card');

    // Offline student
    const offlineStudent = nav('student', modules, studentPerms, { studyMode: 'offline' });
    assert.ok(!offlineStudent.some((i) => i.id === 'student-courses'), 'Offline student cannot see online courses');
    assert.ok(!offlineStudent.some((i) => i.id === 'student-meetings'), 'Offline student cannot see online meetings');
    assert.ok(!offlineStudent.some((i) => i.id === 'student-exams'), 'Offline student cannot see online exams');
    assert.ok(!offlineStudent.some((i) => i.id === 'student-assignments'), 'Offline student cannot see online assignments');
    assert.ok(offlineStudent.some((i) => i.id === 'student-attendance'), 'Offline student sees attendance');
    assert.ok(offlineStudent.some((i) => i.id === 'student-grades'), 'Offline student sees grades');
    assert.ok(offlineStudent.some((i) => i.id === 'student-card'), 'Offline student sees digital card');
  });
});

describe('Canonical AuthSession Contract Validation', () => {
  test('canonical AuthSession conforms to required schema', () => {
    const samplePayload: AuthSession = {
      user: {
        id: 'usr-123',
        name: 'أحمد محمود',
        email: 'ahmed@school.edu',
        phone: '+966501234567',
        status: 'active',
        roles: ['teacher'],
      },
      persona: 'staff',
      profiles: {
        student: null,
        staff: {
          id: 'stf-456',
          staff_type: 'teacher',
          branch_ids: ['br-1', 'br-2'],
        },
        parent: null,
      },
      roles: [{ name: 'teacher', label: 'معلم' }],
      permissions: {
        'courses.view': 'assigned',
        'attendance.scan': 'own',
      },
      tenant: {
        id: 'ten-789',
        slug: 'almustaqbal',
        name: 'مدارس المستقبل الأهلية',
        modules: ['online', 'offline'],
        auth_mode: 'password',
        branding: {
          logo_url: 'https://example.com/logo.png',
          primary_color: '#04c3c9',
        },
      },
      experience: 'staff',
      support_session: null,
      // Legacy compat aliases
      id: 'usr-123',
      name: 'أحمد محمود',
      email: 'ahmed@school.edu',
      phone: '+966501234567',
      type: 'staff',
      status: 'active',
      profile: {},
    };

    assert.strictEqual(samplePayload.experience, 'staff');
    assert.strictEqual(samplePayload.persona, 'staff');
    assert.strictEqual(samplePayload.profiles.staff?.staff_type, 'teacher');
    assert.deepStrictEqual(samplePayload.profiles.staff?.branch_ids, ['br-1', 'br-2']);
    assert.strictEqual(samplePayload.permissions['courses.view'], 'assigned');
    assert.strictEqual(samplePayload.permissions['attendance.scan'], 'own');
    assert.strictEqual(samplePayload.tenant.slug, 'almustaqbal');
    assert.strictEqual(samplePayload.support_session, null);
  });
});

describe('Registry stays in sync with the backend', () => {
  test('every nav item names a page of the registry, at the same address', () => {
    for (const item of NAVIGATION_REGISTRY) {
      // The follow-up page has its own entry but opens in the staff home (OD-52).
      assert.strictEqual(ACCESS_PAGES[item.page]?.path, item.id === 'admin-assistant' ? '/teacher/assistant' : item.href, item.id);
    }
  });

  test('platform console items never appear in a tenant sidebar', () => {
    const allPerms: PermissionsMap = { 'roles.view': 'tenant' };
    const tenantItems = nav('admin', ['online', 'offline'], allPerms);
    assert.ok(!tenantItems.some((i) => i.area === 'platform'));
    const platformItems = nav('admin', [], { 'plans.view': 'tenant' }, { area: 'platform' });
    assert.ok(platformItems.length > 0 && platformItems.every((i) => i.area === 'platform'));
    assert.ok(platformItems.some((i) => i.id === 'platform-plans'), 'super admin sees platform plans');
  });

  test('ADR-012 / SEG-9: a creator has no offline, parents, codes or registrations pages', () => {
    const perms = { 'courses.view': 'tenant', 'students.view': 'tenant', 'students.create': 'tenant', 'roles.view': 'tenant', 'platform_plan.view': 'tenant' };
    const ids = nav('admin', ['core', 'online', 'assessment', 'billing', 'analytics'], perms, { learnerProfile: 'adult' }).map((i) => i.id);
    for (const id of ['admin-attendance', 'admin-branches', 'admin-credentials', 'registrations', 'admin-assistant']) assert.ok(!ids.includes(id), id);
    assert.ok(ids.includes('admin-plan'));
    assert.ok(ids.includes('admin-roles'), 'OD-57: every kind of account manages its own staff');

    // Exams and assignments are the creator's option: with the module off, their pages and the grades page disappear.
    const learner = { 'exams.view': 'self', 'assignments.view': 'self', 'grades.view': 'self', 'courses.view': 'self' };
    const without = nav('student', ['core', 'online', 'billing'], learner).map((i) => i.id);
    for (const id of ['student-exams', 'student-assignments', 'student-grades']) assert.ok(!without.includes(id), id);
    assert.ok(nav('student', ['core', 'offline'], learner).some((i) => i.id === 'student-grades'), 'classroom scores are grades too');
  });

  test('tenantWording names a creator\'s learners «المشتركين» and everyone else\'s «الطلاب»', () => {
    assert.strictEqual(tenantWording({ type: 'content_creator' }).learners, 'المشتركين');
    assert.strictEqual(tenantWording({ type: 'content_creator' }).learner, 'مشترك');
    assert.strictEqual(tenantWording({ type: 'individual_teacher' }).learners, 'الطلاب');
    assert.strictEqual(tenantWording({ type: 'organization', organization_kind: 'center' }).usersPage, 'المستخدمين');
  });

  test('a creator\'s wording never shows school words, and a school\'s text is untouched', () => {
    const creator = tenantWording({ type: 'content_creator' });
    const school = tenantWording({ type: 'organization', organization_kind: 'center' });
    const samples = ['مدفوعات طلابك', 'سبب الرفض (يشوفه الطالب)', 'الحصص المباشرة', 'ادخل الحصة', 'شوف مقرراتي', 'المعلم المشرف:'];
    for (const s of samples) {
      const out = creator.t(s);
      assert.doesNotMatch(out, /طالب|طلاب|حصة|حصص|مقرر|معلم/, out);
      assert.strictEqual(school.t(s), s);
    }
    assert.strictEqual(creator.t('الحصص المباشرة'), 'البث المباشر');
    assert.strictEqual(creator.t('مدفوعات طلابك'), 'مدفوعات مشتركينك');
  });
});
