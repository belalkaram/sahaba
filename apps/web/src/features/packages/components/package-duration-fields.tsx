'use client';

import React from 'react';
import { Input } from '../../../components/ui/input';
import { Select } from '../../../components/ui/select';
import { normalizeDigits } from '../../../lib/format';
import { packageDuration } from '../../../lib/package-duration';
import type { PackageFormData } from './package-form-modal';

const PRESETS = [
  { label: 'أسبوع', months: 0, days: 7 },
  { label: 'شهر', months: 1, days: 0 },
  { label: '٣ شهور', months: 3, days: 0 },
  { label: '٦ شهور', months: 6, days: 0 },
  { label: 'سنة', months: 12, days: 0 },
];

function toCount(value: string, max: number): number {
  return Math.min(max, Math.max(0, parseInt(normalizeDigits(value), 10) || 0));
}

/** How long one payment lasts. Any number of months and days, or one of the fixed choices. */
export function PackageDurationFields({ formData, onFormChange }: { formData: PackageFormData; onFormChange: (data: PackageFormData) => void }) {
  const custom = formData.billing_cycle === 'custom';
  const empty = custom && formData.duration_months + formData.duration_days < 1;
  const set = (patch: Partial<PackageFormData>) => onFormChange({ ...formData, ...patch });

  return (
    <fieldset className="space-y-3 rounded-md border border-border p-3">
      <legend className="px-1 text-sm font-bold text-fg">مدة الباقة</legend>
      <Select
        aria-label="طريقة حساب المدة"
        value={formData.billing_cycle}
        onChange={(e) => set({ billing_cycle: e.target.value })}
        options={[
          { value: 'custom', label: 'مدة أحددها بنفسي (شهور وأيام)' },
          { value: 'monthly', label: 'شهر ميلادي (من أول الشهر لآخره)' },
          { value: 'yearly', label: 'سنة من أول الشهر' },
          { value: 'one_time', label: 'دفعة واحدة بدون انتهاء' },
          // Older packages only: a term has no decided length, so it is not offered for new ones.
          ...(formData.billing_cycle === 'term' ? [{ value: 'term', label: 'ترم دراسي (باقة قديمة)' }] : []),
        ]}
      />
      {custom && (
        <>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => {
              const active = formData.duration_months === p.months && formData.duration_days === p.days;
              return (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => set({ duration_months: p.months, duration_days: p.days })}
                  className={`rounded-full border px-3 py-1 text-sm transition-colors ${active ? 'border-primary bg-primary-subtle text-primary-subtle-fg' : 'border-border text-fg-muted hover:text-fg'}`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input label="عدد الشهور" inputMode="numeric" value={String(formData.duration_months)} onChange={(e) => set({ duration_months: toCount(e.target.value, 60) })} />
            <Input label="عدد الأيام" inputMode="numeric" value={String(formData.duration_days)} onChange={(e) => set({ duration_days: toCount(e.target.value, 366) })} />
          </div>
          {empty ? (
            <p role="alert" className="text-sm text-danger">حدد المدة: يوم واحد على الأقل.</p>
          ) : (
            <p className="text-sm text-fg-muted">
              الاشتراك يشتغل <b className="text-fg">{packageDuration(formData)}</b> من يوم قبول الدفع. وإذا جدّد الطالب قبل ما تنتهي، تنضاف المدة على الباقي له.
            </p>
          )}
        </>
      )}
    </fieldset>
  );
}
