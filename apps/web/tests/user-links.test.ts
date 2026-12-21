import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore - Node's test runner needs the .ts extension
import { withLinks } from '../src/lib/user-links.ts';
// @ts-ignore
import { packageDuration } from '../src/lib/package-duration.ts';

test('a student linked to a parent shows the parent (the API nests it under student.parents)', () => {
  const user = withLinks({
    id: 'u1',
    type: 'student',
    student: { id: 's1', parents: [{ id: 'p1', user: { id: 'u9', name: 'محمد', phone: '0555' }, pivot: { relation_type: 'father' } }] },
  }) as unknown as { persona: string; parents: unknown[]; children: unknown[] };

  assert.equal(user.persona, 'student');
  assert.deepEqual(user.parents, [{ id: 'p1', user_id: 'u9', name: 'محمد', phone: '0555', relation_type: 'father' }]);
  assert.deepEqual(user.children, []);
});

test('a parent carries their profile and children', () => {
  const user = withLinks({
    id: 'u9',
    type: 'parent',
    parent_profile: { id: 'p1', whatsapp_opt_in: false, students: [{ id: 's1', student_code: 'STU-1', user_id: 'u1', user: { name: 'سعد' } }] },
  }) as unknown as { parent: { id: string; whatsapp_opt_in: boolean }; children: { name: string; user_id: string }[] };

  assert.equal(user.parent.id, 'p1');
  assert.equal(user.parent.whatsapp_opt_in, false);
  assert.deepEqual([user.children[0].name, user.children[0].user_id], ['سعد', 'u1']);
});

test('package length reads naturally', () => {
  assert.equal(packageDuration({ billing_cycle: 'custom', duration_months: 2, duration_days: 10 }), 'شهرين و١٠ أيام');
  assert.equal(packageDuration({ billing_cycle: 'custom', duration_months: 0, duration_days: 45 }), '٤٥ يوم');
  assert.equal(packageDuration({ billing_cycle: 'custom', duration_months: 1, duration_days: 0 }), 'شهر');
  assert.equal(packageDuration({ billing_cycle: 'one_time' }), 'دفعة واحدة بدون انتهاء');
});
