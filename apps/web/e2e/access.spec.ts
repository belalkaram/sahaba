import { expect, test, type APIRequestContext, type Browser, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { API, fixtures, settled, signIn, signInPlatform } from './helpers';

/** DAC-5/7/8 (ADR-014): the super admin closes and reopens a page; each kind of account decides what its staff see. */
const f = fixtures();
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

async function noSeriousIssues(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'critical' || v.impact === 'serious').map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`)).toEqual([]);
}

async function call(request: APIRequestContext, method: 'get' | 'post' | 'put', path: string, token: string, slug?: string, data?: object) {
  return request[method](`${API}${path}`, { headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, ...(slug && { 'X-Tenant-Slug': slug }) }, data });
}
const login = async (request: APIRequestContext, slug: string, email: string) =>
  (await (await request.post(`${API}/auth/login`, { headers: { Accept: 'application/json', 'X-Tenant-Slug': slug }, data: { identifier: email, email, password: f.password } })).json()).data.token as string;

async function open(browser: Browser, slug: string, token: string, path: string): Promise<Page> {
  const context = await browser.newContext({ baseURL: BASE, locale: 'ar-SA', viewport: { width: 1440, height: 900 } });
  await context.addCookies([{ name: 'lms_auth_token', value: encodeURIComponent(token), url: BASE }]);
  await context.addInitScript(([t, s]) => { localStorage.setItem('lms_auth_token', t); localStorage.setItem('lms_tenant_slug', s); localStorage.setItem('lms_theme', 'light'); }, [token, slug]);
  const page = await context.newPage();
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await settled(page);
  return page;
}

/** A non-searchable react-select has a zero-size input: focus it and open it with the keyboard. */
async function pickAll(page: Page, select: Locator) {
  await select.focus();
  await page.keyboard.press('ArrowDown');
  await page.getByRole('option', { name: 'المؤسسة كلها' }).click();
}

async function applyReviewed(page: Page, reason: string) {
  await expect(page.getByTestId('impact')).toBeVisible();
  await page.getByLabel('سبب التغيير').fill(reason);
  await page.getByRole('button', { name: 'طبّق التغيير' }).click();
  const password = page.getByLabel('كلمة المرور', { exact: true });
  await Promise.race([password.waitFor(), page.getByText('اتطبق التغيير').first().waitFor()]);
  if (await password.isVisible()) {
    await password.fill(f.password);
    await page.getByRole('button', { name: 'أكّد وكمّل' }).click();
  }
  await expect(page.getByText('اتطبق التغيير').first()).toBeVisible();
}

test('the super admin closes a page with a message, everyone sees it closed, then takes it back', async ({ page, browser, request }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const teacherToken = await login(request, f.tenant, f.users.teacher);
  const teacher = await open(browser, f.tenant, teacherToken, '/teacher/announcements');
  await expect(teacher.locator('a[href="/teacher/announcements"]').first()).toBeVisible();

  await signInPlatform(page);
  await page.goto('/platform/access', { waitUntil: 'domcontentloaded' });
  await settled(page);
  await noSeriousIssues(page);
  await page.locator('[data-page="staff.announcements"]').getByRole('button').first().click();
  await page.getByRole('switch', { name: 'اقفل الصفحة' }).click();
  await page.getByLabel('الرسالة اللي تظهر (اختياري)').fill('نحدّث الإعلانات، وراجعين الليلة');
  await page.getByRole('button', { name: 'تمام' }).click();
  await page.getByRole('button', { name: 'راجع التأثير' }).click();
  await expect(page.getByTestId('impact').locator('[data-page="staff.announcements"]')).toBeVisible();
  await noSeriousIssues(page);
  await page.screenshot({ path: 'e2e/.results/access-impact.png' });
  await applyReviewed(page, 'صيانة الإعلانات');

  // The open tab learns it from its next request, without signing out.
  const refused = await call(request, 'get', '/announcements', teacherToken, f.tenant);
  expect(refused.status()).toBe(403);
  expect((await refused.json()).error.code).toBe('PAGE_CLOSED');
  await teacher.goto('/teacher/announcements', { waitUntil: 'domcontentloaded' });
  await expect(teacher.locator('[data-page-closed]')).toContainText('راجعين الليلة');
  await expect(teacher.locator('a[href="/teacher/announcements"]')).toHaveCount(0);
  await expect(teacher.locator('a[href="/teacher/dashboard"]').first()).toBeVisible();
  await noSeriousIssues(teacher);
  await teacher.screenshot({ path: 'e2e/.results/access-closed.png' });

  await page.getByRole('tab', { name: 'السجل' }).click();
  await page.locator('[data-change]').first().getByRole('button', { name: 'تراجع عنه' }).click();
  await applyReviewed(page, 'خلصت الصيانة');
  expect((await call(request, 'get', '/announcements', teacherToken, f.tenant)).status()).toBe(200);
  await teacher.goto('/teacher/announcements', { waitUntil: 'domcontentloaded' });
  await expect(teacher.locator('a[href="/teacher/announcements"]').first()).toBeVisible();
  await expect(teacher.locator('[data-page-closed]')).toHaveCount(0);
  await teacher.context().close();
});

test('the console and its tabs work on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await signInPlatform(page);
  await page.goto('/platform/access', { waitUntil: 'domcontentloaded' });
  await settled(page);
  for (const tab of ['سقف الصلاحيات', 'قوالب الأدوار', 'السجل', 'الصفحات والخدمات']) {
    await page.getByRole('tab', { name: tab }).click();
    await settled(page);
    await noSeriousIssues(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), tab).toBeLessThanOrEqual(0);
  }
  await page.screenshot({ path: 'e2e/.results/access-phone.png' });
});

test('one academy: the tenants page opens its modules in the access console, and a switch is reviewed, saved and undone', async ({ page, request }) => {
  test.setTimeout(120_000);
  const platform = (await (await request.post(`${API}/platform/auth/login`, { headers: { Accept: 'application/json' }, data: { email: f.platform_email, password: f.password } })).json()).data.token as string;
  const slug = `e2e-org-${Date.now().toString(36)}`;
  const name = `معلم ${slug}`;
  const made = await call(request, 'post', '/tenants', platform, undefined, { name, slug, type: 'individual_teacher', owner: { name: 'صاحب الحساب', email: `owner@${slug}.test`, password: f.password } });
  expect(made.status(), await made.text()).toBe(201);
  const id = (await made.json()).data.tenant.id as string;

  await signInPlatform(page);
  await page.goto('/platform/tenants', { waitUntil: 'domcontentloaded' });
  await settled(page);
  const row = page.getByRole('row', { name: slug });
  await noSeriousIssues(page);

  // The upgrade has its own button, only for an independent teacher.
  await row.getByRole('button', { name: 'ترقية لمؤسسة' }).click();
  await noSeriousIssues(page);
  await page.getByRole('button', { name: 'رقّي الحساب' }).click();
  await expect(page.getByText('تمت الترقية').first()).toBeVisible();
  await expect(row.getByRole('button', { name: 'ترقية لمؤسسة' })).toHaveCount(0);

  await row.getByRole('link', { name: 'الصفحات والصلاحيات' }).click();
  await expect(page).toHaveURL(new RegExp(`/platform/access\\?tenant=${id}$`));
  await expect(page.getByText(name).first()).toBeVisible();
  const offline = page.locator('[data-module="offline"]').getByRole('switch').first();
  await expect(offline).toBeChecked();
  await offline.click();
  await page.getByRole('button', { name: 'راجع التأثير' }).click();
  await applyReviewed(page, 'لا يحتاج الأوفلاين');
  await expect(offline).not.toBeChecked();

  // A refresh stays on the same academy and shows what was saved.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByText(name).first()).toBeVisible();
  await expect(offline).not.toBeChecked();
  await noSeriousIssues(page);
  await page.screenshot({ path: 'e2e/.results/access-from-tenants.png' });

  await page.getByRole('tab', { name: 'السجل' }).click();
  await page.locator('[data-change]').first().getByRole('button', { name: 'تراجع عنه' }).click();
  await applyReviewed(page, 'رجوع الأوفلاين');
  await page.getByRole('tab', { name: 'الصفحات والخدمات' }).click();
  await expect(offline).toBeChecked();

  await page.getByRole('link', { name: 'رجوع للمؤسسات' }).click();
  await expect(page).toHaveURL(/\/platform\/tenants$/);

  // An academy that is gone asks which one, instead of an error.
  await page.goto('/platform/access?tenant=00000000-0000-4000-8000-000000000000', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('اختار المؤسسة الأول.')).toBeVisible();
});

for (const type of ['organization', 'individual_teacher', 'content_creator'] as const) {
  test(`${type}: the owner makes a role, then changes one employee alone`, async ({ page, browser, request }) => {
    test.setTimeout(90_000);
    let slug = f.tenant;
    let owner = f.users.owner;
    if (type !== 'organization') {
      slug = `e2e-dac-${type.replace('_', '-')}-${Date.now().toString(36)}`;
      owner = `owner-${slug}@e2e.test`;
      const platform = (await (await request.post(`${API}/platform/auth/login`, { headers: { Accept: 'application/json' }, data: { email: f.platform_email, password: f.password } })).json()).data.token;
      const made = await call(request, 'post', '/tenants', platform, undefined, { name: `تجربة ${type}`, slug, type, owner: { name: 'صاحب الحساب', email: owner, password: f.password } });
      expect(made.status(), await made.text()).toBe(201);
    }
    const ownerToken = await login(request, slug, owner);
    const email = `desk-${Date.now().toString(36)}@e2e.test`;
    const made = await call(request, 'post', '/staff', ownerToken, slug, { name: 'موظفة الاستقبال', email, password: f.password, staff_type: 'assistant', roles: [] });
    expect(made.status(), await made.text()).toBe(201);
    const users = (await (await call(request, 'get', '/users?per_page=100', ownerToken, slug)).json()).data;
    const staffUser = (users.users ?? users.data ?? users).find((u: { email: string }) => u.email === email);

    // 1. A role made on the screen: students, own scope chosen by hand, one page hidden.
    const admin = await open(browser, slug, ownerToken, '/admin/roles');
    await noSeriousIssues(admin);
    await admin.getByRole('button', { name: 'دور جديد' }).click();
    await admin.getByLabel('اسم الدور').fill('استقبال');
    const students = admin.locator('[data-matrix-page="staff.students"]');
    await students.locator('[data-permission="students.update"]').click();
    await expect(admin.locator('[data-permission="students.view"]')).toBeChecked();
    await expect(admin.getByRole('button', { name: 'احفظ', exact: true })).toBeDisabled();
    await pickAll(admin, students.getByRole('combobox', { name: 'نطاق: الطلاب' }));
    await admin.screenshot({ path: `e2e/.results/access-role-${type}.png` });
    await admin.getByRole('button', { name: 'احفظ', exact: true }).click();
    await expect(admin.getByText('انحفظ الدور')).toBeVisible();
    const roles = (await (await call(request, 'get', '/roles', ownerToken, slug)).json()).data as { id: string; label: string; permissions: Record<string, string> }[];
    const role = roles.find((r) => r.label === 'استقبال')!;
    expect(role.permissions).toEqual({ 'students.view': 'tenant', 'students.update': 'tenant' });
    expect((await call(request, 'put', `/users/${staffUser.id}/roles`, ownerToken, slug, { role_ids: [role.id] })).status()).toBe(200);

    // 2. She sees exactly that.
    const staffToken = await login(request, slug, email);
    const desk = await open(browser, slug, staffToken, '/teacher/students');
    await expect(desk.locator('a[href="/teacher/students"]').first()).toBeVisible();
    await expect(desk.locator('a[href="/teacher/packages"]')).toHaveCount(0);
    await desk.goto('/teacher/packages', { waitUntil: 'domcontentloaded' });
    await expect(desk.getByText('هذي الصفحة مو متاحة لحسابك')).toBeVisible();
    expect((await call(request, 'post', '/packages', staffToken, slug, {})).status()).toBe(403);

    // 3. One exception for her alone, from her own page.
    await admin.goto(`/admin/users/${staffUser.id}`, { waitUntil: 'domcontentloaded' });
    await settled(admin);
    const panel = admin.getByTestId('user-access');
    await panel.locator('[data-permission="packages.view"]').click();
    const scope = panel.getByRole('combobox', { name: 'نطاق: الباقات' });
    if ((await scope.count()) > 0) await pickAll(admin, scope);
    await panel.getByRole('button', { name: 'شوف اللي هيشوفه' }).click();
    await expect(admin.getByTestId('nav-preview')).toContainText('الباقات');
    await admin.keyboard.press('Escape');
    await noSeriousIssues(admin);
    await admin.screenshot({ path: `e2e/.results/access-user-${type}.png` });
    await panel.getByRole('button', { name: 'احفظ صلاحياته' }).click();
    await expect(admin.getByText('انحفظت صلاحيات الموظف')).toBeVisible();

    // 4. Her open session gets it, without signing in again; adding a package is still refused.
    await desk.goto('/teacher/packages', { waitUntil: 'domcontentloaded' });
    await settled(desk);
    await expect(desk.locator('a[href="/teacher/packages"]').first()).toBeVisible();
    await expect(desk.getByRole('button', { name: /باقة جديدة/ })).toHaveCount(0);
    expect((await call(request, 'post', '/packages', staffToken, slug, {})).status()).toBe(403);
    await desk.context().close();
    await admin.context().close();
  });
}
