/**
 * DAC-1 (P5) + DAC-7: the permission matrix. A permission's scope is chosen by the user, never taken silently.
 */
import { readFileSync } from 'node:fs';
import { test, describe } from 'node:test';
import assert from 'node:assert';
import { scopeLabel, staffScopes, toPermissions } from '../src/features/roles/lib/role-permissions.ts';
import { applyExceptions, buildMatrix, exceptionsBetween, fitScope, OTHER_PAGE, pendingCount, rowScope, setRowScope, toggle } from '../src/features/access/lib/matrix.ts';

const item = (name: string, allowed_scopes: string[]) => ({ name, label: name, module: 'core', allowed_scopes });
const ALL = ['self', 'linked', 'own', 'assigned', 'branch', 'tenant'];
const catalog = [item('courses.view', ALL), item('courses.create', ['branch', 'tenant']), item('courses.update', ALL), item('courses.delete', ALL), item('courses.publish', ALL)];
const [page] = buildMatrix(catalog);
const [row] = page.rows;

describe('scopes', () => {
  test('student scopes are not offered to staff, and labels are Arabic', () => {
    assert.deepStrictEqual(staffScopes(item('x', ALL)), ['own', 'assigned', 'branch', 'tenant']);
    assert.deepStrictEqual(['own', 'assigned', 'branch', 'tenant'].map(scopeLabel), ['طلابه ومواده فقط', 'المسندين له', 'فرعه', 'المؤسسة كلها']);
  });

  test('a permission that cannot be that narrow takes the next wider scope', () => {
    assert.strictEqual(fitScope(catalog[1], 'own'), 'branch');
    assert.strictEqual(fitScope(catalog[2], 'own'), 'own');
  });
});

describe('switching a permission', () => {
  test('several scopes: it waits for the choice, and an action brings viewing with it', () => {
    const next = toggle(row, 'courses.update', {});
    assert.deepStrictEqual(next, { 'courses.update': '', 'courses.view': '' });
    assert.strictEqual(pendingCount(next), 2);
    assert.strictEqual(rowScope(row, next), '');
    assert.deepStrictEqual(setRowScope(row, 'own', next), { 'courses.update': 'own', 'courses.view': 'own' });
  });

  test('the next one follows the scope already chosen for the row', () => {
    const next = toggle(row, 'courses.create', { 'courses.view': 'own' });
    assert.deepStrictEqual(next, { 'courses.view': 'own', 'courses.create': 'branch' });
    assert.strictEqual(rowScope(row, next), 'own');
  });

  test('one possible scope is used directly', () => {
    const [p] = buildMatrix([item('roles.view', ['tenant'])]);
    assert.deepStrictEqual(toggle(p.rows[0], 'roles.view', {}), { 'roles.view': 'tenant' });
  });

  test('taking viewing away takes the actions with it; other rows are untouched', () => {
    assert.deepStrictEqual(toggle(row, 'courses.view', { 'courses.view': 'own', 'courses.delete': 'own', 'payments.view': 'branch' }), { 'payments.view': 'branch' });
  });

  test('different scopes in one row are shown as different, not flattened', () => {
    assert.strictEqual(rowScope(row, { 'courses.view': 'tenant', 'courses.update': 'own' }), 'mixed');
  });
});

describe('one person\'s exceptions', () => {
  const roles = { 'courses.view': 'own', 'courses.update': 'own' };
  test('only the difference from their roles is stored, and it gives back the same result', () => {
    const wanted = { 'courses.view': 'tenant', 'payments.view': 'branch' };
    const exceptions = exceptionsBetween(roles, wanted);
    assert.deepStrictEqual(exceptions, {
      'courses.view': { effect: 'allow', scope: 'tenant' },
      'payments.view': { effect: 'allow', scope: 'branch' },
      'courses.update': { effect: 'deny' },
    });
    assert.deepStrictEqual(applyExceptions(roles, exceptions), wanted);
    assert.deepStrictEqual(exceptionsBetween(roles, roles), {});
  });
});

describe('the real catalog', () => {
  const php = readFileSync(new URL('../../api/config/authorization.php', import.meta.url), 'utf8');
  const names = [...php.slice(php.indexOf("'permissions' =>")).matchAll(/^ {8}'([a-z_]+(?:\.[a-z_]+)+)' => \[/gm)].map((m) => m[1]);

  test('every permission has a place in the matrix, exactly once', () => {
    assert.ok(names.length > 80, String(names.length));
    const pages = buildMatrix(names.map((n) => item(n, ['tenant'])));
    assert.deepStrictEqual(pages.find((p) => p.key === OTHER_PAGE)?.rows ?? [], []);
    assert.deepStrictEqual(pages.flatMap((p) => p.rows.flatMap((r) => r.cells.map((c) => c.permission.name))).sort(), [...names].sort());
  });

  test('the catalog response is flattened with its scopes', () => {
    const [p] = toPermissions({ core: { 'users.view': { label: 'عرض', scopes: ['branch', 'tenant'] } } });
    assert.deepStrictEqual(p, { name: 'users.view', label: 'عرض', module: 'core', allowed_scopes: ['branch', 'tenant'] });
  });
});
