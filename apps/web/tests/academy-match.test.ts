import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore - node --test needs the .ts extension
import { exactAcademy, matchAcademies } from '../src/features/auth/academy-match.ts';

const list = [
  { slug: 'nour', name: 'مركز المستقبل' },
  { slug: 'almustaqbal', name: 'أكاديمية المستقبل' },
  { slug: 'future', name: 'Future School' },
];
const slugs = (text: string) => matchAcademies(list, text).map((a: { slug: string }) => a.slug);

test('part of a name or a code finds the academy, however it is spelled', () => {
  assert.deepEqual(slugs(''), ['nour', 'almustaqbal', 'future']);
  assert.deepEqual(slugs('اكاديميه'), ['almustaqbal']);
  assert.deepEqual(slugs('almus'), ['almustaqbal']);
  assert.deepEqual(slugs('FUTURE'), ['future']);
  assert.deepEqual(slugs('المستقبل'), ['nour', 'almustaqbal']);
  assert.deepEqual(slugs('غير موجود'), []);
});

test('only a full name or code resolves; a shared name does not', () => {
  assert.equal(exactAcademy(list, 'أكاديمية المستقبل '), 'almustaqbal');
  assert.equal(exactAcademy(list, 'Almustaqbal'), 'almustaqbal');
  assert.equal(exactAcademy(list, 'almus'), null);
  assert.equal(exactAcademy([...list, { slug: 'x', name: 'مركز المستقبل' }], 'مركز المستقبل'), null);
});
