'use client';

import React, { useState } from 'react';
import { CheckCircle2, Copy } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Modal } from '../../../components/ui/modal';
import { Select } from '../../../components/ui/select';
import { useToast } from '../../../components/ui/toast';
import { getErrorMessage } from '../../../lib/error-message';
import { platformApi } from '../../../lib/platform-api';
import { emailProblem, newAccountCodeProblem, typedAccountCode } from '../../../lib/validation';
import type { Tenant } from '../../../types';
import { loginUrl, ORGANIZATION_KINDS } from '../tenants/labels';

const TYPES = [
  { value: 'organization', label: 'مؤسسة تعليمية' },
  { value: 'individual_teacher', label: 'معلم مستقل' },
  { value: 'content_creator', label: 'صانع محتوى' },
];

const EMPTY = { name: '', slug: '', type: 'organization', kind: 'center', domain: '', ownerName: '', ownerEmail: '', ownerPassword: '', phone: '' };
type Form = typeof EMPTY;

function problemsOf(form: Form): Partial<Record<keyof Form, string>> {
  const found: Partial<Record<keyof Form, string | null>> = {
    name: form.name.trim() ? null : 'اكتب اسم الحساب.',
    slug: newAccountCodeProblem(form.slug),
    ownerName: form.ownerName.trim() ? null : 'اكتب اسم المالك.',
    ownerEmail: emailProblem(form.ownerEmail),
    ownerPassword: form.ownerPassword.length >= 8 ? null : 'كلمة المرور لا تقل عن ٨ أحرف.',
  };
  return Object.fromEntries(Object.entries(found).filter(([, problem]) => problem)) as Partial<Record<keyof Form, string>>;
}

/** Creates an account with its owner, then shows exactly what the owner signs in with. Mount it only while it is open. */
export function CreateTenantModal({ onClose, onCreated }: { onClose: () => void; onCreated: (tenant: Tenant) => void }) {
  const [form, setForm] = useState<Form>(EMPTY);
  const [problems, setProblems] = useState<Partial<Record<keyof Form, string>>>({});
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Tenant | null>(null);
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = problemsOf(form);
    setProblems(found);
    setError(null);
    if (Object.keys(found).length > 0) return;
    setCreating(true);
    try {
      const tenant = await platformApi.provisionTenant({
        name: form.name.trim(),
        slug: form.slug,
        type: form.type,
        organization_kind: form.type === 'organization' ? form.kind : undefined,
        domain: form.domain.trim() || undefined,
        contact_phone: form.phone.replace(/[\s-]/g, '') || undefined,
        owner: { name: form.ownerName.trim(), email: form.ownerEmail.trim(), password: form.ownerPassword },
      });
      setCreated(tenant);
      onCreated(tenant);
    } catch (err) {
      setError(getErrorMessage(err, 'ما قدرنا ننشئ الحساب'));
    } finally {
      setCreating(false);
    }
  };

  if (created) return <CreatedAccount tenant={created} email={form.ownerEmail.trim().toLowerCase()} onClose={onClose} />;

  return (
    <Modal isOpen onClose={() => !creating && onClose()} title="إضافة مؤسسة أو معلم" subtitle="ينشأ الحساب ببياناته المعزولة، ومعه حساب المالك اللي يدخل به." size="lg">
      <form onSubmit={(e) => void submit(e)} className="space-y-5 text-start" autoComplete="off" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label="نوع الحساب" options={TYPES} value={form.type} onValueChange={(type) => set({ type })} />
          {form.type === 'organization' && <Select label="تصنيف المؤسسة" options={ORGANIZATION_KINDS} value={form.kind} onValueChange={(kind) => set({ kind })} />}
          <Input label="اسم الحساب" required value={form.name} error={problems.name} placeholder="مثال: مدارس القمة" onChange={(e) => set({ name: e.target.value })} />
          <Input label="كود الحساب" required dir="ltr" value={form.slug} error={problems.slug} placeholder="al-qimmah" autoCapitalize="none" spellCheck={false}
            helperText="حروف إنجليزية وأرقام. يكتبه المالك والطلاب في صفحة الدخول." onChange={(e) => set({ slug: typedAccountCode(e.target.value) })} />
          <Input label="نطاق خاص (اختياري)" dir="ltr" value={form.domain} placeholder="academy.example.com" onChange={(e) => set({ domain: e.target.value })} />
        </div>

        <fieldset className="space-y-4 rounded-md border border-border bg-surface-sunken p-4">
          <legend className="px-1 text-sm font-bold text-fg">حساب المالك</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="اسم المالك" required value={form.ownerName} error={problems.ownerName} autoComplete="off" onChange={(e) => set({ ownerName: e.target.value })} />
            <Input label="البريد الإلكتروني" type="email" required dir="ltr" value={form.ownerEmail} error={problems.ownerEmail} autoComplete="off" placeholder="name@example.com" onChange={(e) => set({ ownerEmail: e.target.value })} />
          </div>
          <Input label="رقم التواصل (اختياري)" type="tel" dir="ltr" value={form.phone} placeholder="+966500000000" autoComplete="off"
            helperText="بمفتاح الدولة. يظهر هو والبريد في الصفحة العامة للحساب." onChange={(e) => set({ phone: e.target.value })} />
          {/* new-password: the browser must not fill in the super admin's own password here. */}
          <Input label="كلمة المرور" type="password" required dir="ltr" value={form.ownerPassword} error={problems.ownerPassword} autoComplete="new-password"
            helperText="٨ أحرف على الأقل. اضغط العين لتتأكد منها، فما تظهر مرة ثانية." onChange={(e) => set({ ownerPassword: e.target.value })} />
        </fieldset>

        {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
        {creating && <p role="status" className="text-sm text-fg-muted">ننشئ الحساب وقاعدة بياناته، ممكن تاخذ دقيقة. لا تقفل الصفحة.</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={creating}>إلغاء</Button>
          <Button type="submit" isLoading={creating}>أنشئ الحساب</Button>
        </div>
      </form>
    </Modal>
  );
}

function CreatedAccount({ tenant, email, onClose }: { tenant: Tenant; email: string; onClose: () => void }) {
  const toast = useToast();
  const url = loginUrl(tenant.slug);
  const copy = async () => {
    await navigator.clipboard?.writeText(`رابط الدخول: ${url}\nكود الحساب: ${tenant.slug}\nالبريد: ${email}`);
    toast.success('انتسخت بيانات الدخول');
  };

  return (
    <Modal isOpen onClose={onClose} title={`«${tenant.name}» جاهز`} size="md">
      <div className="space-y-5 text-start">
        <p className="flex items-center gap-2 text-sm font-semibold text-success"><CheckCircle2 size={20} aria-hidden /> انسجّل الحساب، ويقدر المالك يدخل الآن بهذه البيانات:</p>
        <dl className="space-y-3 rounded-md border border-border bg-surface-sunken p-4 text-sm">
          {[['رابط الدخول', url], ['كود الحساب', tenant.slug], ['البريد', email]].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-fg-muted">{label}</dt>
              <dd className="ltr-isolate break-all font-semibold text-fg">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-fg-muted">كلمة المرور هي اللي كتبتها. لو ضاعت، غيّرها من «إدارة» ثم «حسابات الدخول».</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" icon={<Copy size={16} aria-hidden />} onClick={() => void copy()}>نسخ بيانات الدخول</Button>
          <Button onClick={onClose}>تم</Button>
        </div>
      </div>
    </Modal>
  );
}
