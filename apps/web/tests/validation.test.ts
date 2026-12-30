import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore - node --test needs the .ts extension
import { accountCodeProblem, childIdentifierProblem, emailProblem, identifierProblem, newAccountCodeProblem, phoneProblem, typedAccountCode } from '../src/lib/validation.ts';

test('email', () => {
  assert.equal(emailProblem('a@b.co'), null);
  assert.ok(emailProblem(''));
  assert.ok(emailProblem('a@b'));
  assert.ok(emailProblem('a b@c.com'));
});

test('phone is optional and accepts Arabic digits', () => {
  assert.equal(phoneProblem(''), null);
  assert.equal(phoneProblem('٠٥٠١٢٣٤٥٦٧'), null);
  assert.equal(phoneProblem('+966 50 123 4567'), null);
  assert.ok(phoneProblem('abc'));
  assert.ok(phoneProblem('123'));
});

test('login identifier is an email or a mobile', () => {
  assert.equal(identifierProblem('student@almustaqbal.edu'), null);
  assert.equal(identifierProblem('0501234567'), null);
  assert.ok(identifierProblem(''));
  assert.ok(identifierProblem('omar'));
});

test('parent portal: a child is a mobile or a student code', () => {
  assert.equal(childIdentifierProblem('٠٥٠١٢٣٤٥٦٧'), null);
  assert.equal(childIdentifierProblem(' STU-AB12CD '), null);
  assert.ok(childIdentifierProblem(''));
  assert.ok(childIdentifierProblem('123'));
  assert.ok(childIdentifierProblem('STU AB%'));
});

test('account code', () => {
  assert.equal(accountCodeProblem('almustaqbal'), null);
  assert.equal(accountCodeProblem(' Creator-Demo '), null);
  assert.ok(accountCodeProblem(''));
  assert.ok(accountCodeProblem('أكاديمية'));
});

test('an older account code still signs in', () => {
  assert.equal(accountCodeProblem('mariam_1'), null);
  assert.equal(accountCodeProblem('mariam-'), null);
  assert.ok(accountCodeProblem('ma riam'));
});

test('a new account code is one the API accepts', () => {
  assert.equal(typedAccountCode('مريم'), '');
  assert.equal(typedAccountCode('Mariam Academy_1'), 'mariam-academy-1');
  assert.equal(typedAccountCode('--mariam'), 'mariam');
  assert.equal(newAccountCodeProblem('mariam1'), null);
  assert.ok(newAccountCodeProblem(''));
  assert.ok(newAccountCodeProblem('ab'));
  assert.ok(newAccountCodeProblem('mariam-'));
});
