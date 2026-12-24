import React from 'react';
import type { SessionSummary } from '../../../lib/attendance-api';
import { formatNumber } from '../../../lib/format';

/** The session's counters in one row. Late students are part of «حضروا». */
export function AttendanceSummary({ summary }: { summary: SessionSummary }) {
  const cells: [string, number, string][] = [
    ['حضروا', summary.attended, 'text-success'],
    ['منهم متأخر', summary.late, 'text-warning'],
    ['غايب', summary.absent, 'text-danger'],
    ['ما انسجّل', summary.unrecorded, 'text-fg'],
  ];

  return (
    <div className="space-y-2">
      <dl className="grid grid-cols-4 gap-2 text-center">
        {cells.map(([label, value, tone]) => (
          <div key={label} className="flex flex-col-reverse rounded-md bg-surface-muted p-2">
            <dt className="text-xs text-fg-muted">{label}</dt>
            <dd className={`text-lg font-bold ${tone}`}>{formatNumber(value)}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-fg-muted">
        طلاب الشعبة {formatNumber(summary.total_enrolled)}
        {summary.excused > 0 && ` · بعذر ${formatNumber(summary.excused)}`}
        {summary.makeup > 0 && ` · تعويض من شعب ثانية ${formatNumber(summary.makeup)}`}
      </p>
    </div>
  );
}
