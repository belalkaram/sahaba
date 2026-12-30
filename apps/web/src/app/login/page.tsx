'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, Building2, KeyRound, Ticket, UserRound } from 'lucide-react';
import { useAuth } from '../../context/auth-context';
import { tokenStore } from '../../lib/token-store';
import { normalizeDigits } from '../../lib/format';
import { accountCodeProblem, identifierProblem } from '../../lib/validation';
import { Tabs } from '../../components/ui/tabs';
import { BRAND } from '../../config/brand';
import { BrandLockup } from '../../components/brand/brand-mark';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { ThemeSwitcher } from '../../components/layout/theme-switcher';
import { IconBack } from '../../components/icons/directional';
import { gsap, useGSAP, prefersReducedMotion } from '../../lib/motion';
import { cn } from '../../lib/cn';
import { AcademyPicker } from '../../features/auth/academy-picker';
import { useAcademyName } from '../../features/auth/use-academy-name';
import { AuthBrandPanel } from '../../features/auth/auth-brand-panel';

function LoginForm() {
  const { login, couponLogin, supportLogin, isLoading, error } = useAuth();
  const searchParams = useSearchParams();

  const [tenantSlug, setTenantSlug] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<'tenant' | 'email' | 'password' | 'code' | 'secret', string>>>({});
  const [editTenant, setEditTenant] = useState(false);
  const academyName = useAcademyName(editTenant ? '' : tenantSlug);
  const exchangedCode = useRef<string | null>(null);
  const [mode, setMode] = useState<'password' | 'code'>('password');
  const [couponCode, setCouponCode] = useState('');
  const [couponSecret, setCouponSecret] = useState('');

  // The academy code comes from the link (?tenant=) or the last academy used on this device.
  useEffect(() => {
    const fromUrl = searchParams?.get('tenant');
    const remembered = tokenStore.getTenant();
    const slug = fromUrl || remembered || '';
    setTenantSlug(slug);
    setEditTenant(!slug);
  }, [searchParams]);

  useEffect(() => {
    const supportCode = searchParams?.get('support_code');
    const slugFromUrl = searchParams?.get('tenant');
    if (supportCode && slugFromUrl && exchangedCode.current !== supportCode) {
      exchangedCode.current = supportCode; // single use: never submit it twice
      supportLogin(supportCode, slugFromUrl);
    }
  }, [searchParams, supportLogin]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = tenantSlug.trim().toLowerCase();
    const problems: typeof fieldErrors = {};
    const tenantProblem = accountCodeProblem(slug);
    if (tenantProblem) problems.tenant = tenantProblem;
    if (mode === 'code') {
      if (!couponCode.trim()) problems.code = 'اكتب كود الدخول.';
      if (!couponSecret.trim()) problems.secret = 'اكتب الرقم السري للكود.';
    } else {
      const idProblem = identifierProblem(email);
      if (idProblem) problems.email = idProblem;
      if (!password) problems.password = 'اكتب كلمة المرور.';
    }
    setFieldErrors(problems);
    if (Object.keys(problems).length > 0) {
      if (problems.tenant) setEditTenant(true);
      return;
    }
    if (mode === 'code') {
      await couponLogin(normalizeDigits(couponCode.trim()), normalizeDigits(couponSecret.trim()), slug);
      return;
    }
    // Students who registered themselves sign in with their mobile; Arabic-Indic digits become 0-9 (the API normalises the rest).
    const identifier = email.trim();
    await login(identifier.includes('@') ? identifier : normalizeDigits(identifier), password, slug);
  };

  const formRef = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.from('[data-enter]', { autoAlpha: 0, y: 14, duration: 0.5, stagger: 0.06, ease: 'power3.out', clearProps: 'all' });
    },
    { scope: formRef },
  );

  return (
    <div className="font-form relative isolate grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="ambient" aria-hidden><i /><i /><i /></div>
      {/* Form side (inline start = right in RTL) */}
      <div ref={formRef} className="relative flex flex-col px-6 py-6 sm:px-10 lg:px-16">
        <div className="flex items-center justify-between" data-enter>
          <Link href="/">
            <BrandLockup size={38} />
          </Link>
          <div className="flex items-center gap-1">
            {/* Way back to the public home page (RTL: the back arrow points right). */}
            <Link
              href="/"
              className="inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
            >
              <IconBack size={16} aria-hidden />
              العودة إلى الرئيسية
            </Link>
            <ThemeSwitcher />
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <div className="mb-8 space-y-2" data-enter>
            <h1 className="font-display text-3xl text-fg sm:text-4xl">أهلاً بعودتك</h1>
            <p className="text-base text-fg-muted">سجّل الدخول لمتابعة دروسك ومحتواك.</p>
          </div>

          <div className="mb-5" data-enter>
            <Tabs
              fullWidth
              tabs={[
                { id: 'password', label: 'البريد وكلمة المرور' },
                { id: 'code', label: 'كود الدخول' },
              ]}
              activeTab={mode}
              onChange={(id) => setMode(id as 'password' | 'code')}
            />
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate suppressHydrationWarning>
            {/* Academy (tenant) — a technical code, collapsed once known */}
            <div data-enter>
              {editTenant ? (
                <AcademyPicker value={tenantSlug} onChange={setTenantSlug} error={fieldErrors.tenant} />
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface-sunken px-4 py-3">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-sm bg-primary-subtle text-primary">
                      <Building2 size={18} strokeWidth={1.75} aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs text-fg-muted">الأكاديمية</span>
                      <span className={cn('block truncate text-sm font-semibold text-fg', !academyName && 'ltr-isolate')}>{academyName ?? tenantSlug}</span>
                      {academyName && <span className="block truncate text-xs text-fg-muted ltr-isolate">{tenantSlug}</span>}
                    </span>
                  </span>
                  <button type="button" onClick={() => setEditTenant(true)} className="text-sm font-semibold text-primary hover:underline">
                    تغيير
                  </button>
                </div>
              )}
            </div>

            {mode === 'code' ? (
              <>
                <Input
                  label="كود الدخول"
                  value={couponCode}
                  error={fieldErrors.code}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="الكود المطبوع على بطاقتك"
                  autoComplete="off"
                  dir="ltr"
                  required
                  inputSize="lg"
                  iconPrefix={<Ticket size={18} strokeWidth={1.75} aria-hidden />}
                />
                <Input
                  label="الرقم السري للكود"
                  type="password"
                  value={couponSecret}
                  error={fieldErrors.secret}
                  onChange={(e) => setCouponSecret(e.target.value)}
                  helperText="يرتبط الكود بجهازك عند أول استخدام."
                  autoComplete="off"
                  dir="ltr"
                  required
                  inputSize="lg"
                  iconPrefix={<KeyRound size={18} strokeWidth={1.75} aria-hidden />}
                />
              </>
            ) : (
              <>
            <div data-enter>
              <Input
                label="البريد الإلكتروني أو رقم الجوال"
                type="text"
                value={email}
                error={fieldErrors.email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="05XXXXXXXX أو name@example.com"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                dir="ltr"
                required
                inputSize="lg"
                iconPrefix={<UserRound size={18} strokeWidth={1.75} aria-hidden />}
              />
            </div>

            <div data-enter>
              <Input
                label="كلمة المرور"
                type="password"
                value={password}
                error={fieldErrors.password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                dir="ltr"
                required
                inputSize="lg"
                iconPrefix={<KeyRound size={18} strokeWidth={1.75} aria-hidden />}
              />
              <div className="mt-2 text-end">
                <Link href={tenantSlug ? `/forgot-password?tenant=${encodeURIComponent(tenantSlug)}` : '/forgot-password'} className="text-sm font-semibold text-primary hover:underline">
                  نسيت كلمة المرور؟
                </Link>
              </div>
            </div>

              </>
            )}

            {error && (
              <div role="alert" className="flex items-start gap-2.5 rounded-md border border-danger/25 bg-danger-subtle px-4 py-3 text-sm text-danger-subtle-fg">
                <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden />
                <span>{error}</span>
              </div>
            )}

            <div data-enter>
              <Button type="submit" size="lg" fullWidth isLoading={isLoading}>
                {isLoading ? 'جارٍ تسجيل الدخول…' : 'تسجيل الدخول'}
              </Button>
            </div>
          </form>

          <div className="mt-8 rounded-lg border border-primary/25 bg-primary-subtle p-4 text-center" data-enter>
            <p className="text-sm text-primary-subtle-fg">طالب جديد؟ أنشئ حسابك واختر مؤسستك أو مدرسك.</p>
            <Link href="/register" className="mt-2 inline-block text-base font-bold text-primary hover:underline">
              سجّل كطالب جديد
            </Link>
            <p className="mt-2 text-xs text-fg-muted">
              سجّلت من قبل؟{' '}
              <Link href="/register/status" className="font-semibold text-primary hover:underline">
                تابع حالة طلبك
              </Link>
            </p>
          </div>

          <p className="mt-6 text-center text-sm text-fg-muted" data-enter>
            ولي أمر؟{' '}
            <Link href={tenantSlug ? `/parent-login?tenant=${encodeURIComponent(tenantSlug)}` : '/parent-login'} className="font-semibold text-primary hover:underline">
              ادخل من بوابة ولي الأمر
            </Link>
          </p>

          <p className="mt-3 text-center text-sm text-fg-muted" data-enter>
            مؤسسة تعليمية جديدة؟{' '}
            <Link href="/register-school" className="font-semibold text-primary hover:underline">
              سجّل أكاديميتك
            </Link>
          </p>
        </div>

        <p className="text-center text-xs text-fg-subtle">
          © {new Date().getFullYear()} {BRAND.nameAr} — {BRAND.taglineAr}
        </p>
      </div>

      {/* Brand side (inline end = left in RTL), hidden on small screens */}
      <AuthBrandPanel />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-surface-sunken" />}>
      <LoginForm />
    </Suspense>
  );
}
