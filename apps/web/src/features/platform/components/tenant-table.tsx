'use client';

import React from 'react';
import { Badge } from '../../../components/ui/badge';
import { Button, buttonClasses } from '../../../components/ui/button';
import { EmptyState } from '../../../components/ui/empty-state';
import type { Tenant } from '../../../types';

import { ArrowUpRight, Link, School, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import NextLink from 'next/link';
import { usePlatformCan } from '../platform-session';
export interface TenantTableProps {
  tenants: Tenant[];
  onToggleStatus: (id: string, status: string) => void;
  onCopyLoginUrl: (slug: string) => void;
  onOpenSupportModal: (tenant: Tenant) => void;
  onOpenCreateModal: () => void;
  onOpenConvertModal: (tenant: Tenant) => void;
}

export const TenantTable: React.FC<TenantTableProps> = ({
  tenants,
  onToggleStatus,
  onCopyLoginUrl,
  onOpenSupportModal,
  onOpenCreateModal,
  onOpenConvertModal,
}) => {
  const canSeeAccess = usePlatformCan('access.view');
  const canManage = usePlatformCan('tenants.manage');

  if (tenants.length === 0) {
    return (
      <EmptyState
        title="لا توجد مؤسسات تعليمية مطابقة"
        description="لم يتم العثور على أي مدرسة أو مركز يطابق معايير البحث."
        action={{
          label: 'تهيئة مؤسسة جديدة',
          onClick: onOpenCreateModal,
        }}
        icon={<School size={20} strokeWidth={1.75} aria-hidden />}
      />
    );
  }

  return (
    <div tabIndex={0} className="overflow-x-auto rounded-md border border-border bg-surface">
      <table className="w-full text-start border-collapse text-xs">
        <thead className="border-b border-border bg-surface-sunken text-fg-muted font-semibold">
          <tr>
            <th className="py-3 px-4">اسم المؤسسة</th>
            <th className="py-3 px-4">المعرف (Slug)</th>
            <th className="py-3 px-4">النوع</th>
            <th className="py-3 px-4">النطاق (Domain)</th>
            <th className="py-3 px-4">قاعدة البيانات المعزولة</th>
            <th className="py-3 px-4">الحالة</th>
            <th className="py-3 px-4 text-center">الإجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {tenants.map((t) => (
            <tr key={t.id} className="hover:bg-surface-raised transition-colors">
              <td className="py-3.5 px-4 font-semibold text-fg">
                <div className="flex items-center gap-2.5">
                  <span className="text-lg"><School size={18} strokeWidth={1.75} aria-hidden /></span>
                  <div>
                    <span className="font-bold text-fg text-sm">{t.name}</span>
                    <div className="text-xs text-fg-muted font-mono">ID: {t.id.slice(0, 8)}...</div>
                  </div>
                </div>
              </td>
              <td className="py-3.5 px-4 font-mono text-primary font-bold">{t.slug}</td>
              <td className="py-3.5 px-4 text-fg-muted">{t.type || 'مدرسة'}</td>
              <td className="py-3.5 px-4 font-mono text-fg-muted" dir="ltr">
                {t.domains && t.domains.length > 0 ? (
                  <div className="flex flex-col gap-0.5">
                    {t.domains.map((d) => (
                      <span key={d.id ?? d.domain} className={d.active ? '' : 'line-through opacity-60'}>
                        {d.domain}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-fg-subtle">—</span>
                )}
              </td>
              <td className="py-3.5 px-4 font-mono text-sm" dir="ltr">
                {t.database_config ? (
                  <span className={t.database_config.status === 'ready' ? 'text-success' : 'text-warning'}>
                    {t.database_config.connection_identifier}
                  </span>
                ) : (
                  <span className="text-danger">غير مهيأة</span>
                )}
              </td>
              <td className="py-3.5 px-4">
                {t.status === 'active' ? (
                  <Badge variant="success">نشط ومعزول</Badge>
                ) : (
                  <Badge variant="danger">موقوف مؤقتاً</Badge>
                )}
              </td>
              <td className="py-3.5 px-4 text-center">
                <div className="flex items-center justify-center gap-1.5">
                  <Button
                    variant={t.status === 'active' ? 'danger' : 'primary'}
                    size="sm"
                    onClick={() => onToggleStatus(t.id, t.status)}
                  >
                    {t.status === 'active' ? 'إيقاف' : 'تفعيل'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onCopyLoginUrl(t.slug)}
                    title="نسخ رابط الدخول"
                  >
                    
 <Link size={16} strokeWidth={1.75} aria-hidden /> نسخ الرابط
 </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpenSupportModal(t)}
                    title="جلسة دعم فني مؤقتة"
                  >
                    <ShieldCheck size={16} strokeWidth={1.75} aria-hidden /> دعم فني
                  </Button>
                  {canSeeAccess && (
                    <NextLink
                      href={`/platform/access?tenant=${t.id}`}
                      className={buttonClasses('ghost', 'sm')}
                    >
                      <SlidersHorizontal size={16} strokeWidth={1.75} aria-hidden /> الصفحات والصلاحيات
                    </NextLink>
                  )}
                  {canManage && t.type === 'individual_teacher' && (
                    <Button variant="ghost" size="sm" onClick={() => onOpenConvertModal(t)}>
                      <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden /> ترقية لمؤسسة
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

