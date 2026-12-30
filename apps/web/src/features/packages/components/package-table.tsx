'use client';

import { useCan } from '../../../hooks/useCan';
import { Can } from '../../../components/guards/Can';
import React from 'react';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { EmptyState } from '../../../components/ui/empty-state';
import { SkeletonTable } from '../../../components/ui/skeleton';
import { PackageItem } from '../../../lib/billing-api';
import { EditIcon, TrashIcon, ShieldIcon } from '../../../components/icons';

import { Package, ReceiptText } from 'lucide-react';
import { formatNumber } from '../../../lib/format';
import { packageDuration } from '../../../lib/package-duration';
import { currencyLabel } from '../../../lib/dialect';
export interface PackageTableProps {
  packages: PackageItem[];
  loading: boolean;
  onEdit: (pkg: PackageItem) => void;
  onArchive: (pkg: PackageItem) => void;
  onManageInstalments?: (pkg: PackageItem) => void;
  onOpenCreate: () => void;
}

export const PackageTable: React.FC<PackageTableProps> = ({
  packages,
  loading,
  onEdit,
  onArchive,
  onManageInstalments,
  onOpenCreate,
}) => {
  const canCreate = useCan('packages.create');
  if (loading) {
    return <SkeletonTable rows={4} cols={6} />;
  }

  if (packages.length === 0) {
    return (
      <EmptyState
        title="ما فيه باقات تطابق بحثك"
        description="ما لقينا أي باقة اشتراك تطابق الفلتر الحين."
        action={canCreate ? { label: 'سوّ باقة جديدة', onClick: onOpenCreate } : undefined}
        icon={<Package size={20} strokeWidth={1.75} aria-hidden />}
      />
    );
  }

  return (
    <div tabIndex={0} className="overflow-x-auto rounded-md border border-border bg-surface">
      <table className="w-full text-start border-collapse text-xs">
        <thead className="border-b border-border bg-surface-sunken text-fg-muted font-semibold">
          <tr>
            <th className="py-3 px-4">اسم الباقة وكودها</th>
            <th className="py-3 px-4">السعر والمدة</th>
            <th className="py-3 px-4">الصلاحيات المشمولة (Entitlements)</th>
            <th className="py-3 px-4">المشتركون النشطون</th>
            <th className="py-3 px-4">الحالة</th>
            <th className="py-3 px-4 text-center">الإجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {packages.map((pkg) => {
            const isActive = pkg.status === 'active';
            const entitlements = (pkg.entitlements || []).map((e) =>
              typeof e === 'string' ? e : e.entitlement_key
            );

            return (
              <tr key={pkg.id} className="hover:bg-surface-raised transition-colors">
                <td className="py-3.5 px-4">
                  <div className="font-bold text-fg text-sm">{pkg.name}</div>
                  <div className="text-xs text-fg-muted font-mono mt-0.5">
                    {pkg.code ? `كود: ${pkg.code}` : 'بدون كود'}
                  </div>
                  {pkg.description && (
                    <div className="text-xs text-fg-muted mt-1 max-w-xs truncate">
                      {pkg.description}
                    </div>
                  )}
                </td>

                <td className="py-3.5 px-4 font-mono">
                  <div className="font-bold text-sm text-primary">
                    {pkg.price} {currencyLabel(pkg.currency)}
                  </div>
                  <div className="text-xs text-fg-muted">
                    المدة: {packageDuration(pkg)}
                  </div>
                </td>

                <td className="py-3.5 px-4">
                  {entitlements.length > 0 ? (
                    <div className="flex flex-wrap gap-1 max-w-sm">
                      {entitlements.slice(0, 3).map((ent, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xs text-xs bg-primary-subtle text-primary-subtle-fg font-mono border border-primary/20"
                        >
                          <ShieldIcon size={10} />
                          <span>{ent}</span>
                        </span>
                      ))}
                      {entitlements.length > 3 && (
                        <span className="text-xs text-fg-muted px-1.5 py-0.5 rounded-xs bg-surface-raised border border-border">
                          +{entitlements.length - 3} أخرى
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-fg-subtle text-xs">بدون صلاحيات صريحة</span>
                  )}
                </td>

                <td className="py-3.5 px-4">
                  <span className="font-bold text-fg font-mono text-xs">
                    {formatNumber(pkg.subscriptions_count)}
                  </span>
                  <span className="text-fg-muted text-xs ms-1">مشترك</span>
                </td>

                <td className="py-3.5 px-4">
                  <Badge variant={isActive ? 'success' : 'neutral'}>
                    {isActive ? 'نشطة' : 'مؤرشفة'}
                  </Badge>
                </td>

                <td className="py-3.5 px-4 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <Can permission="packages.update"><Button variant="ghost" size="sm" onClick={() => onEdit(pkg)}>
                      <EditIcon size={14} />
                      <span>تعديل</span>
                    </Button></Can>
                    {onManageInstalments && Number(pkg.price) > 0 && (
                      <Can permission="packages.update"><Button variant="outline" size="sm" onClick={() => onManageInstalments(pkg)}>
                        <ReceiptText size={14} aria-hidden />
                        <span>الأقساط</span>
                      </Button></Can>
                    )}
                    {isActive && (
                      <Can permission="packages.delete"><Button variant="danger" size="sm" onClick={() => onArchive(pkg)}>
                        <TrashIcon size={14} />
                        <span>أرشفة</span>
                      </Button></Can>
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
