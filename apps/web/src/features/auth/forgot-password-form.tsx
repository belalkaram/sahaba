'use client';

/** Forgot password: academy code + email, then the mailed code with a new password. */

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { apiClient, ApiError } from '../../lib/api-client';
import { emailProblem } from '../../lib/validation';
import { passwordProblem } from '../../lib/saudi';
import { normalizeDigits } from '../../lib/format';
import { Input } from '../../components/ui/input';
import { Button } from '../../components/ui/button';
import { buttonClasses } from '../../components/ui/button-styles';

export function ForgotPasswordForm() {
  const params = useSearchParams();
  const [tenant, setTenant] = useState(params?.get('tenant') ?? '');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [step, setStep] = useState<'email' | 'code' | 'done'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const slug = tenant.trim().toLowerCase();
  const options = { tenant: slug, skipUnauthorizedHandler: true };
  const loginHref = `/login?tenant=${encodeURIComponent(slug)}`;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) setError('محاولات كثيرة. استنى شوية وجرّب تاني.');
      else if (err instanceof ApiError && err.code === 'INVALID_CODE') setError(err.message);
      else if (err instanceof ApiError && err.status === 404) setError('رمز الحساب مش صحيح.');
      else setError('ما قدرنا نكمل الطلب. تأكد من البيانات ومن النت وجرّب تاني.');
    } finally {
      setBusy(false);
    }
  };

  const requestCode = (e: React.FormEvent) => {
    e.preventDefault();
    const problem = !slug ? 'اكتب رمز الحساب.' : !email.trim() ? 'اكتب إيميل حسابك.' : emailProblem(email);
    if (problem) {
      setError(problem);
      return;
    }
    void run(async () => {
      await apiClient.post('/auth/password/forgot', { email: email.trim() }, options);
      setStep('code');
    });
  };

  const reset = (e: React.FormEvent) => {
    e.preventDefault();
    const problem =
      (/^\d{6}$/.test(code) ? null : 'الرمز ٦ أرقام.') ??
      passwordProblem(password) ??
      (password !== confirmation ? 'كلمتي المرور مو متطابقة.' : null);
    if (problem) {
      setError(problem);
      return;
    }
    void run(async () => {
      await apiClient.post('/auth/password/reset', { email: email.trim(), code, password, password_confirmation: confirmation }, options);
      setStep('done');
    });
  };

  const alert = error && (
    <p role="alert" className="rounded-md border border-danger/30 bg-danger-subtle p-3 text-sm font-medium text-danger-subtle-fg">
      {error}
    </p>
  );

  if (step === 'done') {
    return (
      <div role="status" className="space-y-4 text-center">
        <CheckCircle2 size={40} className="mx-auto text-success" aria-hidden />
        <p className="font-bold text-fg">اتغيرت كلمة المرور</p>
        <p className="text-sm text-fg-muted">خرجنا حسابك من كل الأجهزة. ادخل بكلمة المرور الجديدة.</p>
        <Link href={loginHref} className={buttonClasses('primary', 'lg')}>
          تسجيل الدخول
        </Link>
      </div>
    );
  }

  if (step === 'code') {
    return (
      <form onSubmit={reset} className="space-y-4" noValidate>
        <p className="text-sm text-fg-muted">
          لو <span className="ltr-isolate font-semibold text-fg">{email.trim()}</span> مسجّل عندنا، هيوصلك رمز خلال دقايق. بص كمان في الرسائل غير المرغوب فيها.
        </p>
        <Input label="رمز التأكيد" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6} required value={code} onChange={(e) => setCode(normalizeDigits(e.target.value).replace(/\D/g, ''))} />
        <Input label="كلمة المرور الجديدة" type="password" autoComplete="new-password" dir="ltr" required helperText="٨ أحرف على الأقل، وفيها حروف وأرقام." value={password} onChange={(e) => setPassword(e.target.value)} />
        <Input label="تأكيد كلمة المرور" type="password" autoComplete="new-password" dir="ltr" required value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
        {alert}
        <Button type="submit" size="lg" fullWidth isLoading={busy}>
          غيّر كلمة المرور
        </Button>
        <Button type="button" variant="ghost" fullWidth onClick={() => { setStep('email'); setError(null); }}>
          ما وصلش الرمز؟ ارجع وابعت تاني
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={requestCode} className="space-y-4" noValidate>
      <Input label="رمز الحساب" dir="ltr" autoCapitalize="none" spellCheck={false} required placeholder="مثال: almustaqbal" helperText="نفس الرمز اللي بتدخل بيه." value={tenant} onChange={(e) => setTenant(e.target.value)} />
      <Input label="إيميل الحساب" type="email" dir="ltr" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      {alert}
      <Button type="submit" size="lg" fullWidth isLoading={busy}>
        أرسل الرمز
      </Button>
      <p className="text-center text-sm">
        <Link href={slug ? loginHref : '/login'} className="font-semibold text-primary hover:underline">
          رجوع لتسجيل الدخول
        </Link>
      </p>
    </form>
  );
}
