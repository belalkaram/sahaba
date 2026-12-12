'use client';

/**
 * R2-5 — Self-Service School Registration
 * Calls real POST /public/register-school API with atomic tenant provisioning.
 * Zero mock setTimeout, handles real validation errors.
 */

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card } from '../../components/ui/card';
import { CheckCircleIcon, ShieldIcon } from '../../components/icons';
import { emailProblem, phoneProblem } from '../../lib/validation';
import { Input } from '../../components/ui/input';
import { apiClient, ApiError } from '../../lib/api-client';
import { publicApi } from '../../lib/public-api';

import { TriangleAlert } from 'lucide-react';
import { IconNext } from '../../components/icons/directional';
import { PublicPage } from '../../components/layout/public-chrome';
import { Select } from '../../components/ui/select';
/**
 * OD-26 (F6): an independent teacher is active at once (`status: 'active'`, tenant + login_url);
 * an organization is an application the platform team reviews first (`status: 'pending_review'`).
 */
interface RegistrationSuccessData {
  status: 'active' | 'pending_review';
  message: string;
  tenant?: { id: string; name: string; slug: string };
  application?: { id: string; name: string; slug: string };
  owner?: { email: string; name: string };
  login_url: string | null;
  /** Secret that opens /register-school/status; only returned for a pending organization. */
  tracking_code?: string;
}

