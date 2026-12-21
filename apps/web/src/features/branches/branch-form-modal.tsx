'use client';

import React, { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { Select } from '../../components/ui/select';
import { Switch } from '../../components/ui/switch';
import { Textarea } from '../../components/ui/textarea';
import type { Branch, BranchInput, BranchOwnership } from '../../lib/admin-api';
import { OWNERSHIP_LABELS } from './labels';

const EMPTY: BranchInput = {
  name: '', code: '', status: 'active', ownership: 'owned', host_name: '', address: '', city: '', map_url: '',
  contact_phone: '', manager_name: '', email: '', working_hours: '', notes: '',
};

function fromBranch(branch: Branch | null): BranchInput {
  if (!branch) return EMPTY;
  return Object.fromEntries(Object.entries(EMPTY).map(([key, empty]) => [key, branch[key as keyof BranchInput] ?? empty])) as BranchInput;
}

/** Blank text is stored as null, so an emptied field is really cleared. */
function clean(input: BranchInput): BranchInput {
  return Object.fromEntries(Object.entries(input).map(([key, value]) => [key, typeof value === 'string' ? value.trim() || null : value])) as BranchInput;
}

/** Mount it only while open (with a `key`), so it always starts from the branch it edits. */
export function BranchFormModal({ branch, onClose, onSave }: { branch: Branch | null; onClose: () => void; onSave: (input: BranchInput) => Promise<void> }) {
  const [form, setForm] = useState(() => fromBranch(branch));
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<BranchInput>) => setForm((f) => ({ ...f, ...patch }));
  const text = (key: Exclude<keyof BranchInput, 'status' | 'ownership'>) => ({ value: form[key] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ [key]: e.target.value }) });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(clean(form));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={() => !saving && onClose()} title={branch ? 'تعديل بيانات الفرع' : 'فرع جديد'} subtitle="بيانات الفرع والمسؤول عنه وكيف يوصلون له." size="lg">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="اسم الفرع" required maxLength={255} placeholder="مثلاً: فرع العليا" {...text('name')} />
          <Input label="كود الفرع" maxLength={50} dir="ltr" placeholder="OLAYA-01" {...text('code')} />
          <Select
            label="نوع المكان"
            value={form.ownership}
            onChange={(e) => set({ ownership: e.target.value as BranchOwnership })}
            options={Object.entries(OWNERSHIP_LABELS).map(([value, label]) => ({ value, label }))}
          />
          {form.ownership !== 'owned' && <Input label="اسم المركز أو المالك" maxLength={255} {...text('host_name')} />}
          <Input label="مسؤول الفرع" maxLength={255} {...text('manager_name')} />
          <Input label="جوال الفرع" type="tel" dir="ltr" maxLength={40} placeholder="05XXXXXXXX" {...text('contact_phone')} />
          <Input label="إيميل الفرع" type="email" dir="ltr" maxLength={255} {...text('email')} />
          <Input label="أوقات العمل" maxLength={255} placeholder="مثلاً: الأحد - الخميس، ٤ م إلى ٩ م" {...text('working_hours')} />
          <Input label="المدينة" maxLength={100} placeholder="الرياض" {...text('city')} />
          <Input label="رابط الموقع على الخريطة" type="url" dir="ltr" maxLength={500} placeholder="https://maps.app.goo.gl/..." {...text('map_url')} />
        </div>
        <Input label="العنوان بالتفصيل" maxLength={500} placeholder="طريق الملك فهد، مبنى ١٥" {...text('address')} />
        <Textarea label="ملاحظات" rows={3} maxLength={2000} value={form.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} />
        <Switch checked={form.status === 'active'} onChange={(on) => set({ status: on ? 'active' : 'inactive' })} label="الفرع شغّال" />
        <div className="flex justify-end gap-3 border-t border-border pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>إلغاء</Button>
          <Button type="submit" isLoading={saving}>{branch ? 'احفظ التعديلات' : 'ضيف الفرع'}</Button>
        </div>
      </form>
    </Modal>
  );
}
