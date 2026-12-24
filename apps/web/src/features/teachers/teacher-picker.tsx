'use client';

import React, { useEffect, useState } from 'react';
import { Select } from '../../components/ui/select';
import { useCan, usePermissionScope } from '../../hooks/useCan';
import { partial } from '../../lib/partial-failure';
import { listTeachers, type TeacherOverview } from './teachers-api';

/** The management picks whose subject it is. Draws nothing for a teacher: their own subject is always theirs. */
export function TeacherPicker({ value, onChange, required = false }: { value: string; onChange: (staffId: string) => void; required?: boolean }) {
  const canSeeTeachers = useCan('teachers.view');
  const wholeAcademy = usePermissionScope('courses.update') === 'tenant';
  const show = canSeeTeachers && wholeAcademy;
  const [teachers, setTeachers] = useState<TeacherOverview[]>([]);

  useEffect(() => {
    if (show) listTeachers().catch(partial<TeacherOverview[]>([])).then(setTeachers);
  }, [show]);

  if (!show) return null;

  return (
    <Select
      label="المدرس"
      required={required}
      placeholder="اختار المدرس…"
      value={value}
      onValueChange={onChange}
      options={teachers.filter((t) => t.status === 'active' || t.id === value).map((t) => ({ value: t.id, label: t.name ?? 'مدرس' }))}
    />
  );
}
