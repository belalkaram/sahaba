/**
 * DAC-1: the super admin's modules modal shows and sends exactly what the API enforces.
 */
import { readFileSync } from 'node:fs';
import { test, describe } from 'node:test';
import assert from 'node:assert';
// @ts-ignore - Node 24 native test runner requires .ts extension for ESM resolution
import { enabledModules, initialModules, moduleAvailability } from '../src/features/platform/lib/tenant-modules.ts';

const mod = (key: string, extra: { locked?: boolean; disallowed_types?: string[] } = {}) => ({
  key,
  label: key,
  description: '',
  locked: false,
  disallowed_types: [] as string[],
  ...extra,
});

const catalog = [
  mod('core', { locked: true }),
  mod('online'),
  mod('offline', { disallowed_types: ['content_creator'] }),
  mod('assessment'),
  mod('parents', { disallowed_types: ['content_creator'] }),
];
const row = (feature_key: string, enabled: boolean) => ({ feature_key, enabled });

describe('initialModules', () => {
  test('a known module without a row is on, like Tenant::hasFeature', () => {
    assert.deepStrictEqual(initialModules(catalog, { type: 'organization', features: null }), ['core', 'online', 'offline', 'assessment', 'parents']);
  });

  test('a row decides, and legacy or unknown rows are ignored', () => {
    const features = [row('online', true), row('assessment', false), row('courses', true), row('attendance', true)];
    assert.deepStrictEqual(initialModules(catalog, { type: 'organization', features }), ['core', 'online', 'offline', 'parents']);
  });

  test('all modules off stays off: there is no made-up fallback list', () => {
    const features = catalog.map((m) => row(m.key, false));
    assert.deepStrictEqual(initialModules(catalog, { type: 'organization', features }), ['core']);
  });

  test('a module the type may not have is off even with an enabled row', () => {
    const on = initialModules(catalog, { type: 'content_creator', features: [row('offline', true)] });
    assert.deepStrictEqual(on, ['core', 'online', 'assessment']);
  });
});

describe('enabledModules', () => {
  test('sends only known, allowed keys and always the locked ones', () => {
    assert.deepStrictEqual(enabledModules(catalog, 'content_creator', ['courses', 'offline', 'online']), ['core', 'online']);
    assert.deepStrictEqual(enabledModules(catalog, 'organization', []), ['core']);
  });

  test('a forbidden type wins over locked', () => {
    const m = mod('x', { locked: true, disallowed_types: ['content_creator'] });
    assert.strictEqual(moduleAvailability(m, 'content_creator'), 'disallowed');
    assert.strictEqual(moduleAvailability(m, 'organization'), 'locked');
  });
});

test('the modal holds no module list of its own', () => {
  const source = readFileSync(new URL('../src/features/platform/components/tenant-modules-modal.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /'(courses|assessments?|meetings|media|attendance|billing|credentials|parents)'/);
});
