'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  billingApi,
  SubscriptionItem,
  EntitlementItem,
} from '../../../lib/billing-api';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { EmptyState } from '../../../components/ui/empty-state';
import { DataState } from '../../../components/ui/data-state';
import { SkeletonCard } from '../../../components/ui/skeleton';
import { PageHeader } from '../../../components/ui/page-header';
import { ClockIcon, BookOpenIcon, ShieldIcon, CreditCardIcon } from '../../../components/icons';

import { formatDate } from '../../../lib/format';
import { useTenantKind } from '../../../hooks/useTenantKind';
export default function StudentSubscriptionsPage() {
  const kind = useTenantKind();
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [entitlements, setEntitlements] = useState<EntitlementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        setLoadFailed(false);
        const [subs, ents] = await Promise.all([
          billingApi.getMySubscriptions(),
          billingApi.getMyEntitlements(),
        ]);
        setSubscriptions(subs);
        setEntitlements(ents);
      } catch {
        // Never show "no subscriptions" when we simply could not load them.
        setLoadFailed(true);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [reloadKey]);

  const getEntitlementDescription = (key: string) => {
    if (key === 'all_courses' || key === 'ONLINE_ACCESS') {
      return kind.t('تدخل كل المقررات والمحاضرات على المنصة');
    }
    if (key.startsWith('course:')) {
      const courseId = key.replace('course:', '');
      return kind.t(`تدخل محتوى المقرر (#${courseId.slice(0, 8)})`);
    }
    return `صلاحية نظام: ${key}`;
  };

  return (
    <div className="space-y-8 pb-12 text-start">
      {/* Header */}
      <PageHeader
        title="اشتراكاتي"
        subtitle="شوف باقاتك النشطة، ووش تقدر تدخل من محتوى."
        actions={
          <Link href="/student/plans">
            <Button variant="primary" size="sm">
              رقّي أو جدّد اشتراكك
            </Button>
          </Link>
        }
      />

      {!loading && loadFailed ? (
        <DataState state="error" message="ما قدرنا نحمّل اشتراكاتك. لا تشيل هم، هذا ما يعني إن اشتراكك انلغى." onRetry={() => setReloadKey((k) => k + 1)} />
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : subscriptions.length === 0 && entitlements.length === 0 ? (
        <Card className="p-12 text-center bg-surface border border-border shadow-xs">
          <EmptyState
            title="ما عندك اشتراكات مفعّلة حالياً"
            description="ما عندك باقة نشطة. تصفّح الباقات المتاحة واشترك عشان توصل للمحتوى."
            action={{
              label: 'تصفّح الباقات',
              onClick: () => {
                window.location.href = '/student/plans';
              },
            }}
          />
        </Card>
      ) : (
        <div className="space-y-8">
          {/* Section 1: Active Subscriptions */}
          <div className="space-y-4">
            <h2 className="text-base font-bold text-fg flex items-center gap-2">
              <CreditCardIcon size={18} className="text-primary" />
              <span>باقاتك النشطة:</span>
            </h2>

            {subscriptions.length === 0 ? (
              <Card className="p-6 text-center text-xs text-fg-muted bg-surface border border-border shadow-xs">
                ما عندك باقة مدفوعة نشطة، بس يمكن عندك صلاحيات فردية أو منح تحت.
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {subscriptions.map((sub) => {
                  const pkgName = sub.package?.name || 'باقة اشتراك';
                  const isActive = sub.status === 'active';

                  return (
                    <Card
                      key={sub.id}
                      className="p-5 rounded-lg border border-border bg-surface space-y-4 shadow-xs"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-xs text-primary font-semibold">باقة تعليمية</div>
                          <h3 className="text-lg font-bold text-fg mt-0.5">{pkgName}</h3>
                          {sub.package?.code && (
                            <span className="font-mono text-xs text-fg-muted">
                              كود: {sub.package.code}
                            </span>
                          )}
                        </div>
                        <Badge variant={isActive ? 'success' : 'neutral'}>
                          {isActive ? 'نشط' : sub.status}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs bg-surface-raised/50 p-3 rounded-md border border-border">
                        <div>
                          <span className="text-fg-muted block">تاريخ البدء:</span>
                          <span className="text-fg font-medium">
                            {sub.starts_at
                              ? formatDate(sub.starts_at)
                              : sub.created_at
                              ? formatDate(sub.created_at)
                              : 'فوري'}
                          </span>
                        </div>
                        <div>
                          <span className="text-fg-muted block">تاريخ الانتهاء:</span>
                          <span className="text-fg font-medium">
                            {sub.ends_at
                              ? formatDate(sub.ends_at)
                              : 'مفتوح'}
                          </span>
                        </div>
                      </div>

                      {/* Package Entitlements Preview */}
                      {sub.package?.entitlements && sub.package.entitlements.length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-border text-xs">
                          <span className="text-fg-muted font-medium block">
                            وش تشمل الباقة:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {sub.package.entitlements.map((e, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded-xs bg-primary-subtle text-primary-subtle-fg text-xs font-mono border border-primary/20"
                              >
                                {e.entitlement_key}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 2: Active Entitlements */}
          <div className="space-y-4">
            <h2 className="text-base font-bold text-fg flex items-center gap-2">
              <ShieldIcon size={18} className="text-success" />
              <span>وش تقدر تدخل فعلياً:</span>
            </h2>

            <Card className="overflow-hidden bg-surface border border-border shadow-xs">
              <div tabIndex={0} className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead className="bg-surface-raised border-b border-border text-fg-muted">
                    <tr>
                      <th className="py-3 px-4 font-semibold">الصلاحية</th>
                      <th className="py-3 px-4 font-semibold">الوصف</th>
                      <th className="py-3 px-4 font-semibold">تاريخ الصلاحية</th>
                      <th className="py-3 px-4 font-semibold">الحالة</th>
                      <th className="py-3 px-4 font-semibold text-center">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {entitlements.map((ent) => (
                      <tr key={ent.id} className="hover:bg-surface-raised/60 transition-colors">
                        <td className="py-3.5 px-4 font-mono font-bold text-primary">
                          {ent.entitlement_key}
                        </td>
                        <td className="py-3.5 px-4 text-fg">
                          {getEntitlementDescription(ent.entitlement_key)}
                          {ent.reason && (
                            <div className="text-xs text-fg-muted mt-0.5">
                              ملاحظة: {ent.reason}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-fg-muted">
                          {ent.expires_at ? (
                            <span className="flex items-center gap-1 font-mono">
                              <ClockIcon size={12} />
                              {formatDate(ent.expires_at)}
                            </span>
                          ) : (
                            <span className="text-success font-medium">دائم</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <Badge variant="success">نشط</Badge>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <Link href="/student/courses">
                            <Button variant="secondary" size="sm">
                              <BookOpenIcon size={12} className="me-1" />
                              {kind.t('المقررات')}
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
