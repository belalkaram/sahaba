'use client';

import React, { useEffect, useState } from 'react';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { DataState } from '../../../components/ui/data-state';
import { ShieldIcon, CheckCircleIcon } from '../../../components/icons';
import { adminApi, type TenantCurrentInfo } from '../../../lib/admin-api';
import { useAuth } from '../../../context/auth-context';
import { usePageLabel } from '../../../hooks/use-page-access';
import { useTenantKind } from '../../../hooks/useTenantKind';
import { ImageUploader } from '../../../components/ui/image-uploader';
import { mediaSrc } from '../../../lib/media-src';
import { Switch } from '../../../components/ui/switch';

import { Check } from 'lucide-react';
import { TenantNotificationEmail } from '../../../features/notifications/tenant-notification-email';

const HEX = /^#[0-9a-fA-F]{6}$/;

export default function TenantSettingsPage() {
  const { refreshSession } = useAuth();
  const kind = useTenantKind();
  const title = usePageLabel('admin.settings');
  // ADR-012: a creator's subscribers sign in with email/mobile + password; there are no access codes.
  const creator = kind.isCreator;
  const [tenant, setTenant] = useState<TenantCurrentInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Form State
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#0C7F6D');
  const [secondaryColor, setSecondaryColor] = useState('#4D7C0F');
  const [authMode, setAuthMode] = useState('hybrid');
  const [acceptsRegistrations, setAcceptsRegistrations] = useState(false);

  const loadSettings = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await adminApi.getTenantCurrent();
      setTenant(data);
      setName(data.name || '');
      setTagline(data.brand_tagline || '');
      setLogoUrl(data.logo_url || '');
      setPrimaryColor(data.primary_color || '#0C7F6D');
      setSecondaryColor(data.secondary_color || '#4D7C0F');
      setAuthMode(data.auth_mode || 'hybrid');
      setAcceptsRegistrations(Boolean(data.accepts_registrations));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'ما قدرنا نحمّل الإعدادات');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  // An uploaded logo is changed by its own buttons; only a pasted link belongs to the form.
  const uploadedLogo = logoUrl.includes('/public/academy/logo');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccess(false);
    setError(null);

    try {
      const res = await adminApi.updateTenantSettings({
        name,
        brand_tagline: tagline.trim() || null,
        logo_url: uploadedLogo ? undefined : logoUrl.trim() || null,
        primary_color: primaryColor,
        secondary_color: secondaryColor,
        auth_mode: authMode,
        accepts_registrations: acceptsRegistrations,
      });
      setTenant(res.tenant);
      await refreshSession();
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'ما قدرنا نحفظ الإعدادات');
    } finally {
      setSaving(false);
    }
  };

  const moduleLabels: Record<string, string> = {
    core: 'النظام الأساسي وإدارة المستخدمين',
    courses: 'المواد والدروس الرقمية',
    attendance: 'الحصص والحضور والغياب',
    offline: 'المقرات والفروع والقاعات',
    billing: 'الاشتراكات وإيصالات الدفع',
    credentials: 'أكواد الدخول وأجهزة الطلاب',
    assessment: 'الاختبارات والواجبات والتصحيح',
    meetings: 'الفصول الافتراضية والاجتماعات',
    analytics: 'التقارير والتحليلات',
  };

  if (loading) {
    return (
      <div className="py-12">
        <DataState state="loading" message="نجيب الإعدادات..." />
      </div>
    );
  }

  if (error && !tenant) {
    return (
      <div className="py-12">
        <DataState state="error" message={error} onRetry={loadSettings} />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-fg tracking-tight flex items-center gap-2">
          <ShieldIcon size={24} className="text-primary" />
          {title}
        </h1>
        <p className="text-sm text-secondary mt-1">
          {creator ? 'غيّر الألوان والشعار، وشوف وش مفعّل عندك.' : 'غيّر الألوان والشعار وطريقة الدخول، وشوف وش مفعّل عندك.'}
        </p>
      </div>

      {success && (
        <div className="p-4 rounded-lg bg-primary/10 border border-primary/20 text-primary-subtle-fg text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircleIcon size={18} />
          <span>انحفظت الإعدادات!</span>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-lg bg-danger/10 border border-danger/20 text-danger text-xs">
          {error}
        </div>
      )}

      <TenantNotificationEmail />

      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Settings Column */}
          <div className="space-y-6 lg:col-span-2">
            {/* General Info */}
            <Card className="p-6 space-y-4">
              <h2 className="text-base font-bold text-fg border-b border-border pb-3">
                {creator ? '١. بيانات صفحتي' : '١. بيانات المؤسسة'}
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    {creator ? 'اسم صفحتك *' : 'اسم المؤسسة التعليمية *'}
                  </label>
                  <input aria-label={creator ? 'اسم صفحتك' : 'اسم المؤسسة التعليمية'}
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-xs text-fg focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    وصف قصير أو شعار نصي
                  </label>
                  <input aria-label="وصف قصير أو شعار نصي"
                    type="text"
                    placeholder="مثلاً: منارة العلم نحو المستقبل"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-xs text-fg focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    {creator ? 'شعار صفحتك' : 'شعار المؤسسة'}
                  </label>
                  <ImageUploader
                    shape="logo"
                    label="ارفع الشعار"
                    hint="الشعار يطلع في القائمة الجانبية وفي صفحتك العامة (JPG أو PNG أو WebP، لين ٣ ميجابايت)"
                    hasImage={Boolean(logoUrl)}
                    src={mediaSrc(logoUrl)}
                    onUpload={async (file) => {
                      const res = await adminApi.uploadTenantLogo(file);
                      setTenant(res.tenant);
                      setLogoUrl(res.logo_url);
                      await refreshSession();
                    }}
                    onRemove={async () => {
                      const res = await adminApi.deleteTenantLogo();
                      setTenant(res.tenant);
                      setLogoUrl('');
                      await refreshSession();
                    }}
                  />
                </div>

                {!uploadedLogo && (
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    أو حط رابط الشعار
                  </label>
                  <input aria-label="رابط الشعار"
                    type="url"
                    placeholder="https://example.com/logo.png"
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-xs text-fg focus:outline-none focus:border-primary font-mono"
                    dir="ltr"
                  />
                </div>
                )}
              </div>
            </Card>

            {/* Visual Branding & Colors */}
            <Card className="p-6 space-y-4">
              <h2 className="text-base font-bold text-fg border-b border-border pb-3">
                ٢. الألوان
              </h2>
              <p className="text-xs text-fg-muted">
                هذي الألوان تطلع في لوحتك وفي صفحتك العامة مع بعض.{' '}
                {tenant && (
                  <a href={`/a/${tenant.slug}`} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">
                    شوف صفحتك العامة
                  </a>
                )}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    اللون الأساسي
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      aria-label="اللون الأساسي"
                      type="color"
                      value={HEX.test(primaryColor) ? primaryColor : '#000000'}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="h-10 w-12 rounded-sm cursor-pointer bg-transparent border-0"
                    />
                    <input
                      aria-label="كود اللون الأساسي"
                      type="text"
                      required
                      pattern="#[0-9a-fA-F]{6}"
                      title="اكتب اللون كذا: ‎#0C7F6D"
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="w-full bg-background border border-border rounded-md px-3 py-2 text-xs text-fg font-mono focus:outline-none focus:border-primary"
                      dir="ltr"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    اللون الثانوي
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      aria-label="اللون الثانوي"
                      type="color"
                      value={HEX.test(secondaryColor) ? secondaryColor : '#000000'}
                      onChange={(e) => setSecondaryColor(e.target.value)}
                      className="h-10 w-12 rounded-sm cursor-pointer bg-transparent border-0"
                    />
                    <input
                      aria-label="كود اللون الثانوي"
                      type="text"
                      required
                      pattern="#[0-9a-fA-F]{6}"
                      title="اكتب اللون كذا: ‎#0C7F6D"
                      value={secondaryColor}
                      onChange={(e) => setSecondaryColor(e.target.value)}
                      className="w-full bg-background border border-border rounded-md px-3 py-2 text-xs text-fg font-mono focus:outline-none focus:border-primary"
                      dir="ltr"
                    />
                  </div>
                </div>
              </div>
            </Card>

            {/* Authentication Mode */}
            {!creator && (
            <>
            <Card className="p-6 space-y-4">
              <h2 className="text-base font-bold text-fg border-b border-border pb-3">
                ٣. كيف يدخل الطلاب؟
              </h2>

              <div className="space-y-3">
                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    authMode === 'hybrid'
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-background'
                  }`}
                >
                  <input
                    type="radio"
                    name="authMode"
                    value="hybrid"
                    checked={authMode === 'hybrid'}
                    onChange={(e) => setAuthMode(e.target.value)}
                    className="mt-1"
                  />
                  <div>
                    <span className="font-bold text-xs text-fg block">
                      الثنين (ننصح فيه)
                    </span>
                    <span className="text-xs text-secondary">
                      الطالب يدخل بكلمة المرور أو بكود الدخول المطبوع.
                    </span>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    authMode === 'password'
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-background'
                  }`}
                >
                  <input
                    type="radio"
                    name="authMode"
                    value="password"
                    checked={authMode === 'password'}
                    onChange={(e) => setAuthMode(e.target.value)}
                    className="mt-1"
                  />
                  <div>
                    <span className="font-bold text-xs text-fg block">
                      كلمة المرور بس
                    </span>
                    <span className="text-xs text-secondary">
                      الدخول العادي بالإيميل أو الجوال مع كلمة المرور.
                    </span>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    authMode === 'coupon'
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-background'
                  }`}
                >
                  <input
                    type="radio"
                    name="authMode"
                    value="coupon"
                    checked={authMode === 'coupon'}
                    onChange={(e) => setAuthMode(e.target.value)}
                    className="mt-1"
                  />
                  <div>
                    <span className="font-bold text-xs text-fg block">
                      أكواد الدخول بس
                    </span>
                    <span className="text-xs text-secondary">
                      ينفع للطلاب الصغار: يدخلون بكود الطالب أو بطاقته المطبوعة.
                    </span>
                  </div>
                </label>
              </div>
            </Card>
            </>
            )}
          </div>

          {/* Right Column: Live Preview & Modules */}
          <div className="space-y-6 lg:col-span-1">
            {/* Live Branding Preview */}
            <Card className="p-5 space-y-4">
              <h2 className="text-sm font-bold text-fg border-b border-border pb-2">
                معاينة الشكل
              </h2>

              <div className="p-4 rounded-md border border-border bg-background space-y-3">
                <div className="flex items-center gap-2">
                  <div
                    className="h-8 w-8 rounded-sm flex items-center justify-center font-bold text-fg text-xs shadow"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {name ? name.charAt(0) : 'L'}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-fg">{name || 'اسم مؤسستك'}</div>
                    <div className="text-xs text-secondary">
                      {tagline || (creator ? 'شعار صفحتك' : 'شعار المؤسسة التعليمية')}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    className="px-3 py-1.5 rounded-sm text-fg text-xs font-medium shadow-sm transition-transform active:scale-95"
                    style={{ backgroundColor: primaryColor }}
                  >
                    زر رئيسي
                  </button>
                  <button
                    type="button"
                    className="px-3 py-1.5 rounded-sm text-fg text-xs font-medium shadow-sm"
                    style={{ backgroundColor: secondaryColor }}
                  >
                    زر ثانوي
                  </button>
                </div>
              </div>
            </Card>

            {/* Read-only Modules List */}
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <h2 className="text-sm font-bold text-fg">وش مفعّل عندك</h2>
                <Badge variant="neutral">للقراءة فقط</Badge>
              </div>

              <p className="text-xs text-secondary leading-relaxed">
                تفعيل أو إيقاف الأنظمة يكون من إدارة المنصة بس (Platform
                Console).
              </p>

              <div className="space-y-1.5 pt-1">
                {tenant?.features && tenant.features.length > 0 ? (
                  tenant.features.map((feat) => (
                    <div
                      key={feat}
                      className="p-2 rounded-sm bg-background border border-border text-xs flex items-center justify-between"
                    >
                      <span className="text-fg font-medium">
                        {moduleLabels[feat] || feat}
                      </span>
                      <span className="text-primary font-bold"><Check size={16} strokeWidth={1.75} aria-hidden /></span>
                    </div>
                  ))
                ) : (
                  <div className="text-xs text-secondary py-2">ما فيه شي مفعّل حالياً.</div>
                )}
              </div>
            </Card>
          </div>
        </div>

        <Card className="p-6 rounded-xl space-y-3">
          <Switch
            checked={acceptsRegistrations}
            onChange={setAcceptsRegistrations}
            label="استقبل طلبات تسجيل من صفحتك العامة"
            description="إذا فعّلته، مؤسستك تطلع في قائمة التسجيل، والطلبات توصلك في «طلبات التسجيل» وتقبلها أو ترفضها."
          />
        </Card>

        {/* Submit */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-lg text-xs font-semibold bg-primary hover:bg-primary-hover text-primary-fg transition-all shadow-lg shadow-primary/30 disabled:opacity-50"
          >
            {saving ? 'نحفظ الإعدادات...' : 'احفظ التعديلات'}
          </button>
        </div>
      </form>
    </div>
  );
}
