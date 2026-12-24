'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Card, CardHeader } from '../../components/ui/card';
import { DatePicker } from '../../components/ui/date-picker';
import { ErrorState } from '../../components/ui/error-state';
import { KpiCard } from '../../components/ui/kpi-card';
import { Skeleton } from '../../components/ui/skeleton';
import { useLatestRequest } from '../../hooks/use-latest-request';
import { useTenantKind } from '../../hooks/useTenantKind';
import { formatCurrency, formatNumber, formatPercent, formatTime } from '../../lib/format';
import { reportApi, type ReportOverview } from '../../lib/report-api';

/** YYYY-MM-DD in Saudi time, `back` days ago. */
function saudiDay(back = 0): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(Date.now() - back * 86_400_000);
}

const PERIODS = [
  { label: 'اليوم', back: 0 },
  { label: 'آخر ٧ أيام', back: 6 },
  { label: 'آخر ٣٠ يوم', back: 29 },
  { label: 'آخر ٣ شهور', back: 89 },
];

/** Live numbers of the academy for the chosen period, straight from its data. */
export function ReportOverviewPanel() {
  const kind = useTenantKind();
  const [range, setRange] = useState({ from: saudiDay(29), to: saudiDay() });
  const [data, setData] = useState<ReportOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const begin = useLatestRequest();

  const load = useCallback(async () => {
    const isLatest = begin();
    setLoading(true);
    try {
      const next = await reportApi.overview(range.from, range.to);
      if (!isLatest()) return;
      setData(next);
      setFailed(false);
    } catch {
      if (isLatest()) setFailed(true);
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [range, begin]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section aria-label="أرقام الفترة" className="space-y-4">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {PERIODS.map((p) => {
            const active = range.to === saudiDay() && range.from === saudiDay(p.back);
            return (
              <Button key={p.label} size="sm" variant={active ? 'primary' : 'secondary'} aria-pressed={active} onClick={() => setRange({ from: saudiDay(p.back), to: saudiDay() })}>
                {p.label}
              </Button>
            );
          })}
          <Button size="sm" variant="ghost" icon={<RefreshCw size={14} aria-hidden />} isLoading={loading} onClick={() => void load()}>
            حدّث
          </Button>
          {data && <span className="text-xs text-fg-muted">آخر تحديث {formatTime(data.generated_at)}</span>}
        </div>
        <div className="grid gap-3 sm:max-w-lg sm:grid-cols-2">
          <DatePicker label="من" value={range.from} max={range.to} onValueChange={(from) => from && setRange((r) => ({ ...r, from }))} />
          <DatePicker label="إلى" value={range.to} min={range.from} max={saudiDay()} onValueChange={(to) => to && setRange((r) => ({ ...r, to }))} />
        </div>
      </Card>

      {failed ? <ErrorState onRetry={() => void load()} /> : !data ? <Skeleton className="h-64 w-full" /> : <OverviewBody data={data} learners={kind.learners} />}
    </section>
  );
}

function OverviewBody({ data, learners }: { data: ReportOverview; learners: string }) {
  const { students, attendance, live, grades, payments, courses, classes } = data;
  const count = (n: number) => formatNumber(n);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {students && <KpiCard label={`${learners} النشطين`} value={students.active} hint={`${count(students.new)} سجّلوا في الفترة · الإجمالي ${count(students.total)}`} />}
        {attendance && (
          <KpiCard
            label="نسبة الحضور"
            value={attendance.rate}
            unit="percent"
            tone="success"
            hint={attendance.recorded ? `حضر ${count(attendance.present)} · تأخر ${count(attendance.late)} · غاب ${count(attendance.absent)} · بعذر ${count(attendance.excused)}` : 'ما انسجّل حضور في الفترة'}
          />
        )}
        {live && (
          <KpiCard label="البث المباشر (أونلاين)" value={live.meetings} tone="info" hint={`${count(live.joins)} دخول من الطلاب · ما يدخل في نسبة الحضور`} />
        )}
        {grades && (
          <KpiCard
            label="متوسط الدرجات"
            value={grades.average}
            unit="percent"
            tone="info"
            hint={grades.count ? `ممتاز ${count(grades.high)} · متوسط ${count(grades.medium)} · أقل من ٦٠٪ ${count(grades.low)}` : 'ما فيه درجات في الفترة'}
          />
        )}
        {payments && (
          <KpiCard
            label="المدفوعات المقبولة"
            value={payments.approved.length ? payments.approved.map((p) => formatCurrency(p.amount, p.currency)).join(' + ') : formatNumber(0)}
            tone="warning"
            hint={`${count(payments.pending_count)} تنتظر المراجعة · ${count(payments.rejected_count)} مرفوضة`}
          />
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {courses && (
          <OverviewTable
            title="المواد"
            description="متوسط الاختبارات محسوب من درجات الفترة."
            empty="ما فيه مواد."
            head={['المادة', learners, 'الدروس', 'الاختبارات', 'متوسط الاختبارات']}
            rows={courses.map((c) => ({ id: c.id, cells: [<Named key="n" name={c.title} sub={c.teacher} />, count(c.students), count(c.lessons), count(c.exams), formatPercent(c.exam_average, 1)] }))}
          />
        )}
        {classes && (
          <OverviewTable
            title="الشُّعب"
            description="نسبة الحضور من الحصص المسجّلة في الفترة."
            empty="ما فيه شُعب."
            head={['الشعبة', learners, 'سجلات الحضور', 'نسبة الحضور']}
            rows={classes.map((c) => ({ id: c.id, cells: [c.name, count(c.students), count(c.recorded), formatPercent(c.attendance_rate, 1)] }))}
          />
        )}
      </div>
    </div>
  );
}

function Named({ name, sub }: { name: string; sub: string | null }) {
  return (
    <>
      <span className="block font-semibold text-fg">{name}</span>
      {sub && <span className="block text-xs text-fg-muted">{sub}</span>}
    </>
  );
}

function OverviewTable({ title, description, empty, head, rows }: { title: string; description: string; empty: string; head: string[]; rows: { id: string; cells: React.ReactNode[] }[] }) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      {rows.length === 0 ? (
        <p className="text-sm text-fg-muted">{empty}</p>
      ) : (
        <div tabIndex={0} className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-fg-muted">
                {head.map((h) => (
                  <th key={h} className="px-2 py-2 text-start font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {rows.map((row) => (
                <tr key={row.id}>
                  {row.cells.map((cell, i) => (
                    <td key={head[i]} className="px-2 py-2.5 text-fg tabular">{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
