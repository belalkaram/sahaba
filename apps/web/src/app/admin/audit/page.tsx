'use client';

import React from 'react';
import { PageHeader } from '../../../components/ui/page-header';
import { AuditLogView, type AuditPage, type AuditQuery } from '../../../features/audit/audit-log-view';
import { adminApi } from '../../../lib/admin-api';

const loadAudit = (params: AuditQuery): Promise<AuditPage> => adminApi.getAuditLogs(params);

/** R7E — tenant audit log (backend enforces audit.view). */
export default function AdminAuditPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="سجل التدقيق"
        description="كل اللي صار في مؤسستك بكلام واضح: مين، وش سوّى، ومتى."
        breadcrumbs={[{ label: 'لوحة المؤسسة', href: '/admin' }, { label: 'سجل التدقيق' }]}
      />
      <AuditLogView load={loadAudit} />
    </div>
  );
}
