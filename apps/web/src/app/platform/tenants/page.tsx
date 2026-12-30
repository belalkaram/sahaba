'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { useConfirm } from '../../../components/ui/confirm-dialog';
import { ErrorState } from '../../../components/ui/error-state';
import { FilterBar } from '../../../components/ui/filter-bar';
import { PageHeader } from '../../../components/ui/page-header';
import { SkeletonTable } from '../../../components/ui/skeleton';
import { useToast } from '../../../components/ui/toast';
import { ConvertTenantModal } from '../../../features/platform/components/convert-tenant-modal';
import { CreateTenantModal } from '../../../features/platform/components/create-tenant-modal';
import { SupportAccessModal } from '../../../features/platform/components/support-access-modal';
import { TenantStats } from '../../../features/platform/components/tenant-stats';
import { TenantTable } from '../../../features/platform/components/tenant-table';
import { usePlatformCan } from '../../../features/platform/platform-session';
import { loginUrl, tenantTypeLabel } from '../../../features/platform/tenants/labels';
import { ManageTenantModal } from '../../../features/platform/tenants/manage-tenant-modal';
import { getErrorMessage } from '../../../lib/error-message';
import { partial } from '../../../lib/partial-failure';
import { platformApi, type PlatformMetricsResponse } from '../../../lib/platform-api';
import type { Tenant } from '../../../types';

/** Every account on the platform: add, manage, suspend, empty and delete (OD-70). */
export default function PlatformTenantsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const canManage = usePlatformCan('tenants.manage');
  const [tenants, setTenants] = useState<Tenant[] | null>(null);
  const [metrics, setMetrics] = useState<PlatformMetricsResponse | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [creating, setCreating] = useState(false);
  const [managedId, setManagedId] = useState<string | null>(null);
  const [convertTenant, setConvertTenant] = useState<Tenant | null>(null);
  const [supportTenant, setSupportTenant] = useState<Tenant | null>(null);
  const [supportReason, setSupportReason] = useState('');
  const [isGeneratingSupport, setIsGeneratingSupport] = useState(false);

  const loadData = useCallback(async () => {
    setFailed(null);
    try {
      const [tenantsData, metricsData] = await Promise.all([platformApi.getTenants(), platformApi.getMetrics().catch(partial(null))]);
      setTenants(tenantsData);
      setMetrics(metricsData);
    } catch (err) {
      setFailed(getErrorMessage(err, 'جرّب مرة ثانية بعد شوي.'));
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const replace = (updated: Tenant) => setTenants((prev) => (prev ?? []).map((t) => (t.id === updated.id ? { ...t, ...updated } : t)));

  const handleCreateSupportSession = async () => {
    if (!supportTenant || !supportReason.trim()) return;
    setIsGeneratingSupport(true);
    try {
      const session = await platformApi.generateSupportCode(supportTenant.id, supportReason.trim());
      setSupportTenant(null);
      setSupportReason('');
      window.open(`/login?support_code=${session.support_code}&tenant=${session.tenant}`, '_blank', 'noopener');
      toast.success('تم بدء جلسة الدعم الفني');
    } catch (err: unknown) {
      toast.fromError(err, 'فشل بدء جلسة الدعم الفني');
    } finally {
      setIsGeneratingSupport(false);
    }
  };

  const toggleStatus = async (tenant: Tenant) => {
    const active = tenant.status === 'active';
    if (active) {
      const ok = await confirm({
        title: `إيقاف «${tenant.name}»؟`,
        description: 'ما يقدر أحد يدخلها، لا المالك ولا المعلمين ولا الطلاب، لين ترجع تفعّلها. البيانات تبقى كما هي.',
        confirmText: 'أوقف المؤسسة',
      });
      if (!ok) return;
    }
    try {
      replace(active ? await platformApi.suspendTenant(tenant.id) : await platformApi.activateTenant(tenant.id));
      toast.success(active ? 'تم إيقاف المؤسسة' : 'تم تفعيل المؤسسة');
    } catch (err: unknown) {
      toast.fromError(err, 'فشل في تعديل حالة المؤسسة');
    }
  };

  const copyLoginUrl = async (slug: string) => {
    // Tenants sign in on the platform's own origin; the academy code travels in ?tenant=.
    await navigator.clipboard?.writeText(loginUrl(slug));
    toast.success('تم نسخ رابط تسجيل الدخول', `كود الحساب: ${slug}`);
  };

  const query = searchQuery.trim().toLowerCase();
  const shown = useMemo(
    () => (tenants ?? []).filter((t) => !query || [t.name, t.slug, tenantTypeLabel(t), ...(t.domains ?? []).map((d) => d.domain)].some((text) => text.toLowerCase().includes(query))),
    [tenants, query],
  );
  const managed = tenants?.find((t) => t.id === managedId);

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title="المؤسسات التعليمية"
        description="كل المؤسسات والمعلمين المستقلين على المنصة: إضافة وإدارة وإيقاف وحذف."
        breadcrumbs={[{ label: 'نظرة عامة', href: '/platform/dashboard' }, { label: 'المؤسسات التعليمية' }]}
        actions={canManage ? <Button onClick={() => setCreating(true)}>إضافة مؤسسة أو معلم</Button> : undefined}
      />

      {failed ? (
        <ErrorState title="ما قدرنا نحمّل المؤسسات" description={failed} onRetry={() => void loadData()} />
      ) : !tenants ? (
        <SkeletonTable rows={6} cols={6} />
      ) : (
        <>
          <TenantStats tenants={tenants} metrics={metrics} />
          <Card className="space-y-4 p-4">
            <FilterBar searchValue={searchQuery} onSearchChange={setSearchQuery} searchPlaceholder="بحث بالاسم أو المعرف أو النطاق..." />
            <TenantTable
              tenants={shown}
              filtered={query !== ''}
              onToggleStatus={(t) => void toggleStatus(t)}
              onCopyLoginUrl={(slug) => void copyLoginUrl(slug)}
              onOpenSupportModal={setSupportTenant}
              onOpenCreateModal={() => setCreating(true)}
              onOpenConvertModal={setConvertTenant}
              onManage={(t) => setManagedId(t.id)}
            />
          </Card>
        </>
      )}

      {creating && <CreateTenantModal onClose={() => setCreating(false)} onCreated={(tenant) => setTenants((prev) => [tenant, ...(prev ?? [])])} />}

      {managed && (
        <ManageTenantModal
          tenant={managed}
          onClose={() => setManagedId(null)}
          onUpdated={replace}
          onDeleted={(id) => {
            setManagedId(null);
            setTenants((prev) => (prev ?? []).filter((t) => t.id !== id));
          }}
        />
      )}

      <SupportAccessModal
        tenant={supportTenant}
        isOpen={Boolean(supportTenant)}
        onClose={() => setSupportTenant(null)}
        reason={supportReason}
        onReasonChange={setSupportReason}
        onConfirm={handleCreateSupportSession}
        isLoading={isGeneratingSupport}
      />

      {convertTenant && (
        <ConvertTenantModal
          tenant={convertTenant}
          onClose={() => setConvertTenant(null)}
          onConverted={(updated) => {
            replace(updated);
            setConvertTenant(null);
          }}
        />
      )}
    </div>
  );
}
