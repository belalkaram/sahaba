/** DAC-5 + DAC-8: which pages open, why not, and the super admin's draft. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, describe } from 'node:test';
import assert from 'node:assert';
import { ACCESS_PAGES } from '../src/config/access-registry.generated.ts';
import { explainPage, pageAccess, pageForPath } from '../src/lib/access.ts';
import { changeOf, draftSize, EMPTY_DRAFT, switchPage, toChangeSet, viewPages, withChange } from '../src/features/platform/access/draft.ts';
import type { RegistryPage, ScopeState } from '../src/features/platform/access/api.ts';

const access = (part: object) => ({ version: 'v', closed: {}, hidden: [], labels: {}, order: {}, ...part });

describe('finding the page of an address', () => {
  test('a fixed address wins over one with an id', () => {
    assert.strictEqual(pageForPath('/admin/users/new'), 'admin.users.new');
    assert.notStrictEqual(pageForPath('/admin/users/9b1c'), 'admin.users.new');
    assert.strictEqual(ACCESS_PAGES[pageForPath('/admin/users/9b1c')!].path, '/admin/users/[id]');
    assert.strictEqual(pageForPath('/nowhere/at/all'), null);
  });
  test('every registered page is found by its own address', () => {
    for (const [key, page] of Object.entries(ACCESS_PAGES)) assert.strictEqual(ACCESS_PAGES[pageForPath(page.path.replace(/\[[^\]]+\]/g, 'x1'))!]?.path, page.path, key);
  });
});

describe('may this page open?', () => {
  const ctx = { modules: ['core', 'online'], permissions: { 'courses.view': 'tenant' } };
  test('open, closed with its message, service off, hidden, no permission', () => {
    assert.deepStrictEqual(pageAccess('staff.courses', ctx), { open: true });
    const closed = pageAccess('staff.courses', { ...ctx, access: access({ closed: { 'staff.courses': { reason: 'platform', message: 'صيانة' } } }) });
    assert.ok(!closed.open && closed.reason === 'closed' && closed.message === 'صيانة');
    const off = pageAccess('staff.courses', { ...ctx, modules: ['core'] });
    assert.ok(!off.open && off.reason === 'module');
    const hidden = pageAccess('staff.courses', { ...ctx, access: access({ hidden: ['staff.courses'] }) });
    assert.ok(!hidden.open && hidden.reason === 'hidden');
    const none = pageAccess('staff.courses', { ...ctx, permissions: {} });
    assert.ok(!none.open && none.reason === 'permission');
  });
  test('a page inside a hidden page is hidden too', () => {
    const [key, page] = Object.entries(ACCESS_PAGES).find(([, p]) => p.parent === 'staff.courses')!;
    const state = pageAccess(key, { modules: ['core', 'online', 'offline', 'assessment'], permissions: Object.fromEntries((page.view ?? []).map((p) => [p, 'tenant'])), access: access({ hidden: ['staff.courses'] }) });
    assert.ok(!state.open && state.reason === 'hidden');
  });
  test('the reason is a sentence, with the missing permission named', () => {
    assert.match(explainPage('staff.courses', { modules: ['online'], permissions: {} }, () => '«عرض المقررات»'), /عرض المقررات/);
  });
});

const page = (key: string, more: Partial<RegistryPage> = {}): RegistryPage => ({ key, label: key, path: `/${key}`, portals: ['staff'], module: 'core', parent: null, locked: false, redirect: false, requires: [], requires_any: [], dependents: [], ...more });
const pages = [page('home', { locked: true }), page('courses', { module: 'online' }), page('lesson', { module: 'online', parent: 'courses' }), page('grading', { requires_any: [['exams', 'homework']] }), page('exams'), page('homework'), page('payments', { requires: ['exams'] })];
const state = (more: Partial<ScopeState> = {}): ScopeState => ({
  scope: 'platform', scope_key: '*', name: 'x', tenant_type: null, version: 1, rules: {}, closed_permissions: [], labels: {}, order: {}, gate_mode: 'enforce',
  pages: pages.map((p) => ({ key: p.key, open: true, reason: null, by: null, message: null, until: null })),
  modules: [{ key: 'online', enabled: null, open: true, closed_by: null, allowed: true }], ...more,
});

describe('the super admin\'s draft', () => {
  test('closing a page closes what depends on it; one of two alternatives is enough', () => {
    let d = switchPage(state(), EMPTY_DRAFT, 'exams', false);
    let v = viewPages(pages, state(), d);
    assert.ok(!v.exams.open && !v.payments.open && v.payments.source === 'needs' && v.payments.by === 'exams');
    assert.ok(v.grading.open, 'homework is still open');
    d = switchPage(state(), d, 'homework', false);
    v = viewPages(pages, state(), d);
    assert.ok(!v.grading.open && v.home.open);
  });

  test('switching back leaves nothing to save', () => {
    const d = switchPage(state(), switchPage(state(), EMPTY_DRAFT, 'exams', false), 'exams', true);
    assert.strictEqual(draftSize(d), 0);
    assert.deepStrictEqual(toChangeSet(d), {});
  });

  test('a service that is off closes its pages', () => {
    const v = viewPages(pages, state(), withChange(state(), EMPTY_DRAFT, { section: 'modules', key: 'online', state: 'closed' }));
    assert.ok(!v.courses.open && v.courses.source === 'module' && !v.lesson.open);
  });

  test('closed for the type: one tenant may open it; closed for the platform: nobody may', () => {
    const at = (reason: string) => state({ scope: 'tenant', scope_key: 't', pages: state().pages.map((p) => (p.key === 'exams' ? { ...p, open: false, reason } : p)) });
    const byType = switchPage(at('type'), EMPTY_DRAFT, 'exams', true);
    assert.strictEqual(changeOf(byType, 'pages', 'exams')?.state, 'open');
    assert.ok(viewPages(pages, at('type'), byType).exams.open);
    assert.ok(!viewPages(pages, at('platform'), switchPage(at('platform'), EMPTY_DRAFT, 'exams', true)).exams.open);
  });

  test('a closure planned for later leaves the page open now', () => {
    const from = new Date(Date.now() + 3_600_000).toISOString();
    const v = viewPages(pages, state(), withChange(state(), EMPTY_DRAFT, { section: 'pages', key: 'exams', state: 'closed', from }));
    assert.ok(v.exams.open && v.exams.scheduled);
  });
});

describe('access is never decided by a name (DAC-8)', () => {
  const SRC = fileURLToPath(new URL('../src', import.meta.url));
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : []; });
  const NAMES = 'owner|center_admin|branch_manager|teacher|assistant|content_creator|individual_teacher|organization';

  test('the menu and the page rules name no role and no tenant type', () => {
    for (const f of ['config/navigation-registry.ts', 'lib/access.ts', 'components/guards/page-guard.tsx', 'hooks/useCan.ts', 'components/guards/Can.tsx']) {
      assert.doesNotMatch(readFileSync(join(SRC, f), 'utf8'), new RegExp(`['"](${NAMES})['"]|staff_type|tenant\\??\\.type`), f);
    }
  });

  test('no screen compares the signed-in person\'s role', () => {
    const rule = new RegExp(`(session|me|auth)\\??\\.(user\\.)?roles\\??\\.(some|includes|find)`);
    // The owner may give everything; anyone else only what they hold. The API decides again (RoleGrantGuard).
    const allowed = ['features/access/lib/use-access-context.ts'];
    const found = files(SRC).filter((f) => rule.test(readFileSync(f, 'utf8'))).map((f) => f.slice(SRC.length + 1).replaceAll('\\', '/')).filter((f) => !allowed.includes(f));
    assert.deepStrictEqual(found, []);
  });

  test('every permission asked for in the web exists in the API', () => {
    const php = readFileSync(new URL('../../api/config/authorization.php', import.meta.url), 'utf8') + readFileSync(new URL('../../api/config/platform_authorization.php', import.meta.url), 'utf8');
    const unknown = files(SRC).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/(?:useCan\(|usePlatformCan\(|permission=|permission=\{)\[?((?:['"][a-z_.]+['"](?:,\s*)?)+)/g)].flatMap((m) => [...m[1].matchAll(/['"]([a-z_.]+)['"]/g)].map((x) => x[1])).filter((n) => !php.includes(`'${n}'`)).map((n) => `${f.slice(SRC.length)}: ${n}`));
    assert.deepStrictEqual(unknown, []);
  });
});
