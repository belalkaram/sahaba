import { test, describe } from 'node:test';
import assert from 'node:assert';
// @ts-ignore - Node's native test runner needs the .ts extension for ESM resolution
import { tenantSlugFromHost } from '../src/lib/tenant-host.ts';

const ROOT = 'sahabaplatform.com';

describe('tenantSlugFromHost', () => {
  test('an academy subdomain gives its slug', () => {
    assert.strictEqual(tenantSlugFromHost('almustaqbal.sahabaplatform.com', ROOT), 'almustaqbal');
    assert.strictEqual(tenantSlugFromHost('El-Nokhba.SahabaPlatform.com:443', ROOT), 'el-nokhba');
    assert.strictEqual(tenantSlugFromHost('a1.sahabaplatform.com.', ROOT), 'a1');
  });

  test('the main domain, platform names and other hosts are not academies', () => {
    for (const host of ['sahabaplatform.com', 'www.sahabaplatform.com', 'api.sahabaplatform.com', 'mail.sahabaplatform.com', 'admin.sahabaplatform.com']) {
      assert.strictEqual(tenantSlugFromHost(host, ROOT), null, host);
    }
    for (const host of ['almustaqbal.example.com', 'notsahabaplatform.com', 'evilsahabaplatform.com', 'localhost:3000', '', null, undefined]) {
      assert.strictEqual(tenantSlugFromHost(host, ROOT), null, String(host));
    }
  });

  test('only one valid label counts', () => {
    for (const host of ['a.b.sahabaplatform.com', '-x.sahabaplatform.com', 'x-.sahabaplatform.com', 'x_y.sahabaplatform.com']) {
      assert.strictEqual(tenantSlugFromHost(host, ROOT), null, host);
    }
  });

  test('works with a development root', () => {
    assert.strictEqual(tenantSlugFromHost('demo2.localhost:3000', 'localhost'), 'demo2');
  });
});
