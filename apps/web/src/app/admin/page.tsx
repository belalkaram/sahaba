'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../context/auth-context';
import { adminApi, AuditLogItem } from '../../lib/admin-api';
import { PageHeader } from '../../components/ui/page-header';
import { Card } from '../../components/ui/card';
import { Skeleton } from '../../components/ui/skeleton';

import { CreditCardIcon, ShieldIcon, FileTextIcon, PlusIcon, IconNext } from '../../components/icons';

import { formatTime } from '../../lib/format';
import { partial } from '../../lib/partial-failure';
import { useTenantKind } from '../../hooks/useTenantKind';
import { useDashboardSummary } from '../../features/dashboard/hooks/use-dashboard-summary';
import type { DashboardSectionKey } from '../../features/dashboard/api/dashboard-api';
import { AdminKpiGrid } from '../../features/dashboard/components/admin-kpi-grid';
import { PendingPaymentsAlert } from '../../features/dashboard/components/pending-payments-alert';
import { ActivePackagesCard } from '../../features/dashboard/components/active-packages-card';
import { DashboardSummaryError } from '../../features/dashboard/components/dashboard-summary-error';

/** PERF-07: one summary request instead of downloading every student, course, payment and session. */
const ADMIN_SECTIONS: DashboardSectionKey[] = ['students', 'courses', 'payments', 'packages', 'sessions'];
/** ADR-012: a content creator has no sessions. */
const CREATOR_SECTIONS: DashboardSectionKey[] = ['students', 'courses', 'payments', 'packages'];