export default function RegisterSchoolPage() {
  const [formData, setFormData] = useState({
    institutionName: '',
    slug: '',
    institutionType: 'individual_teacher',
    organizationKind: 'center',
    services: ['online', 'offline'] as string[],
    city: '',
    adminName: '',
    adminEmail: '',
    adminPhone: '',
    password: '',
    honeypot: '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<RegistrationSuccessData | null>(null);
  const [creatorSignupEnabled, setCreatorSignupEnabled] = useState(false);

  useEffect(() => {
    publicApi
      .getConfig()
      .then((cfg) => setCreatorSignupEnabled(Boolean(cfg.creator_signup_enabled)))
      .catch(() => setCreatorSignupEnabled(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.institutionName || !formData.slug || !formData.adminName || !formData.adminEmail || !formData.password) {
      setError('عبّ الحقول المطلوبة كلها (اللي عليها *)');
      return;
    }

    // Same limits as the API (SchoolRegistrationController).
    const problem =
      (formData.institutionName.trim().length < 3 ? 'اسم المؤسسة لازم ٣ أحرف على الأقل.' : null) ??
      (/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(formData.slug.trim().toLowerCase())
        ? null
        : 'المعرّف من ٣ إلى ٤٠ حرف إنجليزي أو رقم أو شرطة، وما يبدأ أو ينتهي بشرطة.') ??
      (formData.adminName.trim().length < 2 ? 'اكتب اسمك الكامل.' : null) ??
      emailProblem(formData.adminEmail) ??
      phoneProblem(formData.adminPhone) ??
      (formData.password.length < 8 ? 'كلمة المرور لازم تكون ٨ أحرف أو أكثر.' : null);
    if (problem) {
      setError(problem);
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const effectiveServices = formData.institutionType === 'content_creator' ? ['online'] : formData.services;
      if (effectiveServices.length === 0) {
        setError('اختار خدمة وحدة على الأقل (أونلاين أو حضوري)');
        return;
      }

      const response = await apiClient.post<RegistrationSuccessData>('/public/register-school', {
        school_name: formData.institutionName.trim(),
        slug: formData.slug.trim().toLowerCase(),
        type: formData.institutionType,
        organization_kind: formData.institutionType === 'organization' ? formData.organizationKind : undefined,
        services: effectiveServices,
        city: formData.city.trim() || undefined,
        admin_name: formData.adminName.trim(),
        admin_email: formData.adminEmail.trim().toLowerCase(),
        admin_phone: formData.adminPhone.trim() || null,
        password: formData.password,
        _hp: formData.honeypot || null,
      });

      setSuccessData(response.data);
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'ما قدرنا نسجّل مؤسستك. جرّب مرة ثانية بعد شوي.';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PublicPage>
      <div className="py-12 px-6 relative overflow-hidden">
      {/* Background glow */}
      <div className="absolute top-10 left-1/2 -translate-x-1/2 w-[700px] h-[500px] bg-primary/10 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-2xl mx-auto relative z-10">
        {/* Navigation back */}
        

        {!successData ? (
          <Card className="p-8 md:p-10 border-border bg-card/60 backdrop-blur-xl shadow-xl">
            {/* Header */}
            <div className="text-center mb-8">
              <div className="h-12 w-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary-subtle-fg mx-auto mb-3 shadow-inner">
                <ShieldIcon size={24} />
              </div>
              <h1 className="text-2xl font-black text-fg">يا هلا! خلّنا نجهّز أكاديميتك</h1>
              <p className="text-xs text-secondary mt-1.5 leading-relaxed">
                دقايق وتكون مساحة مدرستك أو مركزك جاهزة على السحابة، بقاعدة بيانات خاصة فيك ومعزولة عن غيرك.
              </p>
            </div>

            {error && (
              <div className="mb-6 p-4 rounded-md bg-danger/10 border border-danger/20 text-danger text-xs text-center font-medium">
                
 <TriangleAlert size={16} strokeWidth={1.75} aria-hidden /> {error}
              </div>
            )}

            <form noValidate onSubmit={handleSubmit} className="space-y-6">
              {/* Honeypot field (hidden from humans) */}
              <input
                type="text"
                name="_hp"
                value={formData.honeypot}
                onChange={(e) => setFormData({ ...formData, honeypot: e.target.value })}
                className="hidden"
                tabIndex={-1}
                autoComplete="off"
              />

              {/* Step 1: Institution Info */}
              <div className="space-y-4">
                <span className="text-xs font-bold text-primary uppercase tracking-wider block">
                  ١. عرّفنا على مؤسستك
                </span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-secondary mb-1.5">
                      اسم المؤسسة أو المركز *
                    </label>
                    <input aria-label="اسم المؤسسة أو المركز"
                      type="text"
                      placeholder="مثال: أكاديمية النخبة للغات"
                      value={formData.institutionName}
                      onChange={(e) => setFormData({ ...formData, institutionName: e.target.value })}
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-primary"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-secondary mb-1.5">
                      المعرّف في الرابط (حروف إنجليزي بس) *
                    </label>
                    <input aria-label="المعرّف في الرابط (حروف إنجليزي بس)"
                      type="text"
                      placeholder="مثال: el-nokhba"
                      value={formData.slug}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                        })
                      }
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-primary font-mono placeholder-fg-subtle focus:outline-none focus:border-primary"
                      required
                    />
                    <span className="text-xs text-secondary block mt-1">
                      معرّف مؤسستك: {formData.slug || 'slug'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-secondary mb-1.5">
                      أنا... *
                    </label>
                    <Select className="w-full" aria-label="نوع الحساب"
                      value={formData.institutionType}
                      onChange={(e) => {
                        const nextType = e.target.value;
                        setFormData({
                          ...formData,
                          institutionType: nextType,
                          services: nextType === 'content_creator' ? ['online'] : formData.services,
                        });
                      }}
                    >
                      <option className="bg-surface text-fg py-1.5" value="individual_teacher">معلم مستقل</option>
                      <option className="bg-surface text-fg py-1.5" value="organization">مؤسسة تعليمية (مركز، أكاديمية، مدرسة...)</option>
                      {creatorSignupEnabled && (
                        <option className="bg-surface text-fg py-1.5" value="content_creator">صانع محتوى / مستقل (دورات أونلاين للبالغين)</option>
                      )}
                    </Select>
                  </div>

                  {formData.institutionType === 'organization' && (
                    <div>
                      <label className="block text-xs font-semibold text-secondary mb-1.5">
                        نوع المؤسسة *
                      </label>
                      <Select className="w-full" aria-label="نوع المؤسسة"
                        value={formData.organizationKind}
                        onChange={(e) => setFormData({ ...formData, organizationKind: e.target.value })}
                      >
                        <option className="bg-surface text-fg py-1.5" value="center">مركز تعليمي</option>
                        <option className="bg-surface text-fg py-1.5" value="academy">أكاديمية</option>
                        <option className="bg-surface text-fg py-1.5" value="school">مدرسة</option>
                        <option className="bg-surface text-fg py-1.5" value="institute">معهد</option>
                      </Select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-secondary mb-1.5">
                      المدينة
                    </label>
                    <input aria-label="المدينة"
                      type="text"
                      placeholder="مثال: الرياض، جدة، الدمام"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>

                {formData.institutionType !== 'content_creator' && (
                <div className="p-4 rounded-xl border border-border bg-surface-raised space-y-2">
                  <label className="block text-xs font-bold text-fg">
                    وش الخدمات اللي تحتاجها؟ (وحدة على الأقل) *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-border bg-surface cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={formData.services.includes('online')}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...formData.services, 'online']
                            : formData.services.filter((s) => s !== 'online');
                          setFormData({ ...formData, services: next });
                        }}
                        className="mt-0.5 rounded border-border text-primary focus:ring-primary"
                      />
                      <div>
                        <span className="font-bold text-fg block">أونلاين</span>
                        <span className="text-secondary text-[0.6875rem] block">مقررات وفيديوهات وحصص مباشرة واختبارات</span>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-border bg-surface cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={formData.services.includes('offline')}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...formData.services, 'offline']
                            : formData.services.filter((s) => s !== 'offline');
                          setFormData({ ...formData, services: next });
                        }}
                        className="mt-0.5 rounded border-border text-primary focus:ring-primary"
                      />
                      <div>
                        <span className="font-bold text-fg block">حضوري</span>
                        <span className="text-secondary text-[0.6875rem] block">تحضير بالـQR، فصول وحصص، قاعات وفروع، ومساعدين</span>
                      </div>
                    </label>
                  </div>
                </div>
                )}
              </div>

              {/* Step 2: Administrator Profile */}
              <div className="space-y-4 pt-4 border-t border-border">
                <span className="text-xs font-bold text-primary uppercase tracking-wider block">
                  ٢. بيانات صاحب الحساب (المدير)
                </span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-secondary mb-1.5">
                      اسمك الكامل *
                    </label>
                    <input aria-label="اسمك الكامل"
                      type="text"
                      placeholder="د. أحمد المحمدي"
                      value={formData.adminName}
                      onChange={(e) => setFormData({ ...formData, adminName: e.target.value })}
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-primary"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-secondary mb-1.5">
                      إيميل الإدارة *
                    </label>
                    <input aria-label="إيميل الإدارة"
                      type="email"
                      placeholder="admin@institution.edu"
                      value={formData.adminEmail}
                      onChange={(e) => setFormData({ ...formData, adminEmail: e.target.value })}
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-primary font-mono"
                      dir="ltr"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-secondary mb-1.5">
                      رقم الجوال
                    </label>
                    <input aria-label="رقم الجوال"
                      type="tel"
                      placeholder="+966 50 123 4567"
                      value={formData.adminPhone}
                      onChange={(e) => setFormData({ ...formData, adminPhone: e.target.value })}
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-primary font-mono"
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-secondary mb-1.5">
                      كلمة المرور (٨ أحرف أو أكثر) *
                    </label>
                    <Input aria-label="كلمة المرور (٨ أحرف أو أكثر)"
                      type="password"
                      autoComplete="new-password"
                      dir="ltr"
                      placeholder="••••••••••••"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-4">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-primary hover:bg-primary-hover text-primary-fg font-bold text-xs shadow-lg shadow-primary/30 transition-all active:scale-95 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <div className="h-4 w-4 rounded-full border-2 border-border border-t-white animate-spin" />
                      <span>لحظات... نجهّز مساحتك وقاعدة بياناتك</span>
                    </>
                  ) : (
                    <span>يلا نبدأ <IconNext size={16} /></span>
                  )}
                </button>
              </div>
            </form>
          </Card>
        ) : (
          <Card className="p-8 md:p-12 border-primary/30 bg-[color-mix(in_srgb,var(--pri)_15%,transparent)] backdrop-blur-xl text-center space-y-6">
            <div className="h-16 w-16 mx-auto rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-primary">
              <CheckCircleIcon size={32} />
            </div>

            {(() => {
              const pending = successData.status === 'pending_review';
              const record = successData.tenant ?? successData.application;
              const email = successData.owner?.email ?? formData.adminEmail.trim().toLowerCase();
              return (
                <>
                  <div>
                    <h2 className="text-2xl font-bold text-fg">
                      {pending ? 'وصلنا طلبك، وفريق المنصة بيراجعه' : 'مبروك! أكاديميتك جاهزة'}
                    </h2>
                    <p className="text-xs text-secondary mt-2">
                      {pending
                        ? 'تسجيل المؤسسات بيتراجع الأول. أول ما نوافق تقدر تدخل بالإيميل والباسورد اللي اخترتهم، ومحدش يقدر ياخد المعرّف ده وطلبك تحت المراجعة.'
                        : 'جهّزنا قاعدة بياناتك الخاصة وحساب المدير حقك. تقدر تسجّل دخولك الحين.'}
                    </p>
                  </div>

                  <div className="p-4 bg-background/80 rounded-xl border border-border text-start text-xs space-y-2">
                    <div className="flex justify-between py-1 border-b border-border/80">
                      <span className="text-secondary">المؤسسة:</span>
                      <span className="text-fg font-semibold">{record?.name}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/80">
                      <span className="text-secondary">المعرّف:</span>
                      <span className="text-primary font-mono font-bold">{record?.slug}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/80">
                      <span className="text-secondary">إيميل الإدارة:</span>
                      <span className="text-fg font-mono" dir="ltr">{email}</span>
                    </div>
                  </div>

                  {pending && successData.tracking_code && record && (
                    <div className="pt-2 flex justify-center">
                      <Link
                        href={`/register-school/status?slug=${encodeURIComponent(record.slug)}&code=${encodeURIComponent(successData.tracking_code)}`}
                        className="text-xs font-bold text-primary underline"
                      >
                        تابع حالة طلبك
                      </Link>
                    </div>
                  )}

                  {!pending && successData.tenant && (
                    <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                      <Link
                        href={`/login?tenant=${successData.tenant.slug}`}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3 rounded-lg bg-primary hover:bg-primary text-primary-fg font-bold text-xs shadow-lg shadow-primary/30 transition-all"
                      >
                        <span>ادخل حسابك الحين</span>
                        <span><IconNext size={16} /></span>
                      </Link>
                    </div>
                  )}
                </>
              );
            })()}
          </Card>
        )}
      </div>
    </div>
    </PublicPage>
  );
}
