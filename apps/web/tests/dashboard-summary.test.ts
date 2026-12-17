/**
 * PERF-07 dashboard summary view helpers.
 * node --experimental-strip-types --test apps/web/tests/dashboard-summary.test.ts
 */

import { test, describe } from 'node:test';
import assert from 'node:assert';
// @ts-ignore
import { kpiValue, toScheduleItems, UNAVAILABLE_VALUE } from '../src/features/dashboard/lib/summary-view.ts';

describe('dashboard summary view', () => {
  test('a missing section is shown as unavailable, never as zero', () => {
    assert.strictEqual(kpiValue(undefined, (s: { total: number }) => s.total), UNAVAILABLE_VALUE);
    assert.strictEqual(kpiValue({ total: 0 }, (s: { total: number }) => s.total), 0);
    assert.strictEqual(kpiValue({ total: 7 }, (s: { total: number }) => s.total), 7);
  });

  test('upcoming sessions keep only real fields (no invented room or course)', () => {
    const items = toScheduleItems(
      [
        { id: 's1', title: 'Algebra', class_name: 'Class A', classroom_name: 'Room 3', starts_at: '2026-12-11T09:00:00+00:00', status: 'scheduled' },
        { id: 's2', title: null, class_name: 'Class B', classroom_name: null, starts_at: null, status: 'in_progress' },
      ],
      (iso: string | null) => (iso ? 'T' : '—'),
    );

    assert.deepStrictEqual(items, [
      { id: 's1', className: 'Class A', detail: 'Algebra • Room 3', time: 'T', status: 'scheduled' },
      { id: 's2', className: 'Class B', detail: '', time: '—', status: 'in_progress' },
    ]);
  });
});
