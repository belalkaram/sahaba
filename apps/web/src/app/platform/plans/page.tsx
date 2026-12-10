'use client';

import React, { useState } from 'react';
import { PageHeader } from '../../../components/ui/page-header';
import { Tabs } from '../../../components/ui/tabs';
import { TenantPlansTab } from '../../../features/platform-plans/components/tenant-plans-tab';
import { PlatformInvoicesTab } from '../../../features/platform-plans/components/platform-invoices-tab';

/**
 * SEG-6 / SEG-9 (ADR-012 §5): super admin console for per-tenant platform plans
 * (monthly / lifetime) and platform invoice verification.
 */
export default function PlatformPlansPage() {
  const [tab, setTab] = useState<'plans' | 'invoices'>('plans');

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title="خطط وفواتير المنصة"
        description="تحديد باقة كل مشترك (شهري أو دفعة واحدة / مدى الحياة) ومراجعة إيصالات سداد فواتير المنصة (ADR-012 §5)."
        breadcrumbs={[{ label: 'لوحة المنصة', href: '/platform/dashboard' }, { label: 'خطط وفواتير المنصة' }]}
      />

      <Tabs
        variant="underline"
        activeTab={tab}
        onChange={(t) => setTab(t as 'plans' | 'invoices')}
        tabs={[
          { id: 'plans', label: 'خطط المشتركين' },
          { id: 'invoices', label: 'فواتير المنصة' },
        ]}
      />

      {tab === 'plans' ? <TenantPlansTab /> : <PlatformInvoicesTab />}
    </div>
  );
}
