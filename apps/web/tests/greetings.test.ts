import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore - node --test needs the .ts extension
import { absenceOf, greetingFor } from '../src/lib/greetings.ts';

const now = new Date(2026, 11, 20, 9, 0);

test('absence buckets by calendar day', () => {
  assert.equal(absenceOf(null, now), 'unknown');
  assert.equal(absenceOf(new Date(2026, 11, 20, 1), now), 'today');
  assert.equal(absenceOf(new Date(2026, 11, 19, 23), now), 'recent');
  assert.equal(absenceOf(new Date(2026, 11, 12), now), 'week');
  assert.equal(absenceOf(new Date(2026, 10, 1), now), 'long');
});

test('uses the first name and stays in range for any seed', () => {
  for (const seed of [0, 0.5, 0.999999, 1]) {
    const g = greetingFor({ audience: 'student', name: 'عمر أحمد', lastVisit: null, now, seed });
    assert.ok(g.title.includes('عمر') && !g.title.includes('أحمد'));
    assert.ok(g.line);
  }
});
