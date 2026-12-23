'use client';

/** Parent portal sign-in (ADR-013): academy code, the parent's mobile, one child's mobile or student code. */

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, Smartphone, UsersRound } from 'lucide-react';
import { useAuth } from '../../context/auth-context';
import { tokenStore } from '../../lib/token-store';
import { normalizeDigits } from '../../lib/format';
import { accountCodeProblem, childIdentifierProblem, phoneProblem } from '../../lib/validation';
import { AcademyPicker } from './academy-picker';
import { Input } from '../../components/ui/input';
import { Button } from '../../components/ui/button';

type Field = 'tenant' | 'parent' | 'child';

export function ParentLoginForm() {
  const { parentLogin, isLoading, error } = useAuth();
  const params = useSearchParams();
  const [tenant, setTenant] = useState(params?.get('tenant') ?? '');
  const [parentPhone, setParentPhone] = useState('');
  const [child, setChild] = useState('');
  const [problems, setProblems] = useState<Partial<Record<Field, string>>>({});

  // No academy in the link: use the last one opened on this device.
  useEffect(() => {
    const remembered = tokenStore.getTenant();
    if (remembered) setTenant((current) => current || remembered);
  }, []);

  const slug = tenant.trim().toLowerCase();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found: typeof problems = {};
    const tenantProblem = accountCodeProblem(slug);
    const parentProblem = parentPhone.trim() ? phoneProblem(parentPhone) : 'اكتب رقم جوالك.';
    const childProblem = childIdentifierProblem(child);
    if (tenantProblem) found.tenant = tenantProblem;
    if (parentProblem) found.parent = parentProblem;
    if (childProblem) found.child = childProblem;
    setProblems(found);
    if (Object.keys(found).length > 0) return;
    await parentLogin(normalizeDigits(parentPhone.trim()), normalizeDigits(child.trim()), slug);
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <AcademyPicker value={tenant} onChange={setTenant} error={problems.tenant} />
      <Input
        label="رقم جوالك"
        type="tel"
        value={parentPhone}
        error={problems.parent}
        onChange={(e) => setParentPhone(e.target.value)}
        placeholder="05XXXXXXXX"
        helperText="الرقم المسجّل عند الأكاديمية كولي أمر."
        autoComplete="tel"
        dir="ltr"
        required
        inputSize="lg"
        iconPrefix={<Smartphone size={18} strokeWidth={1.75} aria-hidden />}
      />
      <Input
        label="رقم جوال ابنك أو كود الطالب"
        value={child}
        error={problems.child}
        onChange={(e) => setChild(e.target.value)}
        placeholder="05XXXXXXXX أو STU-XXXXXX"
        helperText="يكفي واحد من أبنائك، وبعدها تشوفهم كلهم."
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        dir="ltr"
        required
        inputSize="lg"
        iconPrefix={<UsersRound size={18} strokeWidth={1.75} aria-hidden />}
      />

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-md border border-danger/25 bg-danger-subtle px-4 py-3 text-sm text-danger-subtle-fg">
          <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </div>
      )}

      <Button type="submit" size="lg" fullWidth isLoading={isLoading}>
        {isLoading ? 'جارٍ الدخول…' : 'دخول'}
      </Button>

      <p className="text-center text-sm text-fg-muted">
        طالب أو من فريق الأكاديمية؟{' '}
        <Link href={slug ? `/login?tenant=${encodeURIComponent(slug)}` : '/login'} className="font-semibold text-primary hover:underline">
          سجّل دخولك من هنا
        </Link>
      </p>
    </form>
  );
}
