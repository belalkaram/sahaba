import { expect, test, type APIRequestContext } from '@playwright/test';
import { API, fixtures, settled, signIn } from './helpers';

/** ORG-5: a question at a moment of the video, lesson times, and the teacher's screens for both. */
const f = fixtures();

async function api(request: APIRequestContext, email: string) {
  const res = await request.post(`${API}/auth/login`, {
    headers: { 'X-Tenant-Slug': f.tenant, Accept: 'application/json' },
    data: { identifier: email, email, password: f.password },
  });
  const headers = { 'X-Tenant-Slug': f.tenant, Accept: 'application/json', Authorization: `Bearer ${(await res.json()).data.token}` };
  return {
    post: async (path: string, data: object) => {
      const r = await request.post(`${API}${path}`, { headers, data });
      expect(r.ok(), `${path}: ${await r.text()}`).toBeTruthy();
      return (await r.json()).data;
    },
    put: async (path: string, data: object) => {
      const r = await request.put(`${API}${path}`, { headers, data });
      expect(r.ok(), `${path}: ${await r.text()}`).toBeTruthy();
    },
  };
}

/** Speaks YouTube's frame messages: time goes up one second every 100ms while «playing». */
const PLAYER = `<!doctype html><title>player</title><script>
  let time = 0, state = 2, on = false;
  const say = () => on && parent.postMessage(JSON.stringify({ event: 'infoDelivery', info: { currentTime: time, playerState: state } }), '*');
  addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.event === 'listening' && !on) { on = true; state = 1; }
    if (m.func === 'pauseVideo') state = 2;
    if (m.func === 'playVideo') state = 1;
    document.title = String(state); say();
  });
  setInterval(() => { if (state === 1) time += 1; if (time >= 20 && state === 1) state = 0; say(); }, 100);
</script>`;

test('the video stops at the question and goes on after the answer', async ({ page, request }) => {
  const teacher = await api(request, f.users.teacher);
  const { lesson } = await teacher.post(`/courses/${f.ids.course}/lessons`, { title: 'درس فيه أسئلة', type: 'video', status: 'published', duration_seconds: 20 });
  await teacher.post('/media', { title: 'V', provider: 'youtube', external_id: 'dQw4w9WgXcQ', lesson_id: lesson.id });
  const base = { options: ['ثلاثة', 'أربعة'], correct_option: 1 };
  await teacher.post(`/lessons/${lesson.id}/questions`, { ...base, at_seconds: 5, prompt: 'كم اثنين واثنين؟', explanation: 'نجمعهم', is_required: true });
  await teacher.post(`/lessons/${lesson.id}/questions`, { ...base, at_seconds: 10, prompt: 'سؤال اختياري' });

  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ contentType: 'text/html', body: PLAYER }));
  await signIn(page, f.users.student);
  await page.goto(`/student/courses/${f.ids.course}/lessons/${lesson.id}`);

  const box = page.getByRole('dialog', { name: 'سؤال من الدرس' });
  await expect(box.getByText('كم اثنين واثنين؟')).toBeVisible();
  await expect(box.getByRole('button', { name: 'بعدين' })).toHaveCount(0);
  await box.getByText('ثلاثة').click();
  await box.getByRole('button', { name: 'جاوب' }).click();
  await expect(box.getByText('إجابتك مو صحيحة')).toBeVisible();
  await expect(box.getByText('نجمعهم')).toBeVisible();
  await box.getByRole('button', { name: 'كمّل الدرس' }).click();

  await expect(box.getByText('سؤال اختياري')).toBeVisible();
  await box.getByRole('button', { name: 'بعدين' }).click();
  await expect(box).toHaveCount(0);
  await expect(page.getByText('خلّصت الدرس').first()).toBeVisible();

  await signIn(page, f.users.teacher);
  await page.goto(`/teacher/courses/${f.ids.course}`);
  await settled(page);
  const row = page.locator('div').filter({ hasText: /^.*درس فيه أسئلة/ }).filter({ has: page.getByRole('button', { name: 'الأسئلة' }) }).last();
  await row.getByRole('button', { name: 'الأسئلة' }).click();
  const dialog = page.getByRole('dialog', { name: 'أسئلة داخل الدرس' });
  await expect(dialog.getByText('0:05')).toBeVisible();
  await dialog.getByRole('button', { name: 'سؤال جديد' }).click();
  await dialog.getByLabel('يطلع عند (دقيقة:ثانية)').fill('0:15');
  await dialog.getByRole('textbox', { name: 'السؤال*' }).fill('سؤال من الشاشة');
  await dialog.getByLabel(/^الإجابة [1١]$/).fill('نعم');
  await dialog.getByLabel(/^الإجابة [2٢]$/).fill('لا');
  await dialog.getByRole('button', { name: 'احفظ السؤال' }).click();
  await expect(dialog.getByText('سؤال من الشاشة')).toBeVisible();
});

test('a lesson whose time is over says so and offers no package', async ({ page, request }) => {
  const teacher = await api(request, f.users.teacher);
  const { lesson } = await teacher.post(`/courses/${f.ids.course}/lessons`, { title: 'درس انتهى', type: 'text', status: 'published' });
  await teacher.put(`/lessons/${lesson.id}`, { available_until: new Date(Date.now() - 60_000).toISOString() });
  await signIn(page, f.users.student);
  await page.goto(`/student/courses/${f.ids.course}/lessons/${lesson.id}`);
  await expect(page.getByText('انتهى وقت هذا الدرس', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: 'شوف الباقات' })).toHaveCount(0);
});

test('the owner sees each teacher with subjects and students', async ({ page }) => {
  await signIn(page, f.users.owner);
  await page.goto('/admin/teachers');
  await settled(page);
  await page.getByRole('button', { name: 'شوف مواده وطلابه' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('tab', { name: /المواد/ })).toBeVisible();
  await dialog.getByRole('tab', { name: /الطلاب/ }).click();
  await expect(dialog.getByRole('link').first()).toBeVisible();
});
