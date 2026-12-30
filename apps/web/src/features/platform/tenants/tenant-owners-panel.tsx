'use client';

import React, { useState } from 'react';
import { Copy, KeyRound, UserPlus } from 'lucide-react';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { useToast } from '../../../components/ui/toast';
import { getErrorMessage } from '../../../lib/error-message';
import { emailProblem } from '../../../lib/validation';
import type { Tenant } from '../../../types';
import { ConfirmationCancelled } from '../access/use-confirmed';
import { tenantControlApi, type OwnerInput, type TenantOwner } from './api';
import { loginUrl } from './labels';

type Run = <T>(request: () => Promise<T>) => Promise<T>;

/** Who signs in as the owner, with which email, and a new password when they cannot get in. */
export function TenantOwnersPanel({ tenant, owners, run, onChanged }: { tenant: Tenant; owners: TenantOwner[]; run: Run; onChanged: (owners: TenantOwner[]) => void }) {
  const toast = useToast();
  const [editing, setEditing] = useState<TenantOwner | 'new' | null>(owners.length === 0 ? 'new' : null);

  const copy = async () => {
    await navigator.clipboard?.writeText(loginUrl(tenant.slug));
    toast.success('انتسخ رابط الدخول');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-sunken px-4 py-3 text-sm">
        <span className="min-w-0">
          رابط الدخول: <span className="ltr-isolate break-all font-semibold">{loginUrl(tenant.slug)}</span>
        </span>
        <Button size="sm" variant="ghost" icon={<Copy size={16} aria-hidden />} onClick={() => void copy()}>نسخ</Button>
      </div>
      {tenant.status !== 'active' && (
        <p className="rounded-md bg-warning-subtle px-4 py-3 text-sm text-warning-subtle-fg">المؤسسة موقّفة الآن، فما يقدر أحد يدخلها حتى لو بياناته صحيحة. فعّلها من الجدول أولاً.</p>
      )}
      {owners.length === 0 && <p className="text-sm text-fg-muted">ما فيه حساب مالك لهذه المؤسسة، فما يقدر أحد يديرها. أضف واحد.</p>}

      {owners.map((owner) =>
        editing !== 'new' && editing?.id === owner.id ? (
          <OwnerForm key={owner.id} tenant={tenant} owner={owner} run={run} onCancel={() => setEditing(null)}
            onSaved={(saved) => { onChanged(owners.map((o) => (o.id === saved.id ? saved : o))); setEditing(null); }} />
        ) : (
          <div key={owner.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border px-4 py-3">
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-fg">{owner.name} {owner.status !== 'active' && <Badge variant="danger">موقوف</Badge>}</p>
              <p className="ltr-isolate break-all text-fg-muted">{owner.email ?? owner.phone ?? 'بدون بريد'}</p>
            </div>
            <Button size="sm" variant="secondary" icon={<KeyRound size={16} aria-hidden />} onClick={() => setEditing(owner)}>تغيير بيانات الدخول</Button>
          </div>
        ),
      )}

      {editing === 'new' ? (
        <OwnerForm tenant={tenant} owner={null} run={run} onCancel={owners.length > 0 ? () => setEditing(null) : undefined}
          onSaved={(saved) => { onChanged([...owners, saved]); setEditing(null); }} />
      ) : (
        <Button size="sm" variant="ghost" icon={<UserPlus size={16} aria-hidden />} onClick={() => setEditing('new')}>إضافة مالك آخر</Button>
      )}
    </div>
  );
}

function OwnerForm({ tenant, owner, run, onSaved, onCancel }: { tenant: Tenant; owner: TenantOwner | null; run: Run; onSaved: (owner: TenantOwner) => void; onCancel?: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(owner?.name ?? '');
  const [email, setEmail] = useState(owner?.email ?? '');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = !name.trim() ? 'اكتب الاسم.' : emailProblem(email)
      ?? ((!owner && !password) || (password && password.length < 8) ? 'كلمة المرور لا تقل عن ٨ أحرف.' : null);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const data: OwnerInput = { name: name.trim(), email: email.trim(), ...(password ? { password } : {}), ...(owner && owner.status !== 'active' ? { status: 'active' as const } : {}) };
      const saved = await run(() => (owner ? tenantControlApi.updateOwner(tenant.id, owner.id, data) : tenantControlApi.addOwner(tenant.id, data)));
      toast.success(owner ? 'انحفظت بيانات الدخول' : 'انضاف المالك', 'يقدر يدخل بها من رابط الدخول الآن.');
      onSaved(saved);
    } catch (err) {
      if (!(err instanceof ConfirmationCancelled)) setError(getErrorMessage(err, 'ما قدرنا نحفظ بيانات الدخول'));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void save(e)} className="space-y-4 rounded-md border border-primary/30 px-4 py-4" autoComplete="off" noValidate>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="الاسم" value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />
        <Input label="البريد الإلكتروني" type="email" dir="ltr" value={email} autoComplete="off" onChange={(e) => setEmail(e.target.value)} />
      </div>
      <Input label={owner ? 'كلمة مرور جديدة' : 'كلمة المرور'} type="password" dir="ltr" value={password} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)}
        helperText={owner ? 'اتركها فاضية لو ما تبي تغيّرها. تغييرها يطلّعه من كل الأجهزة.' : '٨ أحرف على الأقل.'} />
      {owner && owner.status !== 'active' && <p className="text-sm text-fg-muted">الحساب موقوف، والحفظ يفعّله.</p>}
      {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>إلغاء</Button>}
        <Button type="submit" isLoading={saving}>{owner ? 'احفظ' : 'أضف المالك'}</Button>
      </div>
    </form>
  );
}
