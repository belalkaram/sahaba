'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { useAcademy } from '../../../../features/public-academy/academy-context';
import { creatorApi } from '../../../../features/creator/api';
import { Card } from '../../../../components/ui/card';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Select } from '../../../../components/ui/select';
import { useToast } from '../../../../components/ui/toast';
import { normalizeDigits } from '../../../../lib/format';
import { IconBack } from '../../../../components/icons/directional';

const COUNTRIES = [
  { value: 'SA', label: 'السعودية (SA)' },
  { value: 'EG', label: 'مصر (EG)' },
  { value: 'AE', label: 'الإمارات (AE)' },
  { value: 'KW', label: 'الكويت (KW)' },
  { value: 'QA', label: 'قطر (QA)' },
  { value: 'BH', label: 'البحرين (BH)' },
  { value: 'OM', label: 'عُمان (OM)' },
  { value: 'JO', label: 'الأردن (JO)' },
  { value: 'MA', label: 'المغرب (MA)' },
  { value: 'US', label: 'الولايات المتحدة (US)' },
  { value: 'GB', label: 'المملكة المتحدة (GB)' },
  { value: 'DE', label: 'ألمانيا (DE)' },
];

/**
 * SEG-3 / SEG-9 (ADR-012 §3): adult learner self-signup for content_creator tenants.
 * No parent fields, no national ID, no school stage/grade; international E.164 phone + country.
 */
export default function CreatorAdultSignupPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-lg px-4 py-12"><div className="h-96 animate-pulse rounded-xl bg-surface-muted" /></div>}>
      <CreatorAdultSignupForm />
    </Suspense>
  );
}

function CreatorAdultSignupForm() {
  const academy = useAcademy();
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const nextPath = searchParams?.get('next') || '/student/courses';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('SA');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isCreator = academy.type === 'content_creator';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || (!email.trim() && !phone.trim())) {
      toast.warning('أكمل البيانات المطلوبة', 'اكتب اسمك وبريدك الإلكتروني أو رقم جوالك الدولي.');
      return;
    }
    if (password.length < 8) {
      toast.warning('كلمة المرور قصيرة', 'كلمة المرور لازم تكون ٨ أحرف أو أكثر.');
      return;
    }
    if (password !== passwordConfirmation) {
      toast.warning('تأكيد كلمة المرور غير مطابق');
      return;
    }

    setSubmitting(true);
    try {
      await creatorApi.adultSignup(academy.slug, {
        name: name.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() ? normalizeDigits(phone.trim()) : undefined,
        country: country || undefined,
        password,
        password_confirmation: passwordConfirmation,
      });
      toast.success('تم إنشاء حسابك بنجاح');
      const safeNext = nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/student/courses';
      router.push(safeNext);
    } catch (err) {
      toast.fromError(err, 'ما قدرنا ننشئ الحساب');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isCreator) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
        <h1 className="text-xl font-bold text-fg">التسجيل عبر نموذج الطلاب</h1>
        <p className="text-sm text-fg-muted">
          التسجيل المباشر متاح لحسابات صناع المحتوى فقط. يمكنك التقديم عبر صفحة التسجيل الرسمية للأكاديمية.
        </p>
        <Link href={`/register?tenant=${encodeURIComponent(academy.slug)}`}>
          <Button variant="primary">الانتقال لصفحة التسجيل</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12 text-start">
      <Link href={`/a/${academy.slug}`} className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
        <IconBack size={14} /> العودة لصفحة {academy.name}
      </Link>

      <Card className="p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-primary-subtle text-primary">
            <UserPlus size={22} aria-hidden />
          </div>
          <h1 className="text-xl font-bold text-fg">إنشاء حساب مشترك جديد</h1>
          <p className="text-sm text-fg-muted">
            سجّل حسابك في <span className="font-semibold text-fg">{academy.name}</span> وابدأ الاشتراك في المحتوى مباشرة.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="الاسم الكامل *"
            required
            placeholder="مثال: أحمد العتيبي"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            label="البريد الإلكتروني"
            type="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            label="رقم الجوال الدولي (بصيغة +966 أو +20)"
            placeholder="+966501234567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Select
            label="الدولة"
            options={COUNTRIES}
            value={country}
            onChange={(e) => setCountry(e.target.value)}
          />
          <Input
            label="كلمة المرور (٨ أحرف على الأقل) *"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Input
            label="تأكيد كلمة المرور *"
            type="password"
            required
            minLength={8}
            value={passwordConfirmation}
            onChange={(e) => setPasswordConfirmation(e.target.value)}
          />

          <Button type="submit" variant="primary" className="w-full" isLoading={submitting}>
            إنشاء الحساب والمتابعة
          </Button>
        </form>

        <p className="text-center text-xs text-fg-muted">
          عندك حساب مسبقاً؟{' '}
          <Link
            href={`/login?tenant=${encodeURIComponent(academy.slug)}`}
            className="font-semibold text-primary hover:underline"
          >
            سجّل دخولك من هنا
          </Link>
        </p>
      </Card>
    </div>
  );
}
