'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ErrorState } from '../../../components/ui/error-state';
import { Modal } from '../../../components/ui/modal';
import { Skeleton } from '../../../components/ui/skeleton';
import { Tabs } from '../../../components/ui/tabs';
import { getErrorMessage } from '../../../lib/error-message';
import type { Tenant } from '../../../types';
import { useConfirmed } from '../access/use-confirmed';
import { SeatsEditor } from '../capacity/seats-editor';
import { usePlatformCan } from '../platform-session';
import { tenantControlApi, type TenantOverview } from './api';
import { TenantContactForm } from './tenant-contact-form';
import { TenantDetailsForm } from './tenant-details-form';
import { TenantListing } from './tenant-listing';
import { TenantOwnersPanel } from './tenant-owners-panel';
import { TenantRemovalPanel } from './tenant-removal-panel';

type Tab = 'details' | 'seats' | 'owners' | 'removal';

/** OD-70: everything the super admin controls about one account. */
export function ManageTenantModal({ tenant, onClose, onUpdated, onDeleted }: {
  tenant: Tenant;
  onClose: () => void;
  onUpdated: (tenant: Tenant) => void;
  onDeleted: (id: string) => void;
}) {
  const canDelete = usePlatformCan('tenants.delete');
  const canSeats = usePlatformCan('capacity.manage');
  const canList = usePlatformCan('directory.manage');
  const [tab, setTab] = useState<Tab>('details');
  const [busy, setBusy] = useState(false);
  const [overview, setOverview] = useState<TenantOverview | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { run, dialog } = useConfirmed('هذا إجراء حساس، فنحتاج كلمة مرورك مرة ثانية.');

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setOverview(await tenantControlApi.overview(tenant.id));
    } catch (err) {
      setFailed(getErrorMessage(err, 'جرّب مرة ثانية بعد شوي.'));
    }
  }, [tenant.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const tabs = [
    { id: 'details', label: 'البيانات' },
    ...(canSeats ? [{ id: 'seats', label: 'المقاعد' }] : []),
    { id: 'owners', label: 'حسابات الدخول' },
    ...(canDelete ? [{ id: 'removal', label: 'المسح والحذف' }] : []),
  ];

  return (
    <>
      <Modal isOpen onClose={() => !busy && onClose()} title={`إدارة «${tenant.name}»`} subtitle={`كود الحساب: ${tenant.slug}`} size="lg">
        <div className="space-y-5 text-start">
          <Tabs fullWidth tabs={tabs} activeTab={tab} onChange={(id) => !busy && setTab(id as Tab)} />
          {tab === 'details' ? (
            <>
              {canList && <TenantListing tenant={tenant} onUpdated={onUpdated} />}
              <TenantDetailsForm tenant={tenant} onUpdated={onUpdated} onBusy={setBusy} />
              {failed ? (
                <ErrorState title="ما قدرنا نقرأ بيانات المؤسسة" description={failed} onRetry={() => void load()} />
              ) : !overview ? (
                <Skeleton className="h-40 w-full" />
              ) : (
                <TenantContactForm tenant={tenant} contact={overview.contact} ownerEmail={overview.owners[0]?.email ?? null} onBusy={setBusy}
                  onSaved={(updated, contact) => { onUpdated(updated); setOverview({ ...overview, contact }); }} />
              )}
            </>
          ) : tab === 'seats' ? (
            <SeatsEditor tenantId={tenant.id} onBusy={setBusy} />
          ) : failed ? (
            <ErrorState title="ما قدرنا نقرأ بيانات المؤسسة" description={failed} onRetry={() => void load()} />
          ) : !overview ? (
            <Skeleton className="h-40 w-full" />
          ) : tab === 'owners' ? (
            <TenantOwnersPanel tenant={tenant} owners={overview.owners} run={run} onChanged={(owners) => { setOverview({ ...overview, owners }); void load(); }} />
          ) : (
            <TenantRemovalPanel tenant={tenant} counts={overview.counts} hasOwner={overview.owners.length > 0} run={run} onBusy={setBusy} onWiped={() => void load()} onDeleted={() => onDeleted(tenant.id)} />
          )}
        </div>
      </Modal>
      {dialog}
    </>
  );
}
