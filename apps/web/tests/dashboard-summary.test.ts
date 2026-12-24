/**
 * Dashboard summary view helpers.
 * node --experimental-strip-types --test apps/web/tests/dashboard-summary.test.ts
 */

import { test, describe } from 'node:test';
import assert from 'node:assert';
import { toAgenda } from '../src/features/dashboard/lib/summary-view.ts';

const now = new Date(2026, 11, 24, 10, 0);
const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).toISOString();
const session = (id: string, starts_at: string | null, status: 'scheduled' | 'in_progress' = 'scheduled') => ({ id, title: 'Algebra', class_name: 'Class A', classroom_name: 'Room 3', starts_at, status });
const live = (id: string, starts_at: string, status = 'scheduled') => ({ id, title: 'Live', course_title: 'Math', starts_at, duration_minutes: 60, status });

describe('today on the teacher home', () => {
  test('an account that may see neither sessions nor lives has no agenda; an empty day is not the same', () => {
    assert.strictEqual(toAgenda(undefined, undefined, now), null);
    assert.deepStrictEqual(toAgenda([], undefined, now), { today: [], next: null });
  });

  test('sessions and lives share one list: running first, then by time, and only today', () => {
    const agenda = toAgenda([session('s1', at(24, 15)), session('s2', at(23, 9), 'in_progress'), session('s3', at(25, 9))], [live('m1', at(24, 12))], now)!;
    assert.deepStrictEqual(agenda.today.map((i: { id: string }) => i.id), ['s2', 'm1', 's1']);
    assert.strictEqual(agenda.next?.id, 's3');
  });

  test('a row shows only real fields (no invented room or subject)', () => {
    const [row] = toAgenda([{ id: 's', title: null, class_name: 'Class B', classroom_name: null, starts_at: at(24, 11), status: 'scheduled' }], undefined, now)!.today;
    assert.strictEqual(row.title, 'Class B');
    assert.strictEqual(row.detail, '');
  });
});
