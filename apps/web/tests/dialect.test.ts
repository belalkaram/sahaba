import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore - node --test needs the .ts extension
import { pickDialectText, saToEg } from '../src/lib/dialect.ts';
// @ts-ignore - node --test needs the .ts extension
import { greetingFor } from '../src/lib/greetings.ts';

describe('Geo-IP Dialect Helpers', () => {
  it('converts Saudi UI phrases to Egyptian Arabic cleanly', () => {
    assert.equal(saToEg('الخدمة مو متاحة الحين'), 'الخدمة مش متاحة دلوقتي');
    assert.equal(saToEg('ما فيه بيانات للحين'), 'مفيش بيانات لسه');
    assert.equal(saToEg('متأكد تبي تحذف هذا الطلب؟'), 'متأكد عاوز تحذف الطلب ده؟');
    assert.equal(saToEg('تقدر تدخل الحين'), 'تقدر تدخل دلوقتي');
  });

  it('pickDialectText returns Saudi for sa and Egyptian for eg', () => {
    assert.equal(pickDialectText('sa', 'وش أخبارك؟', 'إيه أخبارك؟'), 'وش أخبارك؟');
    assert.equal(pickDialectText('eg', 'وش أخبارك؟', 'إيه أخبارك؟'), 'إيه أخبارك؟');
  });

  it('saToEg adapts greetingFor output cleanly to Egyptian', () => {
    const now = new Date(2026, 11, 20, 19, 0, 0);
    const recent = new Date(2026, 11, 18, 19, 0, 0);
    const sa = greetingFor({ audience: 'student', name: 'أحمد', lastVisit: recent, now, seed: 0.75 });
    const egTitle = saToEg(sa.title);

    assert.notEqual(sa.title, egTitle);
    assert.ok(egTitle.includes('أحمد'));
  });
});
