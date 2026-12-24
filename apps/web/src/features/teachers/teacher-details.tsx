'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Modal } from '../../components/ui/modal';
import { Tabs } from '../../components/ui/tabs';
import { educationApi } from '../../lib/education-api';
import type { Student } from '../../types';
import type { TeacherOverview } from './teachers-api';

const PER_PAGE = 20;

/** A teacher's subjects and students. */
export function TeacherDetails({ teacher, onClose }: { teacher: TeacherOverview; onClose: () => void }) {
  const [tab, setTab] = useState<'courses' | 'students'>('courses');
  const [page, setPage] = useState(1);
  const [students, setStudents] = useState<{ items: Student[]; lastPage: number } | 'error' | null>(null);

  useEffect(() => {
    if (tab !== 'students') return;
    let live = true;
    setStudents(null);
    educationApi
      .getStudentsPage({ page, perPage: PER_PAGE, teacherId: teacher.id })
      .then((result) => live && setStudents(result))
      .catch(() => live && setStudents('error'));
    return () => {
      live = false;
    };
  }, [page, tab, teacher.id]);

  return (
    <Modal isOpen onClose={onClose} title={teacher.name ?? 'مدرس'} subtitle={teacher.phone ?? teacher.email ?? undefined} size="lg">
      <div className="space-y-4">
        <Tabs
          tabs={[
            { id: 'courses', label: 'المواد', badge: teacher.courses_count },
            { id: 'students', label: 'الطلاب', badge: teacher.students_count },
          ]}
          activeTab={tab}
          onChange={(id) => setTab(id as typeof tab)}
        />

        {tab === 'courses' &&
          (teacher.courses.length === 0 ? (
            <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-fg-muted">ما عنده مواد للحين. سوّ له مادة من صفحة المواد واختار اسمه.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {teacher.courses.map((c) => (
                <li key={c.id}>
                  <Link href={`/teacher/courses/${c.id}`} className="flex min-h-11 items-center justify-between gap-3 px-3 py-2.5 text-sm font-semibold text-fg hover:bg-surface-muted">
                    <span className="min-w-0 break-words">{c.title}</span>
                    <Badge size="sm" variant={c.status === 'published' ? 'success' : 'neutral'}>{c.status === 'published' ? 'منشور' : c.status === 'archived' ? 'مؤرشف' : 'مسودة'}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          ))}

        {tab === 'students' && students === null && <div className="h-32 animate-pulse rounded-md bg-surface-muted" aria-busy="true" />}
        {tab === 'students' && students === 'error' && <p role="alert" className="text-sm text-danger">ما قدرنا نحمّل الطلاب.</p>}
        {tab === 'students' && students !== null && students !== 'error' && (
          <>
            {students.items.length === 0 ? (
              <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-fg-muted">ما عنده طلاب للحين.</p>
            ) : (
              <ul className="divide-y divide-border rounded-md border border-border">
                {students.items.map((s) => (
                  <li key={s.id}>
                    <Link href={`/teacher/students/${s.id}`} className="flex min-h-11 items-center justify-between gap-3 px-3 py-2.5 text-sm hover:bg-surface-muted">
                      <span className="min-w-0 truncate font-semibold text-fg">{s.user?.name ?? s.student_code}</span>
                      <span className="shrink-0 text-xs text-fg-muted">{s.student_code}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {students.lastPage > 1 && (
              <div className="flex items-center justify-center gap-3">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>السابق</Button>
                <span className="text-sm text-fg-muted">{page} / {students.lastPage}</span>
                <Button variant="secondary" size="sm" disabled={page >= students.lastPage} onClick={() => setPage((p) => p + 1)}>التالي</Button>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
