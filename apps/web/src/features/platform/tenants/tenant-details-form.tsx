'use client';

import React, { useState } from 'react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Select } from '../../../components/ui/select';
import { useToast } from '../../../components/ui/toast';
import { getErrorMessage } from '../../../lib/error-message';
import { platformApi } from '../../../lib/platform-api';
import type { Tenant } from '../../../types';
import { ORGANIZATION_KINDS } from './labels';

const AUTH_MODES = [
  { value: 'hybrid', label: 'بكلمة المرور أو بكود الدخول' },
  { value: 'password', label: 'بكلمة المرور فقط' },
  { value: 'coupon', label: 'بكود الدخول فقط' },
];

export function TenantDetailsForm({ tenant, onUpdated, onBusy }: { tenant: Tenant; onUpdated: (tenant: Tenant) => void; onBusy: (busy: boolean) => void }) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: tenant.name,
    city: tenant.city ?? '',
    contact_phone: tenant.contact_phone ?? '',
    brand_tagline: tenant.brand_tagline ?? '',
    auth_mode: tenant.auth_mode ?? 'hybrid',
    organization_kind: tenant.organization_kind ?? 'center',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onBusy(true);
    setError(null);
    try {
      const { organization_kind, ...rest } = form;
      const updated = await platformApi.updateTenant(tenant.id, {
        ...rest,
        name: form.name.trim(),
        ...(tenant.type === 'organization' ? { organization_kind } : {}),
      });
      onUpdated(updated);
      toast.success('انحفظت بيانات المؤسسة');
    } catch (err) {
      setError(getErrorMessage(err, 'ما قدرنا نحفظ البيانات'));
    } finally {
      setSaving(false);
      onBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void save(e)} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="اسم المؤسسة" required maxLength={255} value={form.name} onChange={(e) => set({ name: e.target.value })} />
        {tenant.type === 'organization' && (
          <Select label="تصنيف المؤسسة" options={ORGANIZATION_KINDS} value={form.organization_kind} onValueChange={(v) => set({ organization_kind: v as typeof form.organization_kind })} />
        )}
        <Input label="المدينة" maxLength={100} value={form.city} onChange={(e) => set({ city: e.target.value })} />
        <Input label="جوال التواصل" dir="ltr" maxLength={50} value={form.contact_phone} onChange={(e) => set({ contact_phone: e.target.value })} />
        <Select label="طريقة الدخول" options={AUTH_MODES} value={form.auth_mode} onValueChange={(v) => set({ auth_mode: v as typeof form.auth_mode })} />
      </div>
      <Input label="الوصف القصير" maxLength={255} value={form.brand_tagline} onChange={(e) => set({ brand_tagline: e.target.value })} />
      {form.auth_mode === 'coupon' && (
        <p className="text-sm text-warning-subtle-fg">انتبه: مع «كود الدخول فقط» ما يقدر المدير ولا المعلمين يدخلون بالبريد وكلمة المرور.</p>
      )}
      {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
      <div className="flex justify-end">
        <Button type="submit" isLoading={saving} disabled={!form.name.trim()}>احفظ البيانات</Button>
      </div>
    </form>
  );
}
