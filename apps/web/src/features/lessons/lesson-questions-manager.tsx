'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { useConfirm } from '../../components/ui/confirm-dialog';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { Switch } from '../../components/ui/switch';
import { Tabs } from '../../components/ui/tabs';
import { Textarea } from '../../components/ui/textarea';
import { useTenantKind } from '../../hooks/useTenantKind';
import { apiMessage } from '../../lib/api-message';
import { formatDateTime, formatNumber } from '../../lib/format';
import type { Lesson } from '../../types';
import { clockLabel, parseClock } from './lesson-rules';
import { lessonQuestionsApi, type LessonQuestionResult, type StaffLessonQuestion } from './lesson-questions-api';

const MAX_OPTIONS = 6;
const blank = { time: '0:00', prompt: '', options: ['', ''], correct: 0, explanation: '', required: false };
type Draft = typeof blank;

/** ORG-5: the teacher puts questions at chosen moments of a lesson, and sees who answered. */
export function LessonQuestionsManager({ lesson, onClose }: { lesson: Lesson; onClose: () => void }) {
  const kind = useTenantKind();
  const confirm = useConfirm();
  const [tab, setTab] = useState<'questions' | 'results'>('questions');
  const [questions, setQuestions] = useState<StaffLessonQuestion[] | null>(null);
  const [results, setResults] = useState<LessonQuestionResult[] | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; locked: boolean } | null>(null);
  const [draft, setDraft] = useState<Draft>(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setQuestions(await lessonQuestionsApi.forStaff(lesson.id));
    } catch (err) {
      setError(apiMessage(err, 'ما قدرنا نحمّل أسئلة الدرس.'));
    }
  }, [lesson.id]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (tab !== 'results') return;
    lessonQuestionsApi
      .results(lesson.id)
      .then(setResults)
      .catch((err) => setError(apiMessage(err, 'ما قدرنا نحمّل الإجابات.')));
  }, [lesson.id, tab]);

  const isVideo = !lesson.type || lesson.type === 'video';
  const seconds = parseClock(draft.time);
  const options = draft.options.map((o) => o.trim());
  const repeated = new Set(options).size !== options.length;
  const valid = seconds !== null && Boolean(draft.prompt.trim()) && options.every(Boolean) && !repeated && draft.correct < options.length;

  const start = (question: StaffLessonQuestion | null) => {
    setError(null);
    setEditing({ id: question?.id ?? null, locked: (question?.answers_count ?? 0) > 0 });
    setDraft(
      question
        ? { time: clockLabel(question.at_seconds), prompt: question.prompt, options: [...question.options], correct: question.correct_option, explanation: question.explanation ?? '', required: question.is_required }
        : blank,
    );
  };

  const run = async (action: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setEditing(null);
      await load();
    } catch (err) {
      setError(apiMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || seconds === null || !editing) return;
    const data = { at_seconds: seconds, prompt: draft.prompt.trim(), options, correct_option: draft.correct, explanation: draft.explanation.trim() || null, is_required: draft.required };
    void run(() => (editing.id ? lessonQuestionsApi.update(editing.id, data) : lessonQuestionsApi.create(lesson.id, data)), 'ما قدرنا نحفظ السؤال.');
  };

  const remove = async (question: StaffLessonQuestion) => {
    const ok = await confirm({
      title: 'حذف السؤال',
      description: question.answers_count ? kind.t('بينحذف السؤال ومعه إجابات الطلاب عليه.') : 'متأكد تبي تحذف السؤال؟',
      confirmText: 'حذف',
    });
    if (ok) void run(() => lessonQuestionsApi.remove(question.id), 'ما قدرنا نحذف السؤال.');
  };

  const removeOption = (index: number) =>
    setDraft((d) => ({ ...d, options: d.options.filter((_, i) => i !== index), correct: d.correct === index ? 0 : d.correct > index ? d.correct - 1 : d.correct }));

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="أسئلة داخل الدرس"
      subtitle={lesson.title}
      size="lg"
      footer={
        editing ? (
          <>
            <Button variant="secondary" type="button" onClick={() => setEditing(null)} disabled={busy}>رجوع</Button>
            <Button variant="primary" type="submit" form="lesson-question" disabled={!valid || busy} isLoading={busy}>احفظ السؤال</Button>
          </>
        ) : undefined
      }
    >
      {editing ? (
        <form id="lesson-question" onSubmit={save} className="space-y-4">
          {isVideo && (
            <Input
              label="يطلع عند (دقيقة:ثانية)"
              dir="ltr"
              className="max-w-40"
              value={draft.time}
              onChange={(e) => setDraft({ ...draft, time: e.target.value })}
              error={seconds === null ? 'اكتبها مثل 5:30' : undefined}
              helperText="0:00 يعني أول ما يبدأ الفيديو."
            />
          )}
          <Textarea label="السؤال" required rows={2} maxLength={1000} value={draft.prompt} onChange={(e) => setDraft({ ...draft, prompt: e.target.value })} />
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium text-fg">الإجابات (علّم على الصحيحة)</legend>
            {draft.options.map((option, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="correct-option"
                  className="h-5 w-5 shrink-0 accent-primary"
                  checked={draft.correct === i}
                  onChange={() => setDraft({ ...draft, correct: i })}
                  aria-label={`الإجابة ${formatNumber(i + 1)} هي الصحيحة`}
                />
                <div className="min-w-0 flex-1">
                  <Input
                    aria-label={`الإجابة ${formatNumber(i + 1)}`}
                    maxLength={300}
                    disabled={editing.locked}
                    value={option}
                    onChange={(e) => setDraft({ ...draft, options: draft.options.map((o, j) => (j === i ? e.target.value : o)) })}
                  />
                </div>
                {!editing.locked && draft.options.length > 2 && (
                  <Button variant="ghost" size="sm" type="button" aria-label={`شيل الإجابة ${formatNumber(i + 1)}`} onClick={() => removeOption(i)}>
                    <X size={16} aria-hidden />
                  </Button>
                )}
              </div>
            ))}
            {repeated && options.every(Boolean) && <p className="text-xs text-danger">فيه إجابتين نفس الشي.</p>}
            {editing.locked ? (
              <p className="text-xs text-fg-muted">{kind.t('جاوب طلاب على هذا السؤال، فما تتغير إجاباته. تقدر تصحح الإجابة الصحيحة بس.')}</p>
            ) : (
              draft.options.length < MAX_OPTIONS && (
                <Button variant="ghost" size="sm" type="button" onClick={() => setDraft({ ...draft, options: [...draft.options, ''] })}>
                  <Plus size={16} aria-hidden /> إجابة ثانية
                </Button>
              )
            )}
          </fieldset>
          <Textarea label="شرح يطلع بعد الإجابة (اختياري)" rows={2} maxLength={1000} value={draft.explanation} onChange={(e) => setDraft({ ...draft, explanation: e.target.value })} />
          <Switch
            checked={draft.required}
            onChange={(required) => setDraft({ ...draft, required })}
            label="لازم يجاوب"
            description={kind.t('إذا فعّلته، ما يكمل الطالب ولا ينحسب الدرس مكتمل إلا بعد ما يجاوب. وإذا وقفته، يقدر يأجله.')}
          />
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </form>
      ) : (
        <div className="space-y-4">
          <Tabs
            tabs={[
              { id: 'questions', label: 'الأسئلة', badge: questions?.length ?? 0 },
              { id: 'results', label: kind.t('إجابات الطلاب') },
            ]}
            activeTab={tab}
            onChange={(id) => setTab(id as typeof tab)}
          />
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}

          {tab === 'questions' && (
            <>
              <p className="text-sm text-fg-muted">
                الأسئلة اختيارية: حط سؤال في أي لحظة من الشرح.
                {isVideo && ' في فيديو يوتيوب وفيميو يوقف الفيديو لحاله ويطلع السؤال في وقته بالضبط. وفي فيديو قوقل درايف الوقت تقريبي، والطالب هو اللي يوقف الفيديو.'}
              </p>
              {questions?.map((q) => (
                <div key={q.id} className="flex items-start gap-3 rounded-md border border-border p-3">
                  {isVideo && <span dir="ltr" className="shrink-0 rounded-sm bg-primary-subtle px-2 py-1 text-xs font-bold text-primary-subtle-fg">{clockLabel(q.at_seconds)}</span>}
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="break-words text-sm font-semibold text-fg">{q.prompt}</p>
                    <p className="text-xs text-fg-muted">
                      {q.is_required ? 'لازم' : 'اختياري'} • الصحيحة: {q.options[q.correct_option]} • جاوبوا {formatNumber(q.answers_count)}، صح {formatNumber(q.correct_answers_count)}
                    </p>
                  </div>
                  <Button variant="ghost" size="sm" aria-label="عدّل السؤال" onClick={() => start(q)} disabled={busy}><Pencil size={16} aria-hidden /></Button>
                  <Button variant="ghost" size="sm" aria-label="احذف السؤال" onClick={() => void remove(q)} disabled={busy}><Trash2 size={16} aria-hidden /></Button>
                </div>
              ))}
              {questions?.length === 0 && <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-fg-muted">ما فيه أسئلة في هذا الدرس.</p>}
              <Button variant="primary" size="sm" onClick={() => start(null)} disabled={!questions}>
                <Plus size={16} aria-hidden /> سؤال جديد
              </Button>
            </>
          )}

          {tab === 'results' &&
            (results === null ? (
              <p className="text-sm text-fg-muted">نحمّل…</p>
            ) : results.length === 0 ? (
              <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-fg-muted">للحين محد جاوب.</p>
            ) : (
              <ul className="divide-y divide-border rounded-md border border-border">
                {results.map((r) => (
                  <li key={r.student_id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-fg">{r.name ?? r.student_code}</p>
                      {r.last_answer_at && <p className="text-xs text-fg-muted">{formatDateTime(r.last_answer_at)}</p>}
                    </div>
                    <p className="shrink-0 text-fg-muted">جاوب {formatNumber(r.answered)} من {formatNumber(r.total)}، صح {formatNumber(r.correct)}</p>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      )}
    </Modal>
  );
}
