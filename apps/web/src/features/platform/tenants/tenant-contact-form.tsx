'use client';

import React, { useState } from 'react';
import { Button } from '../../../components/ui/button';
import { Checkbox } from '../../../components/ui/checkbox';
import { Input } from '../../../components/ui/input';
import { useToast } from '../../../components/ui/toast';
import { getErrorMessage } from '../../../lib/error-message';
import type { Tenant } from '../../../types';
import { tenantControlApi, type TenantContact } from './api';

const FIELDS = [
  { key: 'phone', label: 'رقم الاتصال', type: 'tel', placeholder: '+966500000000' },
  { key: 'whatsapp', label: 'رقم الواتساب', type: 'tel', placeholder: '+966500000000' },
  { key: 'email', label: 'بريد التواصل', type: 'email', placeholder: 'name@example.com' },
] as const;

/** OD-74: what visitors of the account's public page use to reach it. An account with no contact email starts with its owner's. */
export function TenantContactForm({ tenant, contact, ownerEmail, onSaved, onBusy }: {
  tenant: Tenant;
  contact: TenantContact;
  ownerEmail: string | null;
  onSaved: (tenant: Tenant, contact: TenantContact) => void;
  onBusy: (busy: boolean) => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState(() => (!contact.email && ownerEmail ? { ...contact, email: ownerEmail, email_published: true } : contact));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<TenantContact>) => setForm((f) => ({ ...f, ...patch }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onBusy(true);
    setError(null);
    const clean: TenantContact = {
      ...form,
      phone: form.phone?.replace(/[\s-]/g, '') || null,
      whatsapp: form.whatsapp?.replace(/[\s-]/g, '') || null,
      email: form.email?.trim().toLowerCase() || null,
    };
    try {
      onSaved(await tenantControlApi.saveContact(tenant.id, clean), clean);
      toast.success('انحفظت بيانات التواصل');
    } catch (err) {
      setError(getErrorMessage(err, 'ما قدرنا نحفظ بيانات التواصل'));
    } finally {
      setSaving(false);
      onBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void save(e)} className="space-y-4 rounded-md border border-border bg-surface-sunken p-4" noValidate>
      <div>
        <h3 className="text-sm font-bold text-fg">بيانات التواصل</h3>
        <p className="text-xs text-fg-muted">تظهر لزوار الصفحة العامة. اكتب الرقم بمفتاح الدولة.</p>
      </div>
      {FIELDS.map(({ key, label, type, placeholder }) => (
        <div key={key} className="space-y-2">
          <Input label={label} type={type} dir="ltr" maxLength={255} placeholder={placeholder} value={form[key] ?? ''} onChange={(e) => set({ [key]: e.target.value })} />
          <Checkbox label="يظهر في الصفحة العامة" checked={form[`${key}_published`]} onChange={(e) => set({ [`${key}_published`]: e.target.checked })} />
        </div>
      ))}
      {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
      <div className="flex justify-end">
        <Button type="submit" isLoading={saving}>احفظ بيانات التواصل</Button>
      </div>
    </form>
  );
}
