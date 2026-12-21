'use client';

import React, { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { EmptyState } from '../../components/ui/empty-state';
import { ErrorState } from '../../components/ui/error-state';
import { SearchInput } from '../../components/ui/search-input';
import { Select } from '../../components/ui/select';
import { TableSkeleton } from '../../components/ui/skeleton';
import { usePagedList } from '../../hooks/use-paged-list';
import { followUpApi, type FollowUpGrade, type GradeType } from '../../lib/follow-up-api';
import { formatDateShort, formatNumber, formatPercent } from '../../lib/format';

const TYPES: Record<GradeType, string> = { exam: 'اختبار', assignment: 'واجب', paper: 'اختبار ورقي' };

/** Marks only: no answers and no grading. */
export function GradesTab() {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const list = usePagedList<FollowUpGrade>((page) => followUpApi.grades({ search, type }, page), `${search}|${type}`);

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:max-w-xl sm:grid-cols-2">
        <SearchInput value={search} onChange={setSearch} placeholder="دوّر باسم الطالب أو كوده..." />
        <Select
          aria-label="نوع التقييم"
          value={type}
          onChange={(e) => setType(e.target.value)}
          options={[{ value: '', label: 'كل التقييمات' }, ...Object.entries(TYPES).map(([value, label]) => ({ value, label }))]}
        />
      </div>
      {list.error ? (
        <ErrorState onRetry={list.retry} />
      ) : list.loading ? (
        <Card>
          <TableSkeleton rows={6} cols={4} />
        </Card>
      ) : list.items.length === 0 ? (
        <EmptyState icon={<GraduationCap size={24} aria-hidden />} title="ما فيه درجات" description={search || type ? 'ما فيه درجات تطابق بحثك.' : 'أول ما يصحّح النظام أو المعلم بتطلع الدرجات هنا.'} />
      ) : (
        <Card padding="none" className="overflow-x-auto" tabIndex={0}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-fg-muted">
                {['الطالب', 'التقييم', 'الدرجة', 'النسبة', 'التاريخ'].map((h) => (
                  <th key={h} className="px-4 py-3 text-start font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {list.items.map((g) => (
                <tr key={g.id}>
                  <td className="px-4 py-3 font-semibold text-fg">{g.student_name ?? g.student_code ?? '—'}</td>
                  <td className="px-4 py-3 text-fg">
                    {g.title ?? '—'} <span className="text-xs text-fg-muted">({TYPES[g.type] ?? 'تقييم'})</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-fg tabular">{formatNumber(g.score, 1)} من {formatNumber(g.max_score, 1)}</td>
                  <td className="px-4 py-3">
                    <Badge size="sm" variant={g.percentage < 60 ? 'danger' : g.percentage < 85 ? 'neutral' : 'success'}>{formatPercent(g.percentage, 1)}</Badge>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-fg-muted">{formatDateShort(g.graded_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {list.hasMore && (
        <div className="flex justify-center">
          <Button variant="secondary" isLoading={list.loadingMore} onClick={list.loadMore}>شوف أكثر</Button>
        </div>
      )}
    </div>
  );
}
