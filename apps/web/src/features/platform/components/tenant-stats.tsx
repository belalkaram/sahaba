'use client';

import React from 'react';
import { StatCard } from '../../../components/ui/stat-card';
import type { Tenant } from '../../../types';
import type { PlatformMetricsResponse } from '../../../lib/platform-api';

import { BookOpen, Check, School, Users } from 'lucide-react';
export interface TenantStatsProps {
  tenants: Tenant[];
  metrics: PlatformMetricsResponse | null;
}

export const TenantStats: React.FC<TenantStatsProps> = ({ tenants, metrics }) => {
  const activeCount = tenants.filter((t) => t.status === 'active').length;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <StatCard
        title="إجمالي المؤسسات"
        value={tenants.length}
        subtitle="جميع المدارس والمراكز المسجلة"
        icon={<School size={20} strokeWidth={1.75} aria-hidden />}
      />
      <StatCard
        title="المؤسسات النشطة"
        value={activeCount}
        subtitle="تقدر تدخل الآن"
        icon={<Check size={20} strokeWidth={1.75} aria-hidden />}
      />
      <StatCard
        title="إجمالي الطلبة"
        value={metrics?.summary?.total_students ?? '—'}
        subtitle={metrics?.summary?.total_students == null ? 'ما انحسبت بعد' : 'في كل المؤسسات'}
        icon={<Users size={20} strokeWidth={1.75} aria-hidden />}
      />
      <StatCard
        title="إجمالي المواد"
        value={metrics?.summary?.total_courses ?? '—'}
        subtitle={metrics?.summary?.total_courses == null ? 'ما انحسبت بعد' : 'في كل المؤسسات'}
        icon={<BookOpen size={20} strokeWidth={1.75} aria-hidden />}
      />
    </div>
  );
};

