'use client';

import React, { useState } from 'react';
import { Badge } from '../../components/ui/badge';
import { Select } from '../../components/ui/select';
import { useToast } from '../../components/ui/toast';
import { useAuth } from '../../context/auth-context';
import { useCan } from '../../hooks/useCan';
import { attendanceApi, type StudyMode } from '../../lib/attendance-api';
import { STUDY_MODES } from '../attendance/labels';

/** How a student studies one subject. Shown where both ways exist: the academy has classes and online courses. */
export function EnrollmentModeSelect({ enrollmentId, mode, subject }: { enrollmentId: string; mode?: StudyMode; subject: string }) {
  const toast = useToast();
  const { tenant } = useAuth();
  const canChange = useCan('enrollments.create');
  const [value, setValue] = useState<StudyMode>(mode ?? 'online');
  const [saving, setSaving] = useState(false);

  if (!(tenant?.modules ?? []).includes('offline')) return null;
  if (!canChange) return <Badge size="sm" variant="neutral">{STUDY_MODES.find((m) => m.value === value)?.label}</Badge>;

  const change = async (next: StudyMode) => {
    setSaving(true);
    try {
      await attendanceApi.setEnrollmentMode(enrollmentId, next);
      setValue(next);
      toast.success('تغيّرت طريقة الدراسة');
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نغيّر طريقة الدراسة');
    } finally {
      setSaving(false);
    }
  };

  return <Select controlSize="sm" className="w-36" aria-label={`طريقة دراسة ${subject}`} options={STUDY_MODES} disabled={saving} value={value} onValueChange={(next) => void change(next as StudyMode)} />;
}
