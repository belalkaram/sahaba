import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore - node --test needs the .ts extension
import { sessionIsOver, signInError } from '../src/lib/sign-in-error.ts';

test('a refusal names the academy it came from', () => {
  for (const code of ['INVALID_CREDENTIALS', 'TENANT_INACTIVE', 'TENANT_NOT_FOUND']) {
    assert.match(signInError({ code, status: 401, message: 'English' }, 'mariam1'), /mariam1/);
  }
});

test('an unknown academy is recognised from the web server own 404 page', () => {
  assert.equal(signInError({ code: 'HTTP_ERROR_404', status: 404, message: 'Not Found' }, 'x1'), signInError({ code: 'TENANT_NOT_FOUND', status: 404 }, 'x1'));
});

test('never English, and Arabic refusals pass through', () => {
  for (const err of [new TypeError('Failed to fetch'), { status: 500, message: 'Server Error' }, { status: 403, message: 'Forbidden' }, { status: 429 }, null]) {
    assert.doesNotMatch(signInError(err, 'كود'), /[A-Za-z]/);
  }
  assert.equal(signInError({ status: 403, code: 'X', message: 'بوابة ولي الأمر مغلقة' }, 'a'), 'بوابة ولي الأمر مغلقة');
});

test('a deleted or suspended academy ends the session, a temporary fault does not', () => {
  for (const err of [{ status: 401 }, { status: 404, code: 'TENANT_NOT_FOUND' }, { status: 403, code: 'TENANT_INACTIVE' }, { status: 403, code: 'MODULE_DISABLED' }]) {
    assert.equal(sessionIsOver(err), true);
  }
  for (const err of [{ status: 403, code: 'FORBIDDEN' }, { status: 429 }, { status: 503 }, new TypeError('Failed to fetch'), null]) {
    assert.equal(sessionIsOver(err), false);
  }
});
