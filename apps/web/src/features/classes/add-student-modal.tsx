'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { Select } from '../../components/ui/select';
import { Skeleton } from '../../components/ui/skeleton';
import { Textarea } from '../../components/ui/textarea';
import { useToast } from '../../components/ui/toast';
import { ApiError } from '../../lib/api-client';
import { apiMessage } from '../../lib/api-message';
import { attendanceApi, type StudyMode } from '../../lib/attendance-api';
import { educationApi } from '../../lib/education-api';
import { formatNumber } from '../../lib/format';
import type { Student } from '../../types';
import { STUDY_MODES } from '../attendance/labels';

export interface AddStudentModalProps {
  isOpen: boolean;
  classId: string;
  enrolled: Student[];
  onClose: () => void;
  onAdded: () => void;
}

/** Adds a student to the class. A full class refuses; whoever may, passes the limit with a reason. */
export function AddStudentModal({ isOpen, ...props }: AddStudentModalProps) {
  return (
    <Modal isOpen={isOpen} onClose={props.onClose} title="ضيف طالب للشعبة">
      <AddStudent {...props} />
    </Modal>
  );
}

function AddStudent({ classId, enrolled, onAdded }: Omit<AddStudentModalProps, 'isOpen'>) {
  const toast = useToast();
  const [students, setStudents] = useState<Student[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<StudyMode>('offline');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [full, setFull] = useState<{ student: Student; message: string } | null>(null);
  const [reason, setReason] = useState('');

  useEffect(() => {
    let stale = false;
    educationApi
      .getStudents()
      .then((list) => !stale && setStudents(list))
      .catch((err) => !stale && setError(apiMessage(err, 'ما قدرنا نحمّل الطلاب.')));
    return () => {
      stale = true;
    };
  }, []);

  const matches = useMemo(() => {
    const inClass = new Set(enrolled.map((s) => s.id));
    const term = search.trim().toLowerCase();
    return (students ?? []).filter((s) => !inClass.has(s.id) && (!term || s.user?.name.toLowerCase().includes(term) || s.student_code.toLowerCase().includes(term)));
  }, [students, enrolled, search]);

  const add = async (student: Student, overrideReason?: string) => {
    setBusyId(student.id);
    try {
      await attendanceApi.enrollStudent(classId, student.id, { mode, ...(overrideReason ? { override_capacity: true, reason: overrideReason } : {}) });
      toast.success('انضاف الطالب للشعبة');
      onAdded();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CLASS_FULL' && err.details?.can_override) setFull({ student, message: err.message });
      else toast.fromError(err, 'ما قدرنا نضيف الطالب للشعبة');
    } finally {
      setBusyId(null);
    }
  };

  if (full) {
    return (
      <div className="space-y-4">
        <p role="alert" className="rounded-md bg-warning-subtle p-3 text-sm text-warning-subtle-fg">{full.message}</p>
        <Textarea id="capacity-reason" label={`سبب إضافة ${full.student.user?.name ?? 'الطالب'} فوق السعة`} required rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} helperText="ينحفظ في سجل العمليات." />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setFull(null)}>رجوع</Button>
          <Button isLoading={busyId !== null} disabled={reason.trim().length < 3} onClick={() => void add(full.student, reason.trim())}>ضيفه فوق السعة</Button>
        </div>
      </div>
    );
  }

  if (error) return <p role="alert" className="text-sm text-danger">{error}</p>;
  if (!students) return <Skeleton className="h-64 w-full" />;

  return (
    <div className="space-y-4">
      <Input aria-label="ابحث عن طالب" placeholder="دوّر بالاسم أو الكود..." value={search} onChange={(e) => setSearch(e.target.value)} />
      <Select label="طريقة الدراسة" options={STUDY_MODES} value={mode} onValueChange={(v) => setMode(v as StudyMode)} />
      {matches.length === 0 ? (
        <p className="py-4 text-center text-sm text-fg-muted">ما لقينا طلاب متاحين.</p>
      ) : (
        <ul className="max-h-72 divide-y divide-border-subtle overflow-y-auto">
          {matches.slice(0, 50).map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-fg">{s.user?.name ?? 'طالب'}</p>
                <p className="ltr-isolate font-mono text-xs text-fg-muted">{s.student_code}</p>
              </div>
              <Button size="sm" variant="secondary" isLoading={busyId === s.id} disabled={busyId !== null} onClick={() => void add(s)}>ضيف</Button>
            </li>
          ))}
        </ul>
      )}
      {matches.length > 50 && <p className="text-xs text-fg-muted">باقي {formatNumber(matches.length - 50)} طالب. اكتب الاسم عشان تلقاه.</p>}
    </div>
  );
}
