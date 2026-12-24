'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Save, Users } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { EmptyState } from '../../components/ui/empty-state';
import { ErrorState } from '../../components/ui/error-state';
import { Input } from '../../components/ui/input';
import { Skeleton } from '../../components/ui/skeleton';
import { useToast } from '../../components/ui/toast';
import { useCan } from '../../hooks/useCan';
import { formatNumber } from '../../lib/format';
import { offlineApi } from '../../lib/offline-api';
import type { OfflineHomeworkCheck } from '../../types';
import { usePaperStudents } from './use-paper-students';

type Status = OfflineHomeworkCheck['status'];
type Mark = { status: Status | null; note: string };

const MARKS: { value: Status; label: string }[] = [
  { value: 'done', label: 'كتبه' },
  { value: 'partial', label: 'ناقص' },
  { value: 'not_done', label: 'ما كتبه' },
  { value: 'absent', label: 'غايب' },
];
const EMPTY: Mark = { status: null, note: '' };

/** Paper homework of one session: who did it, who did not, with a note. Only what changed is saved. */
export function HomeworkPanel({ classId, sessionId }: { classId: string; sessionId: string }) {
  const toast = useToast();
  const canRecord = useCan('homework_checks.record');
  const { students, failed, retry } = usePaperStudents(classId, sessionId);
  const [saved, setSaved] = useState<Record<string, Mark> | null>(null);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  // Marks must not start from an empty sheet when the saved ones did not load.
  const [checksFailed, setChecksFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  const loadChecks = useCallback(async () => {
    const checks = await offlineApi.getHomeworkChecks(sessionId);
    return Object.fromEntries(checks.map((c) => [c.student_id, { status: c.status, note: c.note ?? '' }]));
  }, [sessionId]);

  useEffect(() => {
    let stale = false;
    loadChecks()
      .then((next) => {
        if (stale) return;
        setSaved(next);
        setMarks(next);
        setChecksFailed(false);
      })
      .catch(() => !stale && setChecksFailed(true));
    return () => {
      stale = true;
    };
  }, [loadChecks, attempt]);

  if (failed || checksFailed) {
    return (
      <ErrorState
        onRetry={() => {
          retry();
          setAttempt((n) => n + 1);
        }}
      />
    );
  }
  if (!students || !saved) return <Skeleton className="h-64 w-full" />;
  if (students.length === 0) {
    return <EmptyState compact icon={<Users size={24} aria-hidden />} title="ما فيه طلاب في الشعبة" description="ضيف الطلاب للشعبة عشان تتابع واجبهم." />;
  }

  const markOf = (id: string) => marks[id] ?? EMPTY;
  const set = (id: string, change: Partial<Mark>) => setMarks((prev) => ({ ...prev, [id]: { ...(prev[id] ?? EMPTY), ...change } }));
  const unmarked = students.filter((s) => markOf(s.id).status === null);
  const changed = students.filter((s) => {
    const mark = markOf(s.id);
    const before = saved[s.id];
    return mark.status !== null && (mark.status !== before?.status || mark.note.trim() !== (before?.note ?? ''));
  });

  // A student recorded absent is marked absent, not "did not write it".
  const markRest = (status: Status) =>
    setMarks((prev) => ({
      ...prev,
      ...Object.fromEntries(unmarked.map((s) => [s.id, { status: s.attendance === 'absent' || s.attendance === 'excused' ? 'absent' : status, note: prev[s.id]?.note ?? '' }])),
    }));

  const save = async () => {
    setSaving(true);
    try {
      const { count, skipped } = await offlineApi.bulkRecordHomeworkChecks(
        sessionId,
        changed.map((s) => ({ student_id: s.id, status: markOf(s.id).status!, note: markOf(s.id).note.trim() })),
      );
      const written = Object.fromEntries(changed.filter((s) => !skipped.includes(s.id)).map((s) => [s.id, { status: markOf(s.id).status, note: markOf(s.id).note.trim() }]));
      setSaved((prev) => ({ ...prev, ...written }));
      setMarks((prev) => ({ ...prev, ...written }));
      toast.success(`انحفظ واجب ${formatNumber(count)} طالب`, skipped.length > 0 ? `${formatNumber(skipped.length)} طالب مو من الشعبة وما انحفظ واجبهم.` : undefined);
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نحفظ الواجب');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={unmarked.length > 0 ? 'warning' : 'success'}>{unmarked.length > 0 ? `باقي ${formatNumber(unmarked.length)} طالب` : 'تعلّم على الكل'}</Badge>
        {canRecord && unmarked.length > 0 && (
          <>
            <Button size="sm" variant="subtle" onClick={() => markRest('done')}>الباقي كتبوه</Button>
            <Button size="sm" variant="danger" onClick={() => markRest('not_done')}>الباقي ما كتبوه</Button>
          </>
        )}
      </div>

      <ul className="divide-y divide-border-subtle rounded-md border border-border">
        {students.map((s) => {
          const mark = markOf(s.id);
          return (
            <li key={s.id} className="space-y-3 p-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-fg">{s.name}</p>
                  <p className="text-xs text-fg-muted">
                    <span className="ltr-isolate font-mono">{s.code}</span>
                    {s.attendance === 'absent' && ' · غايب عن الحصة'}
                  </p>
                </div>
                <div role="group" aria-label={`واجب ${s.name}`} className="grid shrink-0 grid-cols-4 gap-1.5 sm:flex">
                  {MARKS.map((m) => (
                    <Button key={m.value} size="sm" className="px-2 sm:px-3" variant={mark.status === m.value ? 'primary' : 'secondary'} aria-pressed={mark.status === m.value} disabled={!canRecord} onClick={() => set(s.id, { status: m.value })}>
                      {m.label}
                    </Button>
                  ))}
                </div>
              </div>
              {mark.status !== null && (canRecord || mark.note) && (
                <Input aria-label={`ملاحظة على واجب ${s.name}`} placeholder="ملاحظة (اختياري)" maxLength={500} disabled={!canRecord} value={mark.note} onChange={(e) => set(s.id, { note: e.target.value })} />
              )}
            </li>
          );
        })}
      </ul>

      {canRecord && (
        <div className="sticky bottom-4 flex justify-end">
          <Button icon={<Save size={16} aria-hidden />} isLoading={saving} disabled={changed.length === 0} onClick={() => void save()}>
            {changed.length > 0 ? `احفظ (${formatNumber(changed.length)})` : 'احفظ'}
          </Button>
        </div>
      )}
      <p className="text-xs text-fg-muted">اللي تعلّم عليه «ما كتبه» يوصله وولي أمره تنبيه مرة وحدة بس.</p>
    </div>
  );
}
