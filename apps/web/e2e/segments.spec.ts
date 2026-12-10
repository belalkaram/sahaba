import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { fixtures, settled, signIn, signInPlatform } from './helpers';

const f = fixtures();

async function assertCleanScreen(page: Page) {
  await settled(page);
  await expect(page.getByText('حدث خطأ أثناء تحميل الصفحة')).toHaveCount(0);
  await expect(page.getByText('غير مصرح بالدخول')).toHaveCount(0);
  const axe = await new AxeBuilder({ page }).analyze();
  const blocking = axe.violations
    .filter((v) => v.impact === 'critical' || v.impact === 'serious')
    .map((v) => `${v.id} (${v.impact})`);
  expect(blocking, 'axe critical/serious').toEqual([]);
}

test.describe('SEG-13 — SEG-8/9/10/14 screens across roles', () => {
  test('Platform super admin: settings creator toggle, applications, and platform plans', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInPlatform(page, 'light');

    await page.goto('/platform/settings', { waitUntil: 'domcontentloaded' });
    await assertCleanScreen(page);
    await expect(page.getByRole('heading', { name: 'تسجيل صناع المحتوى (ADR-012)' })).toBeVisible();

    await page.goto('/platform/applications', { waitUntil: 'domcontentloaded' });
    await assertCleanScreen(page);
    await expect(page.getByRole('button', { name: 'صنّاع المحتوى فقط' })).toBeVisible();

    await page.goto('/platform/plans', { waitUntil: 'domcontentloaded' });
    await assertCleanScreen(page);
    await expect(page.getByRole('tab', { name: 'خطط المشتركين' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'فواتير المنصة' })).toBeVisible();
  });

  test('Tenant owner: platform plan page & packages instalment controls', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, f.users.owner, 'light');

    await page.goto('/admin/plan', { waitUntil: 'domcontentloaded' });
    await assertCleanScreen(page);
    await expect(page.getByRole('heading', { name: 'خطة المنصة والفواتير' })).toBeVisible();

    await page.goto('/teacher/packages', { waitUntil: 'domcontentloaded' });
    await assertCleanScreen(page);
  });

  test('Teacher/staff: weekly schedule & recurring rules screen (SEG-10 / P5)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, f.users.teacher, 'light');

    await page.goto('/staff/schedule', { waitUntil: 'domcontentloaded' });
    await assertCleanScreen(page);
    await expect(page.getByRole('heading', { name: 'الجدول الأسبوعي والمواعيد المتكررة' })).toBeVisible();
  });

  test('Student: instalments, labeled payments (PAY-UX-1), and assessments redirect (REV-8)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, f.users.student, 'light');

    await page.goto('/student/instalments', { waitUntil: 'domcontentloaded' });
    await assertCleanScreen(page);
    await expect(page.getByRole('heading', { name: 'أقساطي' })).toBeVisible();

    await page.goto('/student/payments', { waitUntil: 'domcontentloaded' });
    await assertCleanScreen(page);

    await page.goto('/student/assessments', { waitUntil: 'domcontentloaded' });
    await settled(page);
    expect(new URL(page.url()).pathname).toBe('/student/exams');
  });
});

