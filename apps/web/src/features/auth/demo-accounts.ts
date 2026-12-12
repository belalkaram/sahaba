/**
 * OD-20 demo accounts. Shown ONLY on /login/demo, never on the normal login page.
 * /login/demo itself is shown only when the platform-admin switch is on (GET /public/config).
 * Dev databases only: the passwords are seeded by DatabaseSeeder / DemoCreatorSeeder.
 */
export interface DemoAccount {
  role: string;
  name: string;
  email: string;
  tenantSlug: string;
}

export const DEMO_PASSWORD = 'password123';

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { role: 'طالب', name: 'عمر أحمد', email: 'student@almustaqbal.edu', tenantSlug: 'almustaqbal' },
  { role: 'معلّم', name: 'د. سارة عبد الله', email: 'teacher@almustaqbal.edu', tenantSlug: 'almustaqbal' },
  { role: 'ولي أمر', name: 'أحمد فاروق', email: 'parent@almustaqbal.edu', tenantSlug: 'almustaqbal' },
  { role: 'مدير المؤسسة', name: 'إدارة الأكاديمية', email: 'admin@almustaqbal.edu', tenantSlug: 'almustaqbal' },
  { role: 'صانع محتوى', name: 'صانع محتوى تجريبي', email: 'creator@creator-demo.edu', tenantSlug: 'creator-demo' },
];
