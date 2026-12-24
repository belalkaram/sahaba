'use client';

import { useCallback, useEffect, useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { PageLink } from '../../components/guards/PageLink';
import { Card } from '../../components/ui/card';
import { EmptyState } from '../../components/ui/empty-state';
import { ErrorState } from '../../components/ui/error-state';
import { Skeleton } from '../../components/ui/skeleton';
import { formatNumber } from '../../lib/format';
import { listTeachers, type TeacherOverview } from '../teachers/teachers-api';

const COLUMNS: { key: keyof TeacherOverview; label: string }[] = [
  { key: 'courses_count', label: 'المواد' },
  { key: 'classes_count', label: 'الشعب' },
  { key: 'students_count', label: 'الطلاب' },
  { key: 'sessions_this_week', label: 'حصص هالأسبوع' },
  { key: 'pending_grading', label: 'ينتظر التصحيح' },
];

/** The academy's teachers side by side. Render it only when `admin.teachers` is open: the request needs the same permission. */
export function TeachersTable() {
  const [rows, setRows] = useState<TeacherOverview[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    setRows(null);
    listTeachers().then(setRows).catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  return (
    <Card padding="sm" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-fg">المدرسون</h2>
        <PageLink page="admin.teachers" href="/admin/teachers" className="text-sm font-semibold text-primary hover:underline">شوف التفاصيل</PageLink>
      </div>

      {failed ? (
        <ErrorState title="ما قدرنا نجيب المدرسين" description="جرّب مرة ثانية." onRetry={load} className="min-h-[160px]" />
      ) : !rows ? (
        <Skeleton className="h-40 w-full" />
      ) : rows.length === 0 ? (
        <EmptyState compact icon={<GraduationCap size={28} aria-hidden />} title="ما فيه مدرسين للحين" description="أول ما تضيف مدرس، تطلع هنا مواده وشعبه وطلابه." />
      ) : (
        <>
          {/* Phone: a card per teacher, so nothing scrolls sideways. */}
          <ul className="space-y-2 md:hidden">
            {rows.map((t) => (
              <li key={t.id} className="rounded-md border border-border bg-surface-sunken p-3">
                <TeacherName teacher={t} />
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  {COLUMNS.map((c) => (
                    <div key={c.key} className="flex justify-between gap-2">
                      <dt className="text-fg-muted">{c.label}</dt>
                      <dd className="font-bold text-fg">{formatNumber(t[c.key] as number)}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          <table className="hidden w-full text-sm md:table">
            <thead>
              <tr className="border-b border-border text-fg-muted">
                <th scope="col" className="p-3 text-start font-semibold">المدرس</th>
                {COLUMNS.map((c) => <th key={c.key} scope="col" className="p-3 text-center font-semibold">{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id} className="border-b border-border last:border-0">
                  <th scope="row" className="p-3 text-start font-normal"><TeacherName teacher={t} /></th>
                  {COLUMNS.map((c) => <td key={c.key} className="p-3 text-center font-bold text-fg">{formatNumber(t[c.key] as number)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Card>
  );
}

function TeacherName({ teacher }: { teacher: TeacherOverview }) {
  const subjects = teacher.courses.map((c) => c.title).join('، ');
  return (
    <>
      <span className="block font-bold text-fg">
        {teacher.name ?? '—'}
        {teacher.status !== 'active' && <span className="ms-2 text-xs font-normal text-fg-muted">(موقوف)</span>}
      </span>
      {subjects && <span className="line-clamp-1 text-xs text-fg-muted">{subjects}</span>}
    </>
  );
}
