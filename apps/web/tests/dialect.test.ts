import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-ignore - node --test needs the .ts extension
import { createTranslator, currencyLabel } from '../src/lib/dialect.ts';
// @ts-ignore - node --test needs the .ts extension
import { isValidNationalId, normalizeMobile } from '../src/lib/saudi.ts';

const catalog: Record<string, string> = JSON.parse(readFileSync(new URL('../src/i18n/eg.json', import.meta.url), 'utf8'));

describe('Egyptian wording (ADR-015)', () => {
  const translate = createTranslator({ 'تقدر تدخل الحين': 'تقدر تدخل دلوقتي', 'عندك {0} طلب جديد': 'عندك {0} طلب جديد دلوقتي' });

  it('replaces whole strings and templates, keeping the spacing and the values', () => {
    assert.equal(translate('  تقدر  تدخل الحين '), '  تقدر تدخل دلوقتي ');
    assert.equal(translate('عندك ٣ طلب جديد'), 'عندك ٣ طلب جديد دلوقتي');
  });

  it('leaves text that is not in the catalog alone', () => {
    assert.equal(translate('مادة أ. محمد الحين'), 'مادة أ. محمد الحين');
    assert.equal(translate('Lesson 1'), 'Lesson 1');
  });

  it('has a catalog whose entries keep their placeholders', () => {
    const holes = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort().join();
    const entries = Object.entries(catalog);
    assert.ok(entries.length > 1000);
    assert.deepEqual(entries.filter(([sa, eg]) => holes(sa) !== holes(eg)), []);
  });

  it('labels each record with its own currency', () => {
    assert.equal(currencyLabel('SAR'), 'ر.س');
    assert.equal(currencyLabel('EGP'), 'ج.م');
    assert.equal(currencyLabel('USD'), 'USD');
  });
});

describe('Egyptian and Saudi registration input', () => {
  it('accepts both mobile forms', () => {
    assert.equal(normalizeMobile('+201012345678'), '01012345678');
    assert.equal(normalizeMobile('01112345678'), '01112345678');
    assert.equal(normalizeMobile('+966501234567'), '0501234567');
    assert.equal(normalizeMobile('01312345678'), null);
  });

  it('accepts an Egyptian national ID only with a real birth date', () => {
    assert.equal(isValidNationalId('30501150112345'), true);
    assert.equal(isValidNationalId('30513150112345'), false);
  });
});
