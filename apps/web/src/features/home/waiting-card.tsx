'use client';

import Link from 'next/link';
import { CreditCard, FileCheck, UserPlus } from 'lucide-react';
import { Card } from '../../components/ui/card';
import { IconNext } from '../../components/icons';
import { useOpenPage } from '../../hooks/use-page-access';
import { formatNumber } from '../../lib/format';
import type { DashboardSections } from '../dashboard/api/dashboard-api';

/** What waits for a decision: marking, payments, sign-ups. A line only when its page is open and its number is known. */
export function WaitingCard({ sections }: { sections: DashboardSections }) {
  const isOpen = useOpenPage();
  const rows = [
    { page: 'staff.grading', href: '/teacher/grading', label: 'واجبات واختبارات تنتظر التصحيح', count: sections.grading?.pending_count, Icon: FileCheck },
    { page: 'staff.payments', href: '/teacher/payments', label: 'مدفوعات تنتظر المراجعة', count: sections.payments?.pending_count, Icon: CreditCard },
    { page: 'staff.registrations', href: '/teacher/registrations', label: 'طلبات تسجيل جديدة', count: sections.registrations?.pending_count, Icon: UserPlus },
  ].filter((r) => r.count !== undefined && isOpen(r.page));
  if (rows.length === 0) return null;

  return (
    <Card padding="sm" className="space-y-3">
      <h2 className="text-base font-bold text-fg">ينتظرك</h2>
      <ul className="space-y-2">
        {rows.map(({ page, href, label, count, Icon }) => (
          <li key={page}>
            <Link href={href} className="flex items-center gap-3 rounded-md border border-border bg-surface-sunken p-3 transition-colors hover:bg-surface-raised">
              <Icon size={18} className="shrink-0 text-fg-muted" aria-hidden />
              <span className="min-w-0 flex-1 text-sm font-semibold text-fg">{label}</span>
              <span className={`min-w-8 shrink-0 rounded-md px-2 py-1 text-center text-sm font-bold ${count ? 'bg-warning-subtle text-warning-subtle-fg' : 'bg-surface-muted text-fg-muted'}`}>
                {formatNumber(count)}
              </span>
              <IconNext size={16} className="shrink-0 text-fg-subtle" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
