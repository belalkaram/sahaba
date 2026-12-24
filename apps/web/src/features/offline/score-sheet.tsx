'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Save, Users } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Checkbox } from '../../components/ui/checkbox';
import { EmptyState } from '../../components/ui/empty-state';
import { ErrorState } from '../../components/ui/error-state';
import { Input } from '../../components/ui/input';
import { Skeleton } from '../../components/ui/skeleton';
import { useToast } from '../../components/ui/toast';
import { useCan } from '../../hooks/useCan';
import { formatNumber } from '../../lib/format';
import { offlineApi } from '../../lib/offline-api';
import type { OfflineAssessment, Student } from '../../types';
import { usePaperStudents } from './use-paper-students';

type Cell = { score: string; absent: boolean; notes: string };
const EMPTY: Cell = { score: '', absent: false, notes: '' };

function cellsOf(test: OfflineAssessment): Record<string, Cell> {
  return Object.fromEntries(
    (test.scores ?? []).map((s) => [s.student_id, { score: s.score === null || s.score === undefined ? '' : String(Number(s.score)), absent: s.is_absent, notes: s.notes ?? '' }]),
  );
}

/** The scores of one paper test. They reach the student and the parent as soon as they are saved. */
export function ScoreSheet({ testId }: { testId: string }) {
  const [test, setTest] = useState<OfflineAssessment | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setTest(await offlineApi.getOfflineAssessment(testId));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [testId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (failed) return <ErrorState onRetry={() => void load()} />;
  if (!test) return <Skeleton className="h-64 w-full" />;
  return <Sheet test={test} />;
}

function Sheet({ test }: { test: OfflineAssessment }) {
  const toast = useToast();
  const canRecord = useCan('offline_scores.record');
  const { students, failed, retry } = usePaperStudents(test.class_id, test.session_id ?? undefined);
  const [saved, setSaved] = useState(() => cellsOf(test));
  const [cells, setCells] = useState(saved);
  const [saving, setSaving] = useState(false);
  const max = Number(test.max_score);

  if (failed) return <ErrorState onRetry={retry} />;
  if (!students) return <Skeleton className="h-64 w-full" />;

  // Someone who left the class keeps the score they already have on the sheet.
  const listed = new Set(students.map((s) => s.id));
  const former = (test.scores ?? [])
    .filter((s) => !listed.has(s.student_id))
    .map((s) => ({ id: s.student_id, name: (s.student as Student | undefined)?.user?.name ?? 'طالب', code: s.student?.student_code ?? '', former: true }));
  const rows = [...students.map((s) => ({ ...s, former: false })), ...former];
  if (rows.length === 0) {
    return <EmptyState compact icon={<Users size={24} aria-hidden />} title="ما فيه طلاب في الشعبة" description="ضيف الطلاب للشعبة عشان ترصد درجاتهم." />;
  }

  const cellOf = (id: string) => cells[id] ?? EMPTY;
  const set = (id: string, change: Partial<Cell>) => setCells((prev) => ({ ...prev, [id]: { ...(prev[id] ?? EMPTY), ...change } }));
  const errorOf = (cell: Cell) => {
    if (cell.absent || cell.score.trim() === '') return undefined;
    const value = Number(cell.score);
    if (!Number.isFinite(value) || value < 0) return 'درجة غير صحيحة';
    return value > max ? `أكبر من ${formatNumber(max, 2)}` : undefined;
  };
  const isChanged = (id: string) => {
    const now = cellOf(id);
    const before = saved[id] ?? EMPTY;
    return now.score.trim() !== before.score || now.absent !== before.absent || (now.notes.trim() !== before.notes && (now.score.trim() !== '' || now.absent || saved[id] !== undefined));
  };
  const changed = rows.filter((r) => !r.former && isChanged(r.id));
  const invalid = changed.some((r) => errorOf(cellOf(r.id)));
  const filled = rows.filter((r) => cellOf(r.id).absent || cellOf(r.id).score.trim() !== '').length;

  const save = async () => {
    setSaving(true);
    try {
      const sent = changed.map((r) => ({ id: r.id, cell: { ...cellOf(r.id), score: cellOf(r.id).score.trim(), notes: cellOf(r.id).notes.trim() } }));
      const { count, skipped } = await offlineApi.recordOfflineScores(
        test.id,
        sent.map(({ id, cell }) => ({ student_id: id, score: cell.absent || cell.score === '' ? undefined : Number(cell.score), is_absent: cell.absent, notes: cell.notes })),
      );
      const written = Object.fromEntries(sent.filter(({ id }) => !skipped.includes(id)).map(({ id, cell }) => [id, cell]));
      setSaved((prev) => ({ ...prev, ...written }));
      setCells((prev) => ({ ...prev, ...written }));
      toast.success(`انرصدت درجات ${formatNumber(count)} طالب`, skipped.length > 0 ? `${formatNumber(skipped.length)} طالب مو من الشعبة وما انحفظت درجاتهم.` : undefined);
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نحفظ الدرجات');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="info">من {formatNumber(max, 2)}</Badge>
        <Badge variant={filled === rows.length ? 'success' : 'warning'}>انرصد {formatNumber(filled)} من {formatNumber(rows.length)}</Badge>
      </div>

      <ul className="divide-y divide-border-subtle rounded-md border border-border">
        {rows.map((r) => {
          const cell = cellOf(r.id);
          const locked = !canRecord || r.former;
          return (
            <li key={r.id} className="grid gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_7rem_auto_minmax(0,1fr)] sm:items-center">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-fg">{r.name}</p>
                <p className="text-xs text-fg-muted">
                  <span className="ltr-isolate font-mono">{r.code}</span>
                  {r.former && ' · طلع من الشعبة'}
                </p>
              </div>
              <Input
                aria-label={`درجة ${r.name}`}
                type="number"
                inputMode="decimal"
                min={0}
                max={max}
                step="0.25"
                placeholder="الدرجة"
                disabled={locked || cell.absent}
                value={cell.score}
                error={errorOf(cell)}
                onChange={(e) => set(r.id, { score: e.target.value })}
              />
              <Checkbox label="غايب" aria-label={`${r.name} غايب عن الاختبار`} disabled={locked} checked={cell.absent} onChange={(e) => set(r.id, e.target.checked ? { absent: true, score: '' } : { absent: false })} />
              <Input aria-label={`ملاحظة على درجة ${r.name}`} placeholder="ملاحظة (اختياري)" maxLength={500} disabled={locked} value={cell.notes} onChange={(e) => set(r.id, { notes: e.target.value })} />
            </li>
          );
        })}
      </ul>

      {canRecord && (
        <div className="sticky bottom-4 flex justify-end">
          <Button icon={<Save size={16} aria-hidden />} isLoading={saving} disabled={changed.length === 0 || invalid} onClick={() => void save()}>
            {changed.length > 0 ? `احفظ (${formatNumber(changed.length)})` : 'احفظ'}
          </Button>
        </div>
      )}
      <p className="text-xs text-fg-muted">الدرجة توصل للطالب وولي أمره أول ما تنحفظ، ولو صححتها يوصلهم تنبيه بالتعديل.</p>
    </div>
  );
}
