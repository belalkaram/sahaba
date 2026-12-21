/**
 * Hero meta labels: platform-set values win, blanks and nulls fall back to the defaults.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert';
// @ts-ignore - Node 24 native test runner requires .ts extension for ESM resolution
import { resolveHeroLabels, DEFAULT_ONLINE_LABEL, DEFAULT_OFFLINE_LABEL } from '../src/features/tenant-landing/hero-labels.ts';

describe('resolveHeroLabels', () => {
  test('uses the defaults when the platform set nothing', () => {
    const l = resolveHeroLabels(null, 'مدرسة', 'الرياض');
    assert.deepStrictEqual(l, { kind: 'مدرسة', city: 'الرياض', online: 'أونلاين', offline: 'حضوري' });
  });

  test('platform labels override every default', () => {
    const l = resolveHeroLabels({ kind: 'أكاديمية', city: 'جدة', online: 'عن بُعد', offline: 'في المقر' }, 'مدرسة', 'الرياض');
    assert.deepStrictEqual(l, { kind: 'أكاديمية', city: 'جدة', online: 'عن بُعد', offline: 'في المقر' });
  });

  test('blank or whitespace platform values fall back to defaults', () => {
    const l = resolveHeroLabels({ kind: '  ', city: '', online: null, offline: '   ' }, 'مدرسة', 'الرياض');
    assert.deepStrictEqual(l, { kind: 'مدرسة', city: 'الرياض', online: DEFAULT_ONLINE_LABEL, offline: DEFAULT_OFFLINE_LABEL });
  });

  test('a platform city label is shown even when the academy has no city field', () => {
    const l = resolveHeroLabels({ city: 'الرياض' }, 'مدرسة', null);
    assert.strictEqual(l.city, 'الرياض');
  });

  test('no city anywhere means no city chip', () => {
    assert.strictEqual(resolveHeroLabels(undefined, 'مدرسة', null).city, null);
  });
});
