'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardList, Plus } from 'lucide-react';
import { Can } from '../../components/guards/Can';
import { Button } from '../../components/ui/button';
import { DatePicker } from '../../components/ui/date-picker';
import { EmptyState } from '../../components/ui/empty-state';
import { ErrorState } from '../../components/ui/error-state';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { Select } from '../../components/ui/select';
import { Skeleton } from '../../components/ui/skeleton';
import { Textarea } from '../../components/ui/textarea';
import { useToast } from '../../components/ui/toast';
import { formatDateShort, formatNumber } from '../../lib/format';
import { offlineApi } from '../../lib/offline-api';
import type { OfflineAssessment } from '../../types';
import { academyToday } from '../attendance/labels';
import { ScoreSheet } from './score-sheet';

/** Paper tests of a class: choose or add one, then type the scores. A new test is linked to `sessionId` when given. */
export function PaperTestsPanel({ classId, sessionId }: { classId: string; sessionId?: string }) {
  const toast = useToast();
  const [tests, setTests] = useState<OfflineAssessment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosenId, setChosenId] = useState('');
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [maxScore, setMaxScore] = useState('20');
  const [date, setDate] = useState(academyToday);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await offlineApi.getClassOfflineAssessments(classId);
      setTests(list);
      setFailed(false);
      setChosenId((id) => (list.some((t) => t.id === id) ? id : ((list.find((t) => sessionId && t.session_id === sessionId) ?? list[0])?.id ?? '')));
    } catch {
      setFailed(true);
    }
  }, [classId, sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  const max = Number(maxScore);
  const valid = title.trim() !== '' && max >= 1 && max <= 1000;

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    try {
      const test = await offlineApi.createOfflineAssessment(classId, {
        title: title.trim(),
        max_score: max,
        date: date || undefined,
        session_id: sessionId,
        description: description.trim() || undefined,
      });
      setTests((prev) => [test, ...(prev ?? [])]);
      setChosenId(test.id);
      setAdding(false);
      setTitle('');
      setDescription('');
      toast.success('انضاف الاختبار، اكتب الدرجات');
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نضيف الاختبار');
    } finally {
      setSaving(false);
    }
  };

  if (failed) return <ErrorState onRetry={() => void load()} />;
  if (!tests) return <Skeleton className="h-64 w-full" />;

  const add = (
    <Can permission="offline_assessments.manage">
      <Button icon={<Plus size={16} aria-hidden />} variant={tests.length > 0 ? 'secondary' : 'primary'} onClick={() => setAdding(true)}>
        اختبار ورقي جديد
      </Button>
    </Can>
  );

  return (
    <div className="space-y-4">
      {tests.length === 0 ? (
        <EmptyState compact icon={<ClipboardList size={24} aria-hidden />} title="ما فيه اختبارات ورقية" description="أضف اختبار واكتب درجات الطلاب على طول." action={add} />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Select
              label="الاختبار"
              className="sm:max-w-md"
              options={tests.map((t) => ({ value: t.id, label: `${t.title} · من ${formatNumber(Number(t.max_score), 2)}${t.date ? ` · ${formatDateShort(t.date)}` : ''}` }))}
              value={chosenId}
              onValueChange={setChosenId}
            />
            {add}
          </div>
          {chosenId && <ScoreSheet key={chosenId} testId={chosenId} />}
        </>
      )}

      <Modal isOpen={adding} onClose={() => !saving && setAdding(false)} title="اختبار ورقي جديد" size="sm">
        <form onSubmit={create} className="space-y-4">
          <Input label="اسم الاختبار" required maxLength={255} placeholder="مثلاً: اختبار الوحدة الأولى" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="الدرجة العظمى" type="number" inputMode="decimal" min={1} max={1000} step="0.5" required value={maxScore} onChange={(e) => setMaxScore(e.target.value)} />
            <DatePicker label="تاريخ الاختبار" value={date} onValueChange={setDate} />
          </div>
          <Textarea id="paper-test-description" label="ملاحظات (اختياري)" rows={2} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
          <Button type="submit" fullWidth isLoading={saving} disabled={!valid}>أضف الاختبار</Button>
        </form>
      </Modal>
    </div>
  );
}
