/** The public page card: its link and the once-only window. */

import { test, describe } from 'node:test';
import assert from 'node:assert';
import { noticeKey, publicPageUrl, readNotice, saveNotice, whatsappShareUrl } from '../src/features/home/public-page.ts';

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

describe('public page card', () => {
  test('the link is the full address of the academy page', () => {
    assert.strictEqual(publicPageUrl('https://sahabaplatform.com/', 'nour'), 'https://sahabaplatform.com/a/nour');
    assert.ok(whatsappShareUrl('نور', 'https://x.sa/a/nour').endsWith(encodeURIComponent('https://x.sa/a/nour')));
  });

  test('the window opens once per academy and person', () => {
    const store = memory();
    const key = noticeKey('t1', 'u1');
    assert.strictEqual(readNotice(store, key).seen, false);
    saveNotice(store, key, { seen: true, collapsed: true });
    assert.deepStrictEqual(readNotice(store, key), { seen: true, collapsed: true });
    assert.strictEqual(readNotice(store, noticeKey('t1', 'u2')).seen, false);
    assert.strictEqual(readNotice(store, noticeKey('t2', 'u1')).seen, false);
  });

  test('storage that is missing, broken or refuses never opens the window on every visit', () => {
    assert.strictEqual(readNotice(undefined, 'k').seen, true);
    assert.strictEqual(readNotice(memory({ k: '{oops' }), 'k').seen, true);
    const refuses = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    assert.strictEqual(readNotice(refuses, 'k').seen, true);
    assert.doesNotThrow(() => saveNotice(refuses, 'k', { seen: true, collapsed: false }));
  });
});
