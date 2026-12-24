'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { GraduationCap } from 'lucide-react';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { buttonClasses } from '../../../components/ui/button-styles';
import { Card } from '../../../components/ui/card';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { Forbidden } from '../../../components/ui/forbidden';
import { Input } from '../../../components/ui/input';
import { PageHeader } from '../../../components/ui/page-header';
import { Can } from '../../../components/guards/Can';
import { TeacherDetails } from '../../../features/teachers/teacher-details';
import { listTeachers, type TeacherOverview } from '../../../features/teachers/teachers-api';
import { ApiError } from '../../../lib/api-client';
import { formatNumber } from '../../../lib/format';

type Load = { s: 'loading' } | { s: 'forbidden' } | { s: 'error' } | { s: 'ready'; teachers: TeacherOverview[] };

/** ORG-5: the management sees each teacher with subjects, sections and students. */
export default function TeachersPage() {
  const [load, setLoad] = useState<Load>({ s: 'loading' });
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<TeacherOverview | null>(null);

  const refresh = useCallback(async () => {
    try {
      setLoad({ s: 'ready', teachers: await listTeachers() });
    } catch (err) {
      setLoad(err instanceof ApiError && err.status === 403 ? { s: 'forbidden' } : { s: 'error' });
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const shown = useMemo(() => {
    if (load.s !== 'ready') return [];
    const text = search.trim();
    return text ? load.teachers.filter((t) => t.name?.includes(text) || t.courses.some((c) => c.title.includes(text))) : load.teachers;
  }, [load, search]);

  if (load.s === 'forbidden') return <Forbidden title="ما عندك صلاحية" description="صفحة المدرسين لإدارة المؤسسة." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="المدرسون"
        subtitle="كل مدرس بمواده وشعبه وطلابه."
        actions={
          <Can permission="staff.create">
            <Link href="/admin/users" className={buttonClasses('primary', 'md')}>
              ضيف مدرس
            </Link>
          </Can>
        }
      />

      {load.s === 'loading' && <div className="h-48 animate-pulse rounded-xl bg-surface-muted" aria-busy="true" />}
      {load.s === 'error' && <ErrorState title="ما قدرنا نحمّل المدرسين" description="تأكد من الاتصال وجرّب مرة ثانية." onRetry={() => void refresh()} />}
      {load.s === 'ready' && load.teachers.length === 0 && (
        <EmptyState icon={<GraduationCap size={20} aria-hidden />} title="ما فيه مدرسين للحين" description="ضيف أول مدرس من صفحة المستخدمين، وبعدها سوّ له مادته." />
      )}
      {load.s === 'ready' && load.teachers.length > 0 && (
        <>
          <div className="max-w-sm">
            <Input label="دوّر باسم المدرس أو المادة" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {shown.length === 0 && <p className="text-sm text-fg-muted">ما فيه مدرس بهذا الاسم.</p>}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((t) => (
              <Card key={t.id} className="flex flex-col gap-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 break-words text-base font-bold text-fg">{t.name ?? 'مدرس'}</h2>
                  {t.status !== 'active' && <Badge variant="warning" size="sm">موقوف</Badge>}
                </div>
                <p className="line-clamp-2 min-h-10 text-sm text-fg-muted">{t.courses.length ? t.courses.map((c) => c.title).join('، ') : 'ما عنده مواد للحين'}</p>
                <dl className="grid grid-cols-3 gap-2 text-center">
                  {(
                    [
                      ['المواد', t.courses_count],
                      ['الشعب', t.classes_count],
                      ['الطلاب', t.students_count],
                      ['حصص الأسبوع', t.sessions_this_week],
                      ['ينتظر التصحيح', t.pending_grading],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="rounded-md bg-surface-muted px-2 py-2">
                      <dt className="text-xs text-fg-muted">{label}</dt>
                      <dd className="text-base font-bold text-fg">{formatNumber(value)}</dd>
                    </div>
                  ))}
                </dl>
                <Button variant="secondary" className="mt-auto" onClick={() => setOpen(t)}>
                  شوف مواده وطلابه
                </Button>
              </Card>
            ))}
          </div>
        </>
      )}

      {open && <TeacherDetails teacher={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