export default function TenantAdminDashboardPage() {
  const { tenant } = useAuth();
  const kind = useTenantKind();
  // ADR-012: a creator sells content to adults: no sessions, no roles screen, no branches.
  const creator = kind.isCreator;
  const { state: summary, reload: reloadSummary } = useDashboardSummary(creator ? CREATOR_SECTIONS : ADMIN_SECTIONS);
  const sections = summary.status === 'ready' ? summary.sections : null;

  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminApi
      .getAuditLogs({ per_page: 6 })
      .catch(partial({ audit_logs: [] as AuditLogItem[] }))
      .then((auditData) => setAuditLogs(auditData.audit_logs ?? []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6 text-start">
      {/* Header */}
      <PageHeader
        title={creator ? `لوحة صانع المحتوى — ${tenant?.name || 'حسابي'}` : `لوحة الإدارة — ${tenant?.name || 'الأكاديمية'}`}
        description={
          creator
            ? 'محتواك ومشتركينك: المشتركين، والمبيعات، والإيصالات، وسجل العمليات.'
            : 'كل شي في مؤسستك قدامك: الطلاب، والدفعات، والاشتراكات، وسجل العمليات.'
        }
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/admin/users/new"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-primary text-primary-fg text-xs font-semibold hover:bg-primary-hover transition-colors shadow-xs"
            >
              <PlusIcon size={14} />
              <span>{creator ? 'مشترك جديد' : 'مستخدم جديد'}</span>
            </Link>
            <Link
              href="/teacher/packages"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-border bg-surface text-fg text-xs font-semibold hover:bg-surface-raised transition-colors"
            >
              <CreditCardIcon size={14} />
              <span>الباقات</span>
            </Link>
          </div>
        }
      />

      {/* Alerts Bar (Pending payments, etc.) */}
      <PendingPaymentsAlert payments={sections?.payments} />

      {/* Primary KPI Grid */}
      {summary.status === 'loading' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-md" />
          ))}
        </div>
      ) : summary.status === 'error' ? (
        <DashboardSummaryError onRetry={reloadSummary} />
      ) : (
        <AdminKpiGrid sections={summary.sections} creator={creator} />
      )}

      {/* Two Column Layout: Operational Highlights + Audit Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Quick Administration & Overview */}
        <div className="lg:col-span-2 space-y-6">
          {/* Quick Management Shortcuts */}
          <Card className="p-6 bg-surface border border-border shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-fg border-b border-border pb-3 flex items-center gap-2">
              <ShieldIcon size={16} className="text-primary" />
              <span>اختصارات الإدارة</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <Link
                href="/admin/users"
                className="p-4 rounded-md bg-surface-sunken border border-border hover:border-primary/40 transition-all space-y-1.5 block group"
              >
                <div className="font-bold text-fg group-hover:text-primary transition-colors flex items-center justify-between">
                  <span>{creator ? 'إدارة المشتركين' : 'إدارة المستخدمين'}</span>
                  <IconNext size={13} className="text-fg-muted" />
                </div>
                <p className="text-xs text-fg-muted">
                  {creator ? 'حسابات المشتركين وكلمات المرور.' : 'حسابات الطلاب والمعلمين وأولياء الأمور، وكلمات المرور.'}
                </p>
              </Link>

              {!creator && (
              <Link
                href="/admin/roles"
                className="p-4 rounded-md bg-surface-sunken border border-border hover:border-primary/40 transition-all space-y-1.5 block group"
              >
                <div className="font-bold text-fg group-hover:text-primary transition-colors flex items-center justify-between">
                  <span>الأدوار والصلاحيات</span>
                  <IconNext size={13} className="text-fg-muted" />
                </div>
                <p className="text-xs text-fg-muted">
                  مين يقدر يسوي وش، وحدود كل دور.
                </p>
              </Link>
              )}

              {!creator && (
              <Link
                href="/admin/branches"
                className="p-4 rounded-md bg-surface-sunken border border-border hover:border-primary/40 transition-all space-y-1.5 block group"
              >
                <div className="font-bold text-fg group-hover:text-primary transition-colors flex items-center justify-between">
                  <span>الفروع والقاعات</span>
                  <IconNext size={13} className="text-fg-muted" />
                </div>
                <p className="text-xs text-fg-muted">
                  فروعك وقاعاتك وسعتها وجداول الحصص.
                </p>
              </Link>
              )}

              <Link
                href="/teacher/packages"
                className="p-4 rounded-md bg-surface-sunken border border-border hover:border-primary/40 transition-all space-y-1.5 block group"
              >
                <div className="font-bold text-fg group-hover:text-primary transition-colors flex items-center justify-between">
                  <span>الباقات والاشتراكات</span>
                  <IconNext size={13} className="text-fg-muted" />
                </div>
                <p className="text-xs text-fg-muted">
                  الأسعار، ووش تشمل كل باقة، ومتى تتجدد.
                </p>
              </Link>

              <Link
                href="/admin/settings"
                className="p-4 rounded-md bg-surface-sunken border border-border hover:border-primary/40 transition-all space-y-1.5 block group"
              >
                <div className="font-bold text-fg group-hover:text-primary transition-colors flex items-center justify-between">
                  <span>{creator ? 'إعدادات حسابي' : 'إعدادات المؤسسة'}</span>
                  <IconNext size={13} className="text-fg-muted" />
                </div>
                <p className="text-xs text-fg-muted">
                  {creator ? 'الشعار والألوان وبيانات صفحتك.' : 'الشعار والألوان وطرق تسجيل الدخول.'}
                </p>
              </Link>

              <Link
                href="/admin/integrations"
                className="p-4 rounded-md bg-surface-sunken border border-border hover:border-primary/40 transition-all space-y-1.5 block group"
              >
                <div className="font-bold text-fg group-hover:text-primary transition-colors flex items-center justify-between">
                  <span>الربط مع خدمات ثانية</span>
                  <IconNext size={13} className="text-fg-muted" />
                </div>
                <p className="text-xs text-fg-muted">
                  ربط Google Workspace والإيميل والتخزين.
                </p>
              </Link>
            </div>
          </Card>

          {/* Packages Summary */}
          {summary.status === 'loading' ? (
            <Skeleton className="h-40 w-full rounded-md" />
          ) : summary.status === 'ready' ? (
            <ActivePackagesCard packages={summary.sections.packages} creator={creator} />
          ) : null}
        </div>

        {/* Right 1 Column: Live Audit Activity */}
        <div className="lg:col-span-1 space-y-4">
          <Card className="p-5 bg-surface border border-border shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-bold text-fg flex items-center gap-2">
                <FileTextIcon size={16} className="text-primary" />
                <span>سجل العمليات</span>
              </h3>
              <Link href="/admin/audit" className="text-xs text-primary font-semibold hover:underline">
                شوف الكل
              </Link>
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-fg-muted">نجيب السجل...</div>
            ) : auditLogs.length === 0 ? (
              <div className="py-8 text-center text-xs text-fg-muted">
                ما فيه عمليات جديدة.
              </div>
            ) : (
              <div className="space-y-3">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-md bg-surface-sunken border border-border text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-primary-subtle-fg text-xs truncate max-w-[150px]">
                        {log.action}
                      </span>
                      <span className="text-xs text-fg-muted font-mono">
                        {formatTime(log.created_at)}
                      </span>
                    </div>
                    <div className="text-xs text-fg-muted truncate">
                      المنفذ:{' '}
                      <strong className="text-fg font-mono">
                        {log.actor_id ? `${log.actor_id.slice(0, 8)}...` : 'النظام'}
                      </strong>
                    </div>
                    {log.ip_address && (
                      <div className="text-xs text-fg-muted font-mono">
                        IP: {log.ip_address}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2">
              <Link
                href="/admin/audit"
                className="w-full flex items-center justify-center gap-2 py-2 rounded-md bg-primary text-primary-fg text-xs font-semibold hover:bg-primary-hover transition-colors shadow-xs"
              >
                <span>افتح سجل التدقيق</span>
                <IconNext size={12}  />
              </Link>
            </div>
          </Card>

          {/* Security Invariant Notice */}
          <Card className="p-4 bg-surface border border-border shadow-xs text-xs space-y-2">
            <h5 className="font-bold text-fg flex items-center gap-1.5">
              <ShieldIcon size={14} className="text-primary" />
              <span>للأمان:</span>
            </h5>
            <p className="text-fg-muted leading-relaxed text-xs">
              {creator ? 'كل دخول أو تعديل على بيانات حسابك ومشتركينك يتسجّل' : 'كل دخول أو تعديل على بيانات مؤسستك وطلابك يتسجّل'}، وما أحد يقدر يعدّل السجل.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
