import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isProtectedPath } from '../src/lib/protected-path.ts';

test('public pages whose name starts like a protected group stay open', () => {
  for (const path of ['/', '/teachers', '/parent-login', '/academies', '/login', '/a/almustaqbal']) {
    assert.equal(isProtectedPath(path), false, path);
  }
});

test('every signed-in group stays protected, with and without a page after it', () => {
  for (const group of ['/teacher', '/staff', '/student', '/parent', '/admin', '/notifications', '/exam']) {
    assert.equal(isProtectedPath(group), true, group);
    assert.equal(isProtectedPath(`${group}/x`), true, `${group}/x`);
  }
});
