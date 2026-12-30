'use client';

import React, { useState } from 'react';
import { Switch } from '../../../components/ui/switch';
import { useToast } from '../../../components/ui/toast';
import type { Tenant } from '../../../types';
import { tenantControlApi } from './api';

/** OD-40/OD-72: whether the platform's home page shows this account, and whether it comes first there. */
export function TenantListing({ tenant, onUpdated }: { tenant: Tenant; onUpdated: (tenant: Tenant) => void }) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const listed = Boolean(tenant.is_listed);

  const change = async (field: 'is_listed' | 'is_featured', value: boolean) => {
    setSaving(true);
    try {
      onUpdated({ ...tenant, ...(await tenantControlApi.setListing(tenant.id, field, value)) });
      toast.success('انحفظ الظهور', 'التغيير يوصل للزوار خلال ٥ دقايق.');
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نغيّر الظهور');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 rounded-lg border border-border bg-surface-sunken p-4">
      <Switch
        id="tenant-listed"
        checked={listed}
        disabled={saving}
        onChange={(v) => void change('is_listed', v)}
        label="تظهر في موقع سحابة الرئيسي"
        description={tenant.status === 'active' ? 'في الصفحة الرئيسية وفي قائمة الأكاديميات. المؤسسة تقدر تغيّره من «صفحتي العامة».' : 'المؤسسة موقوفة، فما تظهر للزوار لين تتفعّل.'}
      />
      <Switch id="tenant-featured" checked={Boolean(tenant.is_featured)} disabled={saving || !listed} onChange={(v) => void change('is_featured', v)} label="مميزة: تطلع قبل غيرها" />
    </div>
  );
}
