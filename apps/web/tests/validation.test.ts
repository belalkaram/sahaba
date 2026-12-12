import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore - node --test needs the .ts extension
import { accountCodeProblem, emailProblem, identifierProblem, phoneProblem } from '../src/lib/validation.ts';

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

test('account code', () => {
  assert.equal(accountCodeProblem('almustaqbal'), null);
  assert.equal(accountCodeProblem(' Creator-Demo '), null);
  assert.ok(accountCodeProblem(''));
  assert.ok(accountCodeProblem('أكاديمية'));
});
