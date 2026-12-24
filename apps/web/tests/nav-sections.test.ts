/** The menu's sections: what shows, under which name, in which order, and which one is marked. */

import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  activeNav, filterNavItems, NAV_SECTIONS, NAVIGATION_REGISTRY, navSections, phoneSections, sectionCount, sectionLabel, tabbedSection, USER_MENU, type NavContext,
} from '../src/config/navigation-registry.ts';
import { ACCESS_PAGES } from '../src/config/access-registry.generated.ts';

const MODULES = ['core', 'online', 'offline', 'assessment', 'billing', 'analytics', 'credentials', 'parents'];
const EVERYTHING = Object.fromEntries(Object.values(ACCESS_PAGES).flatMap((p) => p.view ?? []).map((name) => [name, 'tenant'])) as NavContext['permissions'];
const ctx = (extra: Partial<NavContext> = {}): NavContext => ({ experience: 'admin', modules: MODULES, permissions: EVERYTHING, staffProfile: true, ...extra });
const access = (extra: object) => ({ version: 'a', closed: {}, hidden: [], labels: {}, order: {}, ...extra });
const closed = (...pages: string[]) => access({ closed: Object.fromEntries(pages.map((p) => [p, { reason: 'tenant' }])) });
const pagesOf = (section: string) => NAVIGATION_REGISTRY.filter((i) => i.section === section).map((i) => i.page);
const ids = (c: NavContext) => navSections(c).map((s) => s.id);

const EVERYONE: Record<string, NavContext> = {
  admin: ctx(),
  staff: ctx({ experience: 'staff' }),
  student: ctx({ experience: 'student' }),
  parent: ctx({ experience: 'parent' }),
  platform: ctx({ area: 'platform' }),
};

describe('menu sections', () => {
  test('every page of the menu is in a known section, and every labelled row of tabs is one of its section', () => {
    for (const item of NAVIGATION_REGISTRY) {
      if (item.section === USER_MENU) continue;
      const section = NAV_SECTIONS.find((s) => s.id === item.section);
      assert.ok(section, `${item.id}: ${item.section}`);
      if (section.tabGroups) assert.ok(section.tabGroups.some((g) => g.id === item.tabGroup), `${item.id} would be in no row`);
      else assert.strictEqual(item.tabGroup, undefined, item.id);
    }
    for (const s of NAV_SECTIONS) assert.ok(pagesOf(s.id).length > 0, `${s.id} is never used`);
  });

  test('one name everywhere: the menu calls a page what the access registry calls it', () => {
    for (const item of NAVIGATION_REGISTRY) assert.strictEqual(item.label, ACCESS_PAGES[item.page].label, item.id);
  });

  test('all its pages closed: the section is gone', () => {
    assert.ok(ids(ctx()).includes('offline'));
    assert.ok(!ids(ctx({ access: closed(...pagesOf('offline')) })).includes('offline'));
    assert.ok(!ids(ctx({ modules: ['core', 'online'] })).includes('offline'));
  });

  test('one page open: a direct link with that page\'s name, and no tab bar', () => {
    const c = ctx({ access: closed(...pagesOf('finance').filter((p) => p !== 'staff.packages')) });
    const finance = navSections(c).find((s) => s.id === 'finance')!;
    assert.strictEqual(finance.label, 'الباقات');
    assert.strictEqual(finance.href, '/teacher/packages');
    assert.strictEqual(tabbedSection(navSections(c), activeNav('/teacher/packages', navSections(c), c)), null);
  });

  test('the super admin\'s order moves tabs, and a section follows its first moved tab; otherwise ours stays', () => {
    const plain = ids(ctx());
    assert.deepStrictEqual(plain, NAV_SECTIONS.map((s) => s.id).filter((id) => plain.includes(id)));

    const moved = navSections(ctx({ access: access({ order: { 'staff.packages': 1 }, labels: { 'staff.packages': 'العروض' } }) }));
    assert.strictEqual(moved[0].id, 'finance');
    assert.strictEqual(moved[0].items[0].label, 'العروض');
    assert.deepStrictEqual(moved.slice(1).map((s) => s.id), plain.filter((id) => id !== 'finance'));
  });

  test('a page named for the account names its section too', () => {
    const named = navSections(ctx({ access: access({ labels: { 'admin.settings': 'إعداداتي' } }) }));
    assert.strictEqual(named.find((s) => s.id === 'settings')?.label, 'إعداداتي');
    assert.strictEqual(sectionLabel('settings', named), 'إعداداتي');
  });

  test('the phone bar has at most four places, home always among them', () => {
    for (const [who, c] of Object.entries(EVERYONE)) {
      const bar = phoneSections(navSections(c));
      assert.ok(bar.length <= 4, who);
      assert.ok(bar.some((s) => s.section.home), who);
    }
  });

  test('a section\'s badge is the sum of its open tabs only', () => {
    const counts = { 'staff.registrations': 3, 'staff.credentials': 2, 'staff.payments': 9 };
    const students = (c: NavContext) => sectionCount(navSections(c).find((s) => s.id === 'students')!, counts);
    assert.strictEqual(students(ctx()), 5);
    assert.strictEqual(students(ctx({ access: closed('staff.registrations') })), 2);
  });

  test('the flat list has every open page once', () => {
    for (const [who, c] of Object.entries(EVERYONE)) {
      const list = filterNavItems(c).map((i) => i.id);
      assert.strictEqual(new Set(list).size, list.length, who);
    }
  });
});

describe('where the person is', () => {
  const PORTAL: Record<string, string> = { admin: 'admin', staff: 'staff', student: 'student', parent: 'parent', platform: 'platform' };

  test('exactly one section is marked on every page of the registry', () => {
    for (const [who, c] of Object.entries(EVERYONE)) {
      const sections = navSections(c);
      for (const [key, page] of Object.entries(ACCESS_PAGES)) {
        if (!page.portals.includes(PORTAL[who] as never)) continue;
        const path = page.path.replace(/\[[^\]]+\]/g, 'x1');
        const active = activeNav(path, sections, c);
        assert.strictEqual(sections.filter((s) => s.id === active.section).length, 1, `${who}: ${key} ${path}`);
      }
    }
  });

  test('a page inside another keeps its section and tab marked', () => {
    const c = EVERYONE.admin;
    const at = (path: string) => activeNav(path, navSections(c), c);
    assert.deepStrictEqual(at('/teacher/courses/x1'), { section: 'content', item: 'admin-courses', inside: true });
    assert.deepStrictEqual(at('/teacher/students/x1'), { section: 'students', item: 'admin-students', inside: true });
    assert.deepStrictEqual(at('/admin/users/new'), { section: 'settings', item: 'admin-users', inside: true });
    assert.strictEqual(at('/staff/attendance/scan/x1').section, 'offline');
  });

  test('a page outside the menu marks home and shows no tabs', () => {
    const c = EVERYONE.admin;
    const active = activeNav('/notifications', navSections(c), c);
    assert.deepStrictEqual(active, { section: 'home', item: null, inside: false });
    assert.strictEqual(tabbedSection(navSections(c), active), null);
  });

  test('on a closed page the pages beside it still show', () => {
    const c = ctx({ access: closed('staff.attendance') });
    const sections = navSections(c);
    const active = activeNav('/teacher/attendance', sections, c);
    assert.deepStrictEqual(active, { section: 'offline', item: null, inside: true });
    assert.ok(!tabbedSection(sections, active)!.items.some((i) => i.page === 'staff.attendance'));
  });
});
