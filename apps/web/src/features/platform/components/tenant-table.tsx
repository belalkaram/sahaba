'use client';

import React from 'react';
import NextLink from 'next/link';
import { ArrowUpRight, Link, School, Settings2, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { Badge } from '../../../components/ui/badge';
import { Button, buttonClasses } from '../../../components/ui/button';
import { EmptyState } from '../../../components/ui/empty-state';
import type { Tenant } from '../../../types';
import { usePlatformCan } from '../platform-session';
import { tenantTypeLabel } from '../tenants/labels';

export interface TenantTableProps {
  tenants: Tenant[];
  /** Nothing matches the search, as opposed to no accounts at all. */
  filtered: boolean;
  onToggleStatus: (tenant: Tenant) => void;
  onCopyLoginUrl: (slug: string) => void;
  onOpenSupportModal: (tenant: Tenant) => void;
  onOpenCreateModal: () => void;
  onOpenConvertModal: (tenant: Tenant) => void;
  onManage: (tenant: Tenant) => void;
}

// Each column is as wide as its content; the last one takes what is left, so no gaps open between columns.
const TH = 'w-px whitespace-nowrap px-2.5 py-2.5 text-start first:ps-4';
const TD = 'w-px whitespace-nowrap px-2.5 py-2 align-middle first:ps-4';

/** Icon-only actions, named by their title, so every action fits without scrolling sideways. */
const ICON = 'px-2!';

const STATUS: Record<string, { label: string; variant: 'success' | 'danger' | 'warning' }> = {
  active: { label: 'نشط', variant: 'success' },
  suspended: { label: 'موقوف', variant: 'danger' },
  provisioning: { label: 'قيد التجهيز', variant: 'warning' },
  archived: { label: 'مؤرشف', variant: 'warning' },
};

export const TenantTable: React.FC<TenantTableProps> = ({ tenants, filtered, onToggleStatus, onCopyLoginUrl, onOpenSupportModal, onOpenCreateModal, onOpenConvertModal, onManage }) => {
  const canSeeAccess = usePlatformCan('access.view');
  const canManage = usePlatformCan('tenants.manage');
  const canSupport = usePlatformCan('support.access');

  if (tenants.length === 0) {
    return (
      <EmptyState
        title={filtered ? 'لا توجد مؤسسات مطابقة للبحث' : 'لا توجد مؤسسات بعد'}
        description={filtered ? 'جرّب اسم أو كود ثاني.' : 'أضف أول مؤسسة أو معلم مستقل.'}
        action={canManage && !filtered ? { label: 'إضافة مؤسسة أو معلم', onClick: onOpenCreateModal } : undefined}
        icon={<School size={20} strokeWidth={1.75} aria-hidden />}
      />
    );
  }

  return (
    <div tabIndex={0} className="overflow-x-auto rounded-md border border-border bg-surface">
      <table className="w-full border-collapse text-start text-xs">
        <thead className="border-b border-border bg-surface-sunken font-semibold text-fg-muted">
          <tr>
            <th className={TH}>المؤسسة</th>
            <th className={TH}>النوع</th>
            <th className={TH}>النطاق</th>
            <th className={TH}>قاعدة البيانات</th>
            <th className={TH}>الحالة</th>
            <th className="whitespace-nowrap px-2.5 py-2.5 text-start">الإجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {tenants.map((t) => {
            const status = STATUS[t.status] ?? { label: t.status, variant: 'warning' as const };
            return (
              <tr key={t.id} className="transition-colors hover:bg-surface-raised">
                <td className={TD}>
                  <div className="max-w-56 truncate text-sm font-bold text-fg" title={t.name}>{t.name}</div>
                  <div><span className="ltr-isolate font-mono font-semibold text-primary">{t.slug}</span></div>
                </td>
                <td className={`${TD} text-fg-muted`}>{tenantTypeLabel(t)}</td>
                <td className={`${TD} font-mono text-fg-muted`}>
                  {t.domains?.length
                    ? t.domains.map((d) => <div key={d.id ?? d.domain}><span className={d.active ? 'ltr-isolate' : 'ltr-isolate line-through opacity-60'}>{d.domain}</span></div>)
                    : <span className="text-fg-subtle">—</span>}
                </td>
                <td className={`${TD} font-mono`}>
                  {t.database_config
                    ? <span className={`ltr-isolate ${t.database_config.status === 'ready' ? 'text-success' : 'text-warning'}`}>{t.database_config.connection_identifier}</span>
                    : <span className="text-danger">غير مهيأة</span>}
                </td>
                <td className={TD}>
                  <Badge variant={status.variant}>{status.label}</Badge>
                  {t.is_listed && <div className="mt-1 text-xs text-fg-muted">ظاهرة في سحابة</div>}
                </td>
                <td className="whitespace-nowrap px-2.5 py-2">
                  <div className="flex items-center gap-1">
                    {canManage && (
                      <>
                        <Button variant="secondary" size="sm" onClick={() => onManage(t)}><Settings2 size={16} strokeWidth={1.75} aria-hidden /> إدارة</Button>
                        <Button variant={t.status === 'active' ? 'danger' : 'primary'} size="sm" onClick={() => onToggleStatus(t)}>{t.status === 'active' ? 'إيقاف' : 'تفعيل'}</Button>
                      </>
                    )}
                    <Button variant="ghost" size="sm" className={ICON} onClick={() => onCopyLoginUrl(t.slug)} title="نسخ رابط الدخول" aria-label="نسخ رابط الدخول"><Link size={16} strokeWidth={1.75} aria-hidden /></Button>
                    {canSupport && (
                      <Button variant="ghost" size="sm" className={ICON} onClick={() => onOpenSupportModal(t)} title="جلسة دعم فني مؤقتة" aria-label="جلسة دعم فني مؤقتة"><ShieldCheck size={16} strokeWidth={1.75} aria-hidden /></Button>
                    )}
                    {canSeeAccess && (
                      <NextLink href={`/platform/access?tenant=${t.id}`} className={buttonClasses('ghost', 'sm', ICON)} title="الصفحات والصلاحيات" aria-label="الصفحات والصلاحيات"><SlidersHorizontal size={16} strokeWidth={1.75} aria-hidden /></NextLink>
                    )}
                    {canManage && t.type === 'individual_teacher' && (
                      <Button variant="ghost" size="sm" className={ICON} onClick={() => onOpenConvertModal(t)} title="ترقية لمؤسسة" aria-label="ترقية لمؤسسة"><ArrowUpRight size={16} strokeWidth={1.75} aria-hidden /></Button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
